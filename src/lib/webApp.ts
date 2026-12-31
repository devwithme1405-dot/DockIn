"use client";

import { isNativeApp } from "./native";

/**
 * What the web app needs to behave like an installed one, mostly on iPhone,
 * where every browser is Safari underneath and an app on the home screen gets
 * no refresh, no zoom lock and no say about the keyboard. Android's app does
 * none of this.
 */

/**
 * iOS Safari / iPadOS — where CSS `zoom` reflows and jumps the whole page (the
 * app "tudta" on iPhone). iPadOS 13+ reports itself as a Mac, so a touch Mac
 * counts too. Everything else (Android app, desktop) keeps zoom.
 */
export function isIOSWeb(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  return /iP(hone|ad|od)/.test(ua) || (/Macintosh/.test(ua) && (navigator.maxTouchPoints || 0) > 1);
}

/**
 * The page's size on iOS. Without the upper limit Safari zooms in on every field
 * whose letters show smaller than 16px (all of ours do, at 0.9) and never zooms
 * back out, so one tap on a box left the whole app too big for the screen.
 * The head script in app/layout.tsx writes the same line before the first paint.
 */
export const iosViewport = (scale: number) => `width=device-width, initial-scale=${scale}, minimum-scale=${scale}, maximum-scale=${scale}, user-scalable=no, viewport-fit=cover`;

/** Is a sheet, a chat or a form in use? Then nothing may move or reload under it. */
function busy(): boolean {
  const el = document.activeElement;
  return !!document.querySelector('[role="dialog"]') || !!el?.matches("input, textarea, select, [contenteditable='true']");
}

/**
 * iOS lays the keyboard over the page and slides the page up behind it. While it
 * is up, `--vv-top` and `--vv-h` say which part can be seen (`html.kb`, globals.css),
 * so a chat keeps its name on top and its message box right above the keys.
 */
function followKeyboard(): void {
  const vv = window.visualViewport;
  if (!vv) return;
  const root = document.documentElement;
  const measure = () => {
    const up = window.innerHeight - vv.height > 120 && !!document.activeElement?.matches("input, textarea, [contenteditable='true']");
    root.classList.toggle("kb", up);
    if (!up) return;
    root.style.setProperty("--vv-top", `${Math.round(vv.offsetTop)}px`);
    root.style.setProperty("--vv-h", `${Math.round(vv.height)}px`);
  };
  vv.addEventListener("resize", measure);
  vv.addEventListener("scroll", measure);
  // Safari can leave the page shifted after the keyboard has gone: put it back.
  document.addEventListener("focusout", () =>
    window.setTimeout(() => {
      measure();
      if (!root.classList.contains("kb")) window.scrollTo(window.scrollX, window.scrollY);
    }, 60),
  );
}

let newer = false;
let hiddenAt = 0;

/** Reload into the new version if one has taken over. True when it does. */
export function takeNewVersion(): boolean {
  if (!newer) return false;
  window.location.reload();
  return true;
}

/** Ask for a new version of the app now (it installs by itself in the background). */
export const checkVersion = (): Promise<unknown> => navigator.serviceWorker?.getRegistration().then((r) => r?.update()).catch(() => {}) ?? Promise.resolve();

/**
 * An app on the home screen can stay open for days and never load a page again,
 * so it kept running the version it was opened with. It now looks for a new one
 * each time it comes back, and changes over then, when nothing is in use.
 */
function keepCurrent(): void {
  const sw = navigator.serviceWorker;
  if (!sw) return;
  // The first worker ever is this same version, not a newer one.
  let had = !!sw.controller;
  sw.addEventListener("controllerchange", () => {
    newer = had;
    had = true;
    if (newer) settleIn();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      hiddenAt = Date.now();
      return;
    }
    if (Date.now() - hiddenAt > 3_000 && !busy() && takeNewVersion()) return;
    if (Date.now() - hiddenAt > 60_000) void checkVersion();
  });
}

/**
 * Opening DockIn right after an update shows the copy on the phone, which is the
 * old one, while the new one is fetched. Once that is here in the first minute,
 * change over by itself, as soon as nothing is being touched or typed.
 */
function settleIn(): void {
  if (performance.now() > 60_000) return;
  let touched = performance.now() - 2_000;
  const stir = () => (touched = performance.now());
  for (const e of ["pointerdown", "keydown", "scroll"]) document.addEventListener(e, stir, { capture: true, passive: true });
  const id = window.setInterval(() => {
    if (performance.now() > 90_000) window.clearInterval(id);
    else if (document.visibilityState === "visible" && performance.now() - touched > 1_500 && !busy()) takeNewVersion();
  }, 500);
}

let started = false;
export function startWebApp(): void {
  if (started || typeof window === "undefined" || isNativeApp()) return;
  started = true;
  keepCurrent();
  if (!isIOSWeb()) return;
  followKeyboard();
  // Two fingers must not blow the app up either; the map and photos do their own zoom.
  for (const e of ["gesturestart", "gesturechange"]) document.addEventListener(e, (ev) => ev.preventDefault(), { passive: false });
}
