"use client";

import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { cx } from "@/components/ui";
import { skyAt } from "@/lib/campus/sky";

/** Covers the screen at least this long, or a quick phone would only see a blink. */
const HOLD = 620;
/** The clouds are off the screen after this. */
const PART = 1000;

/** Where each cloud waits, how wide it is and which way it leaves. Percent of the screen. */
const CLOUDS: [left: number, top: number, wide: number, out: -1 | 1][] = [
  [-34, -6, 104, -1],
  [36, -9, 112, 1],
  [-46, 15, 92, -1],
  [58, 17, 96, 1],
  [-40, 58, 100, -1],
  [48, 55, 104, 1],
  [-30, 77, 116, -1],
  [30, 81, 120, 1],
];

/**
 * Shown from the tap until the campus is really on the screen: clouds close
 * over the page, a pin waits among them, and they part as the camera comes
 * down. The map is never seen half made.
 */
export function MapOpening({ drawn, onPart, onClose }: { drawn: boolean; onPart: () => void; onClose: () => void }) {
  const [night] = useState(() => skyAt(new Date().getHours() * 60 + new Date().getMinutes()).night);
  const [held, setHeld] = useState(false);
  const [gone, setGone] = useState(false);
  const part = drawn && held;
  useEffect(() => {
    const id = window.setTimeout(() => setHeld(true), HOLD);
    return () => window.clearTimeout(id);
  }, []);
  useEffect(() => {
    if (!part) return;
    onPart();
    const id = window.setTimeout(() => setGone(true), PART);
    return () => window.clearTimeout(id);
  }, [part, onPart]);
  if (gone) return null;
  return (
    <div className={cx("cm-open", night && "cm-open-night", part && "cm-part")} role="status">
      <div className="cm-sky" />
      {CLOUDS.map(([left, top, wide, out], i) => (
        <svg key={i} viewBox="0 0 200 100" aria-hidden style={{ left: `${left}%`, top: `${top}%`, width: `${wide}%`, ["--out" as string]: out, ["--i" as string]: i }}>
          <path className="cm-puff-low" d="M34 92a26 26 0 0 1-3-52 36 36 0 0 1 62-18 30 30 0 0 1 47 12 30 30 0 0 1 29 58z" />
          <path className="cm-puff" d="M36 84a23 23 0 0 1-2-45 35 35 0 0 1 60-15 29 29 0 0 1 45 12 26 26 0 0 1 27 48z" />
        </svg>
      ))}
      <div className="cm-land">
        <svg viewBox="0 0 48 60" width="58" height="72" aria-hidden>
          <path d="M24 58C10 41 4 32 4 23a20 20 0 0 1 40 0c0 9-6 18-20 35z" fill="#ff7a33" />
          <circle cx="24" cy="23" r="8.5" fill="#fff" />
        </svg>
        <i aria-hidden />
        <p>Opening the campus</p>
      </div>
      {!part && (
        <button type="button" className="cm-btn" onClick={onClose} aria-label="Back">
          <ArrowLeft size={21} strokeWidth={2.3} />
        </button>
      )}
    </div>
  );
}
