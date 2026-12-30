import { Capacitor, SystemBars, SystemBarsStyle } from "@capacitor/core";
import type { ThemePref } from "@/lib/types";

const THEME_COLOR = { light: "#f2e4cb", dark: "#1c140e" } as const;

// The whole interface was sized to read well a touch smaller than 1:1, so the
// comfortable size — the one everything was drawn for — is the largest option,
// and the two below it are tighter again. Larger-than-this is deliberately not
// offered; the app already breathes at "Large".
const DEFAULT_TEXT_SCALE = 0.9;
export const TEXT_SCALES = [0.78, 0.84, 0.9] as const;
export const TEXT_SCALE_LABELS = ["Small", "Medium", "Large"] as const;

/** A stored size, or the default when it is unset or from the older range. */
export function normTextScale(scale: number | undefined): number {
  return TEXT_SCALES.includes(scale as (typeof TEXT_SCALES)[number]) ? (scale as number) : DEFAULT_TEXT_SCALE;
}

/**
 * iOS Safari / iPadOS — where CSS `zoom` reflows and jumps the whole page (the
 * app "tudta" on iPhone). iPadOS 13+ reports itself as a Mac, so a touch Mac
 * counts too. Everything else (Android app, desktop) keeps zoom.
 */
function isIOSWeb(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  return /iP(hone|ad|od)/.test(ua) || (/Macintosh/.test(ua) && (navigator.maxTouchPoints || 0) > 1);
}

/** Scales the whole interface, the way the phone's own text-size setting does. */
export function applyTextScale(scale: number | undefined): void {
  if (typeof document === "undefined") return;
  const s = normTextScale(scale);
  // iOS Safari mishandles CSS `zoom` (it reflows fixed/safe-area layout and makes
  // the page overflow), so there we scale the page the native way — the viewport's
  // initial-scale — which matches the Android WebView's zoom without the overflow.
  if (isIOSWeb()) {
    document.documentElement.style.zoom = "";
    const mv = document.querySelector('meta[name="viewport"]');
    if (mv) mv.setAttribute("content", `width=device-width, initial-scale=${s}, viewport-fit=cover`);
  } else {
    document.documentElement.style.zoom = s === 1 ? "" : String(s);
  }
  try {
    localStorage.setItem("dockin-text-scale", String(s));
  } catch {
    /* private mode: ignore */
  }
}

export function applyTheme(pref: ThemePref, remember = true): void {
  if (typeof document === "undefined") return;
  const dark =
    pref === "dark" ||
    (pref === "system" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches);
  const root = document.documentElement;
  root.dataset.theme = dark ? "dark" : "light";
  // Browser/status-bar colour follows the app's choice, not just the phone's.
  const colour = dark ? THEME_COLOR.dark : THEME_COLOR.light;
  document
    .querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
    .forEach((m) => (m.content = colour));
  if (remember) {
    try {
      localStorage.setItem("dockin-theme", pref);
    } catch {
      /* private mode: ignore */
    }
  }
  // The clock and battery follow the APP's theme: dark icons on the light
  // page, light icons on the dark one — even when the phone itself is in the
  // other mode (otherwise they vanish into the page).
  if (Capacitor.isNativePlatform()) {
    void SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => {});
  }
}
