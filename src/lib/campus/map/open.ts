"use client";

import { useSyncExternalStore } from "react";

/**
 * The campus map opens over the page you are on, and closing it leaves you
 * there: from Today back to Today, from Friends back to Friends.
 */
let on = false;
let place: string | null = null;
const subs = new Set<() => void>();
/** `at`: the place it flies to once it is open. */
export function openMap(next = true, at: string | null = null) {
  place = next ? at : null;
  if (on === next) return;
  on = next;
  subs.forEach((f) => f());
}
/** The place it was opened for, once. */
export function takePlace(): string | null {
  const p = place;
  place = null;
  return p;
}
export function useMapOpen(): boolean {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => void subs.delete(f);
    },
    () => on,
    () => false,
  );
}
