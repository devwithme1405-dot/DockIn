"use client";

import { LATEST } from "@/lib/changelog";

// Which release the Updates row last showed as read ("New: …" until opened).
const SEEN_KEY = "dockin-updates-seen";
const seenListeners = new Set<() => void>();
export function readSeen(): string {
  try {
    return localStorage.getItem(SEEN_KEY) ?? "";
  } catch {
    return LATEST;
  }
}
export function markUpdatesSeen() {
  try {
    localStorage.setItem(SEEN_KEY, LATEST);
  } catch {
    /* private mode */
  }
  seenListeners.forEach((f) => f());
}
export function subscribeSeen(f: () => void) {
  seenListeners.add(f);
  return () => seenListeners.delete(f);
}
