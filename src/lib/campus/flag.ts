"use client";

import { useEffect, useSyncExternalStore } from "react";
import { DockIn, isNativeApp } from "../native";

/**
 * The new look is for the website, in every browser on every device, and the
 * preview APK, all of it: no switch, every screen. Only the everyday Android app
 * keeps the look it has, whatever is deployed; that code stays as it is.
 *
 * This is deliberately not `usePreview()`: that switch is on for everyone since
 * DockIn 3 went live, so it can no longer keep anything to the preview build.
 *
 * The screens packed inside the preview APK already know they are (see the head
 * script in app/layout.tsx), so even the very first launch paints the new look.
 * What the phone says is remembered for every launch after that.
 */
const CHANNEL = "dockin-channel";

const listeners = new Set<() => void>();
let asked = false;

function get(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function isCampus(): boolean {
  if (typeof window === "undefined" || document.documentElement.hasAttribute("data-admin")) return false;
  // "in-app" is set before the first paint (app/layout.tsx), so the everyday app never shows a frame of this.
  return isNativeApp() || document.documentElement.classList.contains("in-app") ? get(CHANNEL) === "preview" : true;
}

function paint() {
  if (typeof document === "undefined") return;
  if (isCampus()) document.documentElement.dataset.ui = "campus";
  else delete document.documentElement.dataset.ui;
}

function tell() {
  paint();
  listeners.forEach((f) => f());
}

/** Ask the phone once which build this is. An older build has no answer: never the test look. */
function ask() {
  if (asked || typeof window === "undefined") return;
  asked = true;
  paint();
  if (!isNativeApp()) return;
  DockIn.channel()
    .then(({ channel }) => {
      if (channel === "preview") localStorage.setItem(CHANNEL, "preview");
      else localStorage.removeItem(CHANNEL);
    })
    .catch(() => {
      try {
        localStorage.removeItem(CHANNEL);
      } catch {
        /* private mode */
      }
    })
    .finally(tell);
}

function subscribe(f: () => void) {
  listeners.add(f);
  return () => {
    listeners.delete(f);
  };
}

export function useCampus(): boolean {
  const on = useSyncExternalStore(subscribe, isCampus, () => false);
  useEffect(ask, []);
  return on;
}
