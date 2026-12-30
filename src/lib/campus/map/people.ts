"use client";

import { useSyncExternalStore } from "react";
import { getSupabase } from "@/lib/supabase";
import type { MapRow } from "./where";

/**
 * Who is on the map. Read when the map or the Friends tab opens and every 20
 * seconds while the map is on screen: no realtime channel, so twenty thousand
 * phones do not each listen to everyone's every step.
 */
export interface MapState {
  rows: MapRow[];
  /** My own row, when I have the map on. */
  mine: MapRow | null;
  at: number;
  /** "setup": the table is not there yet. "offline": could not ask. */
  problem: "setup" | "offline" | null;
}

const KEY = "dockin-map";
let state: MapState = { rows: [], mine: null, at: 0, problem: null };
const EMPTY = state;
let loaded = "";
const subs = new Set<() => void>();
const set = (s: Partial<MapState>) => {
  state = { ...state, ...s };
  subs.forEach((f) => f());
};

function keep(me: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ me, rows: state.rows, mine: state.mine, at: state.at }));
  } catch {
    /* private mode */
  }
}
/** The last answer, so the map opens with people on it. */
function restore(me: string) {
  if (loaded === me) return;
  loaded = me;
  let s = EMPTY;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (raw?.me === me && Array.isArray(raw.rows)) s = { rows: raw.rows, mine: raw.mine ?? null, at: 0, problem: null };
  } catch {
    /* start empty */
  }
  state = s;
  subs.forEach((f) => f());
}

const missing = (e: { code?: string; message?: string }) => e.code === "PGRST202" || e.code === "PGRST205" || e.code === "42P01" || e.code === "42883";

/** `stale`: skip when the last answer is younger than this. */
export async function pullMap(me: string, stale = 0): Promise<void> {
  restore(me);
  const sb = getSupabase();
  if (!sb || Date.now() - state.at < stale) return;
  try {
    const { data, error } = await sb.rpc("campus_people");
    if (loaded !== me) return;
    if (error) return set({ problem: missing(error) ? "setup" : "offline" });
    const all = (Array.isArray(data) ? data : []) as MapRow[];
    set({ rows: all.filter((r) => r.user_id !== me), mine: all.find((r) => r.user_id === me) ?? null, at: Date.now(), problem: null });
    keep(me);
  } catch {
    set({ problem: "offline" });
  }
}

/** Switches the map on, or moves me on it. Shown at once; put back if it did not reach the server. */
export async function putMe(me: string, next: Partial<Omit<MapRow, "user_id">>): Promise<boolean> {
  restore(me);
  const sb = getSupabase();
  if (!sb) return false;
  const before = state.mine;
  const now = new Date().toISOString();
  const mine: MapRow = { place: null, x: null, y: null, since: now, until: now, classes: true, look: null, ...before, ...next, user_id: me };
  set({ mine });
  try {
    const { error } = await sb.from("campus_places").upsert(mine);
    if (error) throw error;
    set({ problem: null });
    keep(me);
    return true;
  } catch (e) {
    set({ mine: before, problem: missing(e as { code?: string }) ? "setup" : "offline" });
    return false;
  }
}

/** Off: the row is deleted, not flagged. */
export async function hideMe(me: string): Promise<boolean> {
  const sb = getSupabase();
  if (!sb) return false;
  const before = state.mine;
  set({ mine: null });
  try {
    const { error } = await sb.from("campus_places").delete().eq("user_id", me);
    if (error) throw error;
    keep(me);
    return true;
  } catch {
    set({ mine: before, problem: "offline" });
    return false;
  }
}

export function useMap(): MapState {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => {
        subs.delete(f);
      };
    },
    () => state,
    () => EMPTY,
  );
}
