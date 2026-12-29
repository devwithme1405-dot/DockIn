"use client";

import { useEffect, useSyncExternalStore } from "react";
import { DockIn, isNativeApp } from "../native";

/**
 * The campus look (every screen a place on campus) is a TEST: it exists only in
 * the preview APK, and there only once its owner switches it on (Profile →
 * Appearance → New look), because other people carry that APK too. Everybody else — the everyday app, the web, iPhones — keeps
 * the look they have, whatever is deployed.
 *
 * This is deliberately not `usePreview()`: that switch is on for everyone since
 * DockIn 3 went live, so it can no longer keep anything to the test build.
 *
 * What the phone says is remembered, so the next launch paints the right look
 * from the first frame (see the head script in app/layout.tsx).
 */
const CHANNEL = "dockin-channel";
/** "campus" = switched on by the person testing it. Anything else is the everyday look. */
const CHOICE = "dockin-ui";

const listeners = new Set<() => void>();
let asked = false;

function get(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** This is the preview build (whether or not the new look is switched on). */
export function onPreviewBuild(): boolean {
  return typeof window !== "undefined" && isNativeApp() && get(CHANNEL) === "preview";
}

export function isCampus(): boolean {
  return onPreviewBuild() && get(CHOICE) === "campus";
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

/** Settings → Appearance on the preview build. */
export function setCampus(on: boolean): void {
  try {
    if (on) localStorage.setItem(CHOICE, "campus");
    else localStorage.removeItem(CHOICE);
  } catch {
    /* private mode */
  }
  tell();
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

export function useOnPreviewBuild(): boolean {
  return useSyncExternalStore(subscribe, onPreviewBuild, () => false);
}
