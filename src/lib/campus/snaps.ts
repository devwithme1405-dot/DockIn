"use client";

import { useSyncExternalStore } from "react";
import { directThread, sendMessage } from "@/lib/chat";
import { isOffline } from "@/lib/net";
import { isMissing } from "@/lib/remote";
import { getSupabase } from "@/lib/supabase";
import { askCamera } from "./camera";
import { lock, store, unlock, type OutSnap } from "./snapStore";
import { flagsNow } from "@/lib/telemetry";

/**
 * Snaps: a photo for a friend that opens once, and stories friends can watch
 * for a day. The rules live in the database (migrations 0036 and 0037).
 *
 * Made to feel instant on a bad line: a photo is locked on this phone and sent
 * from an outbox behind the scenes, and one that is waiting for me is fetched
 * ahead, still locked. Opening it only has to ask for the key.
 */
export interface Snap {
  id: string;
  sender: string;
  receiver: string;
  /** Epoch ms. */
  at: number;
  until: number;
  opened: boolean;
  /** The locked file, when it may be fetched ahead. */
  path?: string | null;
}
export interface Story {
  id: string;
  sender: string;
  path: string;
  key: string;
  secs: number;
  at: number;
  until: number;
  seen: boolean;
  /** How many saw it; only on mine. */
  views: number;
}
export interface SnapState {
  list: Snap[];
  stories: Story[];
  /** Friends whose app can open one. */
  ready: Set<string>;
  /** Days in a row, by friend. */
  streaks: Map<string, { days: number; today: boolean }>;
  /** On their way: who to, and whether the line gave up for now. */
  sending: { id: string; to: string[]; story: boolean; stuck: boolean }[];
  at: number;
  /** "setup": the server does not have snaps yet. */
  problem: "setup" | "offline" | null;
  /** Stories, streaks and locked photos are there (0037). */
  plus: boolean;
}

const EMPTY: SnapState = { list: [], stories: [], ready: new Set(), streaks: new Map(), sending: [], at: 0, problem: null, plus: true };
let state = EMPTY;
let owner = "";
const subs = new Set<() => void>();
const set = (s: Partial<SnapState>) => {
  state = { ...state, ...s };
  subs.forEach((f) => f());
};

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
/** A person's stories, oldest first. */
export const storiesOf = (s: SnapState, who: string): Story[] => s.stories.filter((x) => x.sender === who && x.until > Date.now()).sort((a, b) => a.at - b.at);

// ---------- what is waiting ----------

type Row = { id: string; sender: string; receiver: string; created_at: string; expires_at: string; opened: boolean; path?: string | null };
type StoryRow = { id: string; sender: string; path: string; key: string; secs: number; created_at: string; expires_at: string; seen: boolean; views: number };
const rows = <T,>(d: unknown) => (Array.isArray(d) ? d : []) as T[];

let pulling: Promise<void> | null = null;
/** `stale`: skip when the last answer is younger than this. */
export function pullSnaps(me: string, stale = 0): Promise<void> {
  if (owner !== me) {
    owner = me;
    set(EMPTY);
    void flush(me);
  }
  if (pulling) return pulling;
  // Not set up on the server: ask again in ten minutes, not on every tap.
  if (Date.now() - state.at < (state.problem === "setup" ? Math.max(stale, 600_000) : stale)) return Promise.resolve();
  pulling = (async () => {
    const sb = getSupabase();
    if (!sb || isOffline()) return;
    // Switched off in DockIn Admin: as if the server did not have them.
    if (!flagsNow().snaps) return set({ ...EMPTY, problem: "setup", at: Date.now() });
    try {
      const [mine, friends, stories, streaks] = await Promise.all([sb.rpc("snaps_mine"), sb.rpc("snap_friends"), sb.rpc("snap_stories_now"), sb.rpc("snap_streaks")]);
      if (owner !== me) return;
      if (mine.error) return set({ problem: isMissing(mine.error) ? "setup" : "offline", at: Date.now() });
      // One opened here a moment ago stays opened, whatever an answer from just before says.
      const here = new Set(state.list.filter((x) => x.opened).map((x) => x.id));
      const seen = new Set(state.stories.filter((x) => x.seen).map((x) => x.id));
      set({
        list: rows<Row>(mine.data).map((r) => ({ id: r.id, sender: r.sender, receiver: r.receiver, at: Date.parse(r.created_at), until: Date.parse(r.expires_at), opened: r.opened || here.has(r.id), path: r.path })),
        ready: friends.error ? state.ready : new Set(rows<string>(friends.data)),
        stories: stories.error ? state.stories : rows<StoryRow>(stories.data).map((r) => ({ id: r.id, sender: r.sender, path: r.path, key: r.key, secs: r.secs, at: Date.parse(r.created_at), until: Date.parse(r.expires_at), seen: r.seen || seen.has(r.id), views: r.views })),
        streaks: streaks.error ? state.streaks : new Map(rows<{ friend: string; days: number; today_done: boolean }>(streaks.data).map((r) => [r.friend, { days: r.days, today: r.today_done }])),
        at: Date.now(),
        problem: null,
        plus: !(stories.error && isMissing(stories.error)),
      });
      void fetchAhead(me);
      void tidy();
    } catch {
      set({ problem: "offline" });
    }
  })().finally(() => (pulling = null));
  return pulling;
}

let ahead = false;
/** Fetches what is waiting, still locked, so that opening it needs no download. */
async function fetchAhead(me: string) {
  const net = (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (ahead || net?.saveData || /2g/.test(net?.effectiveType ?? "")) return;
  ahead = true;
  try {
    const want = [...waiting(state, me).flatMap((x) => (x.path ? [x.path] : [])), ...state.stories.filter((x) => !x.seen && x.sender !== me).map((x) => x.path)].slice(0, 16);
    await store.locked.where("at").below(Date.now() - 26 * 3600_000).delete();
    for (const p of want) if (!(await store.locked.get(p))) await fetchLocked(p);
  } catch {
    /* it is fetched when it is opened */
  } finally {
    ahead = false;
  }
}
async function fetchLocked(path: string): Promise<ArrayBuffer | null> {
  const { data } = await getSupabase()!.storage.from("snaps").download(path);
  if (!data) return null;
  const buf = await data.arrayBuffer();
  await store.locked.put({ path, data: buf, at: Date.now() }).catch(() => {});
  return buf;
}
async function photoOf(path: string, key: string | null): Promise<Blob> {
  for (let i = 0; i < 3; i++) {
    const buf = (await store.locked.get(path).catch(() => undefined))?.data ?? (await fetchLocked(path));
    if (buf) return key ? unlock(buf, key) : new Blob([buf], { type: path.endsWith("jpg") ? "image/jpeg" : "image/webp" });
    await new Promise((d) => setTimeout(d, 400 * (i + 1)));
  }
  throw new Error("Bad network. Tap it again within 3 minutes");
}

let tidied = 0;
/** Deletes my own pictures nobody can open any more. */
async function tidy() {
  if (Date.now() - tidied < 30 * 60_000) return;
  tidied = Date.now();
  const sb = getSupabase();
  if (!sb) return;
  const { data } = await sb.rpc("snap_trash");
  const paths = rows<string>(data);
  if (!paths.length) return;
  const { error } = await sb.storage.from("snaps").remove(paths);
  if (!error) await sb.rpc("snap_trashed", { p_paths: paths });
}

// ---------- sending ----------

/** Puts it in the outbox and is done: the camera can close, the sending goes on behind it, even after a restart. */
export async function sendSnap(me: string, photo: Blob, to: string[], opts: { story?: boolean; secs?: number } = {}): Promise<void> {
  const o: OutSnap = { id: crypto.randomUUID(), me, photo, to, story: !!opts.story, secs: opts.secs ?? 10, at: Date.now() };
  await store.out.put(o);
  set({ sending: [...state.sending, { id: o.id, to, story: o.story, stuck: false }] });
  void flush(me);
}

let flushing = false;
let again: ReturnType<typeof setTimeout> | undefined;
async function flush(me: string): Promise<void> {
  if (flushing || !getSupabase()) return;
  flushing = true;
  clearTimeout(again);
  again = undefined;
  try {
    const all = (await store.out.orderBy("at").toArray()).filter((x) => x.me === me);
    const old = all.filter((x) => x.at < Date.now() - 86400_000);
    if (old.length) await store.out.bulkDelete(old.map((x) => x.id));
    const list = all.filter((x) => !old.includes(x));
    set({ sending: list.map((x) => ({ id: x.id, to: x.to, story: x.story, stuck: false })) });
    for (const o of list) {
      if (!(await sendOne(o))) {
        set({ sending: state.sending.map((x) => ({ ...x, stuck: true })) });
        again = setTimeout(() => void flush(me), 12_000);
        return;
      }
      await store.out.delete(o.id);
      set({ sending: state.sending.filter((x) => x.id !== o.id) });
    }
  } catch {
    again = setTimeout(() => void flush(me), 12_000);
  } finally {
    flushing = false;
  }
  // One may have been added while this pass was busy.
  if (await store.out.where("id").notEqual("").count().catch(() => 0)) again ??= setTimeout(() => void flush(me), 200);
}

/** True when it is done with, sent or refused for good; false to try again. */
async function sendOne(o: OutSnap): Promise<boolean> {
  if (isOffline()) return false;
  const sb = getSupabase()!;
  const box = sb.storage.from("snaps");
  let path = `${o.me}/${o.id}.bin`;
  let args: Record<string, unknown> = {};
  if (state.plus) {
    if (!o.locked) {
      o.locked = await lock(o.photo);
      await store.out.put(o);
    }
    const up = await box.upload(path, o.locked.data, { contentType: "application/octet-stream", cacheControl: "0" });
    // Already there: an earlier try got through and only its answer was lost.
    if (up.error && !/exists|duplicate/i.test(up.error.message)) return false;
    args = { p_path: path, p_to: o.to, p_key: o.locked.key, p_secs: o.secs, p_story: o.story };
  } else {
    path = `${o.me}/${o.id}.${o.photo.type === "image/webp" ? "webp" : "jpg"}`;
    const up = await box.upload(path, o.photo, { contentType: o.photo.type, cacheControl: "0" });
    if (up.error && !/exists|duplicate/i.test(up.error.message)) return false;
    args = { p_path: path, p_to: o.to };
  }
  const { data, error } = await sb.rpc("snap_send", args);
  if (error) {
    if (isMissing(error) && state.plus) {
      set({ plus: false });
      void box.remove([path]);
      return false;
    }
    if (/already sent|nobody to send|too many|not your file/.test(error.message)) return true;
    return false;
  }
  const now = Date.now();
  const sent = rows<{ id: string; receiver: string }>(data);
  set({ list: [...sent.map((r) => ({ id: r.id, sender: o.me, receiver: r.receiver, at: now, until: now + 86400_000, opened: false })), ...state.list] });
  // In the chat too: that is what rings their phone and keeps it in order.
  for (const r of sent) if (r.receiver !== o.me) await sendMessage(directThread(o.me, r.receiver), "Sent a snap", { snap: r.id }).catch(() => {});
  if (o.story || sent.some((r) => r.receiver === o.me)) void pullSnaps(o.me);
  return true;
}
if (typeof window !== "undefined") {
  const wake = () => owner && !document.hidden && void flush(owner);
  window.addEventListener("online", wake);
  document.addEventListener("visibilitychange", wake);
}

// ---------- opening ----------

const spent = (id: string) => set({ list: state.list.map((x) => (x.id === id ? { ...x, opened: true } : x)) });

/** Opens it, which is also what uses it up. The caller lets go of the picture. */
export async function openSnap(id: string): Promise<{ photo: Blob; secs: number }> {
  const sb = getSupabase();
  if (!sb || isOffline()) throw new Error("You are offline. It is still waiting for you");
  let got: { path: string; key: string | null; secs: number } | null = null;
  const v = await sb.rpc("snap_view", { p_id: id });
  let error = v.error;
  if (!error) got = rows<{ path: string; key: string | null; secs: number }>(v.data)[0] ?? null;
  else if (isMissing(error)) {
    const old = await sb.rpc("snap_open", { p_id: id });
    error = old.error;
    if (!error) got = { path: old.data as string, key: null, secs: 10 };
  }
  if (error || !got) {
    if (!error || /gone/.test(error.message)) {
      spent(id);
      throw new Error("This snap is gone");
    }
    throw new Error("Could not open it. Try again");
  }
  const photo = await photoOf(got.path, got.key);
  spent(id);
  void store.locked.delete(got.path).catch(() => {});
  return { photo, secs: got.secs };
}

export async function openStory(s: Story): Promise<Blob> {
  const photo = await photoOf(s.path, s.key);
  if (s.sender !== owner && state.stories.some((x) => x.id === s.id && !x.seen)) {
    set({ stories: state.stories.map((x) => (x.id === s.id ? { ...x, seen: true } : x)) });
    void getSupabase()?.rpc("snap_story_seen", { p_id: s.id }).then(() => {}); // a query goes out only when it is waited on
  }
  return photo;
}
export async function storyViewers(id: string): Promise<string[]> {
  const { data } = (await getSupabase()?.rpc("snap_story_viewers", { p_id: id })) ?? { data: [] };
  return rows<{ viewer: string }>(data).map((r) => r.viewer);
}
export async function deleteStory(s: Story): Promise<void> {
  const sb = getSupabase();
  if (!sb) return;
  const { error } = await sb.rpc("snap_story_delete", { p_id: s.id });
  if (error) throw new Error("Could not delete it. Try again");
  set({ stories: state.stories.filter((x) => x.id !== s.id) });
}

// ---------- opening the camera and the viewer from anywhere ----------

export type SnapUi = { kind: "camera"; to?: string } | { kind: "view"; ids: string[] } | { kind: "story"; of: string } | null;
let ui: SnapUi = null;
const uiSubs = new Set<() => void>();
export function snapUi(next: SnapUi) {
  // Asked for right in the tap: the camera warms up while the screen is still being drawn.
  if (next?.kind === "camera") askCamera();
  ui = next;
  uiSubs.forEach((f) => f());
}
/** Straight to it from the home screen: the snaps that are waiting, else a story not seen yet, else the camera. */
export async function openWaiting(me: string) {
  // A slow line gets a second and a half, no more: then it goes by what is known.
  await Promise.race([pullSnaps(me, 30_000), new Promise((d) => setTimeout(d, 1500))]);
  const ids = waiting(state, me).map((s) => s.id);
  const story = state.stories.find((s) => !s.seen && s.sender !== me && s.until > Date.now());
  snapUi(ids.length ? { kind: "view", ids } : story ? { kind: "story", of: story.sender } : { kind: "camera" });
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
