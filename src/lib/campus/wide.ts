"use client";

import { useSyncExternalStore } from "react";
import { useCampus } from "./flag";

/** From here on the new look is drawn for a laptop: a side menu, columns, dialogs. campus-desktop.css has the same number. */
const WIDE = "(min-width: 1024px)";

function subscribe(f: () => void) {
  const m = window.matchMedia(WIDE);
  m.addEventListener("change", f);
  return () => m.removeEventListener("change", f);
}

/** Is this a laptop-sized screen in the new look? Only for what CSS alone cannot do. */
export function useWide(): boolean {
  const campus = useCampus();
  const wide = useSyncExternalStore(subscribe, () => window.matchMedia(WIDE).matches, () => false);
  return campus && wide;
}
