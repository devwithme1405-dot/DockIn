"use client";

import { useSyncExternalStore } from "react";
import { directThread, sendMessage } from "@/lib/chat";
import { isOffline } from "@/lib/net";
import { getSupabase } from "@/lib/supabase";

/**
 * Snaps: a photo for a friend that opens once. The rules live in the database
 * (migration 0036): a picture can be read only by the friend it is for, only
 * for three minutes after they open it, and not at all after a day. This phone
 * keeps the list of what is waiting, never a picture.
 */
export interface Snap {
  id: string;
  sender: string;
  receiver: string;
  /** Epoch ms. */
  at: number;
  until: number;
  opened: boolean;
}

export interface SnapState {
  list: Snap[];
  /** Friends whose app can open one. */
  ready: Set<string>;
  at: number;
  /** "setup": the server does not have snaps yet. */
  problem: "setup" | "offline" | null;
}

const EMPTY: SnapState = { list: [], ready: new Set(), at: 0, problem: null };
let state = EMPTY;
let owner = "";
const subs = new Set<() => void>();
const set = (s: Partial<SnapState>) => {
  state = { ...state, ...s };
  subs.forEach((f) => f());
};
const missing = (e: { code?: string }) => e.code === "PGRST202" || e.code === "PGRST205" || e.code === "42P01" || e.code === "42883";

export function useSnaps(): SnapState {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => void subs.delete(f);
    },
    () => state,
    () => EMPTY,
  );
}

/** Waiting for me, oldest first, the way they are watched. */
export const waiting = (s: SnapState, me: string, from?: string): Snap[] =>
  s.list.filter((x) => x.receiver === me && !x.opened && x.until > Date.now() && (!from || x.sender === from)).sort((a, b) => a.at - b.at);

let pulling: Promise<void> | null = null;
/** `stale`: skip when the last answer is younger than this. */
export function pullSnaps(me: string, stale = 0): Promise<void> {
  if (owner !== me) {
    owner = me;
    set(EMPTY);
  }
  if (pulling) return pulling;
  // Not set up on the server: ask again in ten minutes, not on every tap.
  if (Date.now() - state.at < (state.problem === "setup" ? Math.max(stale, 600_000) : stale)) return Promise.resolve();
  pulling = (async () => {
    const sb = getSupabase();
    if (!sb || isOffline()) return;
    try {
      const [mine, friends] = await Promise.all([sb.rpc("snaps_mine"), sb.rpc("snap_friends")]);
      if (owner !== me) return;
      if (mine.error) return set({ problem: missing(mine.error) ? "setup" : "offline", at: Date.now() });
      type Row = { id: string; sender: string; receiver: string; created_at: string; expires_at: string; opened: boolean };
      // One opened here a moment ago stays opened, whatever an answer from just before says.
      const here = new Set(state.list.filter((x) => x.opened).map((x) => x.id));
      set({
        list: ((Array.isArray(mine.data) ? mine.data : []) as Row[]).map((r) => ({ id: r.id, sender: r.sender, receiver: r.receiver, at: Date.parse(r.created_at), until: Date.parse(r.expires_at), opened: r.opened || here.has(r.id) })),
        ready: friends.error ? state.ready : new Set((Array.isArray(friends.data) ? friends.data : []) as string[]),
        at: Date.now(),
        problem: null,
      });
      void tidy();
    } catch {
      set({ problem: "offline" });
    }
  })().finally(() => (pulling = null));
  return pulling;
}

let tidied = 0;
/** Deletes my own pictures nobody can open any more. */
async function tidy() {
  if (Date.now() - tidied < 30 * 60_000) return;
  tidied = Date.now();
  const sb = getSupabase();
  if (!sb) return;
  const { data } = await sb.rpc("snap_trash");
  const paths = (Array.isArray(data) ? data : []) as string[];
  if (!paths.length) return;
  const { error } = await sb.storage.from("snaps").remove(paths);
  if (!error) await sb.rpc("snap_trashed", { p_paths: paths });
}

/** Uploads once, however many friends it is for. Throws words fit for a toast. */
export async function sendSnap(me: string, photo: Blob, to: string[]): Promise<void> {
  const sb = getSupabase();
  if (!sb || isOffline()) throw new Error("You are offline. The snap was not sent");
  const path = `${me}/${crypto.randomUUID()}.${photo.type === "image/webp" ? "webp" : "jpg"}`;
  const up = await sb.storage.from("snaps").upload(path, photo, { contentType: photo.type, cacheControl: "0", upsert: false });
  if (up.error) throw new Error(/bucket/i.test(up.error.message) ? "Snaps are not switched on yet" : "The photo could not be uploaded. Try again");
  const { data, error } = await sb.rpc("snap_send", { p_path: path, p_to: to });
  if (error) {
    void sb.storage.from("snaps").remove([path]);
    throw new Error(missing(error) ? "Snaps are not switched on yet" : /slow down/.test(error.message) ? "That is a lot of snaps. Try again in an hour" : "The snap was not sent. Try again");
  }
  const rows = (data ?? []) as { id: string; receiver: string }[];
  const now = Date.now();
  set({ list: [...rows.map((r) => ({ id: r.id, sender: me, receiver: r.receiver, at: now, until: now + 86400_000, opened: false })), ...state.list] });
  // In the chat too: that is what rings their phone and keeps it in order.
  for (const r of rows) if (r.receiver !== me) await sendMessage(directThread(me, r.receiver), "Sent a snap", { snap: r.id }).catch(() => {});
}

/** Opens it, which is also what uses it up. The caller lets go of the picture. */
export async function openSnap(id: string): Promise<Blob> {
  const sb = getSupabase();
  if (!sb || isOffline()) throw new Error("You are offline. It is still waiting for you");
  const { data: path, error } = await sb.rpc("snap_open", { p_id: id });
  if (error) {
    if (/gone/.test(error.message)) {
      set({ list: state.list.map((x) => (x.id === id ? { ...x, opened: true } : x)) });
      throw new Error("This snap is gone");
    }
    throw new Error("Could not open it. Try again");
  }
  let last = "";
  for (let i = 0; i < 3; i++) {
    const got = await sb.storage.from("snaps").download(path as string);
    if (got.data) {
      set({ list: state.list.map((x) => (x.id === id ? { ...x, opened: true } : x)) });
      return got.data;
    }
    last = got.error?.message ?? "";
    await new Promise((d) => setTimeout(d, 500 * (i + 1)));
  }
  throw new Error(/not found/i.test(last) ? "This snap is gone" : "Bad network. Tap it again within 3 minutes");
}

// ---------- opening the camera and the viewer from anywhere ----------

export type SnapUi = { kind: "camera"; to?: string } | { kind: "view"; ids: string[] } | null;
let ui: SnapUi = null;
const uiSubs = new Set<() => void>();
export function snapUi(next: SnapUi) {
  ui = next;
  uiSubs.forEach((f) => f());
}
export function useSnapUi(): SnapUi {
  return useSyncExternalStore(
    (f) => {
      uiSubs.add(f);
      return () => void uiSubs.delete(f);
    },
    () => ui,
    () => null,
  );
}
