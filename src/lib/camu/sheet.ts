"use client";

import { useSyncExternalStore } from "react";

/** The "Connect MyCamu" sheet of the web app, opened from any screen. */
let open: false | "home" | "stay" = false;
const listeners = new Set<() => void>();
const set = (v: typeof open) => {
  open = v;
  listeners.forEach((l) => l());
};

/** `stay`: come back to this screen once connected (half-way through a pass), instead of going to Today. */
export const openWebCamu = (stay = false) => set(stay ? "stay" : "home");
export const closeWebCamu = () => set(false);

export function useWebCamuSheet(): typeof open {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => open,
    () => false as const,
  );
}
