"use client";

import { useSyncExternalStore } from "react";

/**
 * The campus map opens over the page you are on, and closing it leaves you
 * there: from Today back to Today, from Friends back to Friends.
 */
let on = false;
const subs = new Set<() => void>();
export function openMap(next = true) {
  if (on === next) return;
  on = next;
  subs.forEach((f) => f());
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
