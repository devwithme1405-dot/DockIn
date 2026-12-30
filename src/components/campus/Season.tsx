"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { toDateStr } from "@/lib/dates";
import { useCampus } from "@/lib/campus/flag";
import { seasonOf, type Season } from "@/lib/campus/season";
import { useMinute } from "./Scene";

// ---------- on or off ----------

const KEY = "dockin-season";
const subs = new Set<() => void>();
const chosen = () => {
  try {
    return localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
};
export function setSeasonOn(on: boolean) {
  try {
    if (on) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, "off");
  } catch {
    /* private mode */
  }
  subs.forEach((f) => f());
}
export function useSeasonOn(): boolean {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => void subs.delete(f);
    },
    chosen,
    () => false,
  );
}

/** What the app is dressed up for right now; null most of the year, or when switched off. */
export function useSeason(): Season {
  const campus = useCampus();
  const on = useSeasonOn();
  useMinute(); // past midnight the date changes by itself
  return campus && on ? seasonOf(toDateStr()) : null;
}

// ---------- the snow ----------

/** One soft flake, drawn once and stamped: pale blue in the light theme, so it shows on the sky and on a white page. */
function flake(size: number, dark: boolean): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const x = c.getContext("2d")!;
  const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, dark ? "rgba(255,255,255,1)" : "rgba(226,239,251,1)");
  g.addColorStop(0.5, dark ? "rgba(255,255,255,.95)" : "rgba(203,223,243,.95)");
  g.addColorStop(0.78, dark ? "rgba(255,255,255,.35)" : "rgba(176,205,234,.5)");
  g.addColorStop(1, dark ? "rgba(255,255,255,0)" : "rgba(176,205,234,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, size, size);
  return c;
}

/**
 * Snow over the whole app, New Year only. One small canvas at half the frame
 * rate; it notices a slow phone and thins out, and stops when the app is put
 * away or nobody has touched it for a while.
 */
export function Snow() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current;
    const x = el?.getContext("2d");
    if (!el || !x || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const lite = document.documentElement.classList.contains("lite");
    let [w, h, k] = [0, 0, 1];
    const size = () => {
      k = Math.min(lite ? 1 : 1.5, window.devicePixelRatio || 1);
      w = el.clientWidth;
      h = el.clientHeight;
      el.width = Math.round(w * k);
      el.height = Math.round(h * k);
    };
    size();
    let n = Math.round((lite ? 22 : 46) * Math.min(1.6, w / 400));
    const R = Math.random;
    const all = Array.from({ length: n }, () => {
      const far = R();
      return { x: R() * w, y: R() * h, r: 1.9 + far * far * 3.9, v: 16 + far * 34, a: R() * 6.28, s: 0.5 + R() * 0.9, d: 5 + R() * 13 };
    });
    const dark = () => document.documentElement.dataset.theme === "dark";
    let [was, art] = [dark(), flake(32, dark())];
    let [raf, last, touched, wind, scroll, late] = [0, 0, performance.now(), 0, window.scrollY, 0];
    const step = (t: number) => {
      raf = 0;
      if (document.hidden) return;
      // Left alone for a minute and a half: the snow has settled, and the battery rests.
      const idle = t - touched;
      if (idle > 95_000) {
        x.clearRect(0, 0, el.width, el.height);
        return;
      }
      raf = requestAnimationFrame(step);
      if (t - last < 30) return;
      const gap = t - (last || t - 33);
      last = t;
      if (gap > 70 && gap < 500) {
        if (++late > 12 && n > 12) {
          n = Math.round(n * 0.6);
          late = 0;
        }
      } else if (late) late -= 0.25;
      const dt = Math.min(0.06, gap / 1000);
      if (dark() !== was) art = flake(32, (was = !was));
      x.clearRect(0, 0, el.width, el.height);
      x.globalAlpha = Math.min(1, (95_000 - idle) / 5000);
      wind *= Math.exp(-dt * 3);
      for (let i = 0; i < n; i++) {
        const f = all[i];
        f.a += dt * f.s;
        f.y += (f.v + wind * (f.r / 5)) * dt;
        if (f.y > h + 8) {
          f.y = -8;
          f.x = R() * w;
        } else if (f.y < -12) f.y = h + 6;
        const s = f.r * 2 * k;
        x.drawImage(art, (f.x + Math.sin(f.a) * f.d) * k - s / 2, f.y * k - s / 2, s, s);
      }
    };
    const wake = () => {
      if (!raf && !document.hidden) {
        last = 0;
        raf = requestAnimationFrame(step);
      }
    };
    const touch = () => {
      touched = performance.now();
      wake();
    };
    // Scrolling blows it about, near flakes more than far ones.
    const onScroll = () => {
      wind = Math.max(-420, Math.min(420, wind - (window.scrollY - scroll) * 5));
      scroll = window.scrollY;
      touch();
    };
    window.addEventListener("resize", size);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointerdown", touch, { passive: true });
    document.addEventListener("visibilitychange", touch);
    wake();
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", size);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointerdown", touch);
      document.removeEventListener("visibilitychange", touch);
    };
  }, []);
  return <canvas ref={ref} className="sn-sky" aria-hidden />;
}

// ---------- fireworks ----------

/** A few seconds of fireworks inside `box`, then the canvas is gone. */
export function fireworks(box: HTMLElement, shots = 7): void {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || box.querySelector(".sn-fire")) return;
  const el = document.createElement("canvas");
  el.className = "sn-fire";
  el.setAttribute("aria-hidden", "true");
  box.append(el);
  const k = Math.min(1.5, window.devicePixelRatio || 1);
  const [w, h] = [el.clientWidth, el.clientHeight];
  el.width = w * k;
  el.height = h * k;
  const x = el.getContext("2d")!;
  x.scale(k, k);
  const R = Math.random;
  const C = ["#ffd36b", "#ff6a4d", "#4fe0c8", "#ffffff", "#ff9a3d", "#8fc8ff"];
  const per = document.documentElement.classList.contains("lite") ? 26 : 46;
  type Bit = { x: number; y: number; vx: number; vy: number; t: number; life: number; c: string };
  let bits: Bit[] = [];
  const queue = Array.from({ length: shots }, (_, i) => ({ at: i * 0.42 + R() * 0.2, x: w * (0.16 + ((i * 0.37) % 0.72)), y: h * (0.12 + R() * 0.26) }));
  const [t0, state] = [performance.now(), { last: performance.now() }];
  const step = (t: number) => {
    const dt = Math.min(0.05, (t - state.last) / 1000);
    state.last = t;
    const now = (t - t0) / 1000;
    while (queue.length && queue[0].at <= now) {
      const s = queue.shift()!;
      const c = C[Math.floor(R() * C.length)];
      for (let i = 0; i < per; i++) {
        const a = (i / per) * 6.283 + R() * 0.12;
        const v = 60 + R() * 70;
        bits.push({ x: s.x, y: s.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: 0.9 + R() * 0.6, c: R() < 0.2 ? "#fff" : c });
      }
    }
    x.clearRect(0, 0, w, h);
    x.lineCap = "round";
    x.lineWidth = 2;
    bits = bits.filter((b) => (b.t += dt) < b.life);
    for (const b of bits) {
      const drag = Math.exp(-dt * 1.7);
      b.vx *= drag;
      b.vy = b.vy * drag + 46 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      x.globalAlpha = Math.min(1, (b.life - b.t) * 1.8);
      x.strokeStyle = b.c;
      x.beginPath();
      x.moveTo(b.x, b.y);
      x.lineTo(b.x - b.vx * 0.06, b.y - b.vy * 0.06);
      x.stroke();
    }
    if (queue.length || bits.length) requestAnimationFrame(step);
    else el.remove();
  };
  requestAnimationFrame(step);
}
