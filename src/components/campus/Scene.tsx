"use client";

import { memo, useEffect, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { Capacitor, SystemBars, SystemBarsStyle } from "@capacitor/core";
import { skyAt } from "@/lib/campus/sky";
import { TAB_SHOWN, tabOf, type TabPath } from "@/lib/tabs";
import { useScrolled } from "@/components/PageHeader";
import { cx } from "@/components/ui";
import { headArt, type Look } from "./art";

// ---------- one clock for every scene ----------

const subs = new Set<() => void>();
let minuteNow = -1;
let timer = 0;
const read = () => {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
};
function tick() {
  const m = read();
  if (m === minuteNow) return;
  minuteNow = m;
  subs.forEach((f) => f());
}
/**
 * The minute of the day. One timer however many scenes are up, and it wakes a
 * screen only when the minute really changed — nothing redraws every second.
 */
export function useMinute(): number {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      if (subs.size === 1) {
        timer = window.setInterval(tick, 10_000);
        document.addEventListener("visibilitychange", tick);
        window.addEventListener(TAB_SHOWN, tick);
      }
      return () => {
        subs.delete(f);
        if (subs.size) return;
        window.clearInterval(timer);
        document.removeEventListener("visibilitychange", tick);
        window.removeEventListener(TAB_SHOWN, tick);
      };
    },
    () => (minuteNow < 0 ? (minuteNow = read()) : minuteNow),
    () => 720,
  );
}

export const skyVars = (t: number): CSSProperties => {
  const s = skyAt(t);
  return { background: `linear-gradient(${s.top}, ${s.low} 78%)`, color: s.on };
};

// ---------- drawing ----------

/** A drawing. `fit`: keeps its shape, for scenes with people or labels placed on top. */
export const Art = memo(function Art({ html, h, fit, className }: { html: string; h: number; fit?: boolean; className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox={`0 0 390 ${h}`}
      preserveAspectRatio={fit ? "xMidYMid meet" : "xMidYMax slice"}
      className={cx("cp-art", fit ? "cp-art-fit" : "", className)}
      style={fit ? undefined : { height: h }}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
});

/** Head and shoulders in a circle: you, wherever your own picture isn't asked for. */
export const Bust = memo(function Bust({ look, size = 48, bg = "#dcefe4", square }: { look: Look; size?: number; bg?: string; square?: boolean }) {
  return (
    <svg
      aria-hidden
      width={size}
      height={size}
      viewBox="0 0 60 60"
      style={{ background: bg, borderRadius: square ? size * 0.2 : "50%" }}
      className="block shrink-0 overflow-hidden"
      dangerouslySetInnerHTML={{ __html: `<path d="M8 66c0-18 8-23 22-23s22 5 22 23z" fill="${look.shirt}"/><g transform="translate(30 28) scale(1.25)">${headArt(look)}</g>` }}
    />
  );
});

// ---------- the bar at the top ----------

const phone = () => Capacitor.isNativePlatform();
let toneNow = "";
/** Dark or light clock and battery, so they read on whatever is under them. */
function setTone(light: boolean) {
  const t = light ? "light" : "dark";
  if (t === toneNow) return;
  toneNow = t;
  if (phone()) void SystemBars.setStyle({ style: light ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => {});
}
/** The theme set the bars itself: forget what was set here. */
export function forgetTone() {
  toneNow = "";
}

/**
 * Every campus page's top: nothing at rest (the scene runs up behind the
 * clock), and once it has scrolled away, a solid slim bar with the title and
 * the page's buttons. It also keeps the phone's clock readable.
 */
export function SceneBar({ path, title, right, sky, after = 110 }: { path: TabPath; title: ReactNode; right?: ReactNode; sky?: number; after?: number }) {
  const scrolled = useScrolled(after);
  useEffect(() => {
    const set = () => {
      if (tabOf(window.location.pathname) !== path) return;
      const dark = document.documentElement.dataset.theme === "dark";
      setTone(sky === undefined || scrolled ? dark : skyAt(sky).on === "#ffffff");
    };
    set();
    window.addEventListener(TAB_SHOWN, set);
    const seen = new MutationObserver(() => {
      forgetTone();
      set();
    });
    seen.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => {
      window.removeEventListener(TAB_SHOWN, set);
      seen.disconnect();
    };
  }, [path, sky, scrolled]);
  return (
    <div className="no-rise sticky top-0 z-30 h-0">
      <div aria-hidden={!scrolled} className={cx("cp-bar", scrolled && "cp-bar-on")}>
        <p className="min-w-0 flex-1 truncate text-[18px] font-bold">{title}</p>
        {scrolled && right && <div className="flex shrink-0 items-center gap-1.5">{right}</div>}
      </div>
    </div>
  );
}
