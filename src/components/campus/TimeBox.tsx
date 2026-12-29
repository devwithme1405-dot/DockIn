"use client";

import { useState } from "react";
import { cx } from "@/components/ui";
import { DAYOUT_END, PASS_START } from "@/lib/outpass";

const pad = (n: number) => String(n).padStart(2, "0");
const show = (hm: string) => `${Number(hm.slice(0, 2)) % 12 || 12}:${hm.slice(3)}`;

/**
 * What was typed, as a time: "4", "430", "4:30", "4.30", "16:30", "4pm". The half
 * of the day is the one on the switch unless the digits say otherwise.
 */
export function readTime(raw: string, pm: boolean): { hm: string; pm: boolean } | null {
  const m = /^\s*(\d{1,2})\s*[:.\s]?\s*([0-5]\d)?\s*(a|p)?m?\s*$/i.exec(raw) ?? /^\s*(\d{1,2})([0-5]\d)\s*(a|p)?m?\s*$/i.exec(raw);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (h > 23 || (h === 0 && !m[2])) return null;
  const half = m[3] ? m[3].toLowerCase() === "p" : h > 12 ? true : h === 0 ? false : pm;
  return { hm: `${pad((h % 12) + (half ? 12 : 0))}:${pad(min)}`, pm: half };
}

/** Tap, type the time, tap AM or PM. That is all. */
export function TimeBox({ label, value, onChange, focus }: { label: string; value: string; onChange: (hm: string) => void; /** Bumped to put the cursor here. */ focus?: number }) {
  const [text, setText] = useState<string | null>(null);
  const pm = value >= "12:00";
  const out = value < PASS_START || value > DAYOUT_END;
  const set = (raw: string) => {
    setText(raw);
    // An hour alone is read the way it is meant: 9 is morning, 2 is afternoon.
    const h = /^\s*(\d{1,2})\s*$/.exec(raw);
    const guess = h && Number(h[1]) >= 1 && Number(h[1]) <= 12 ? (Number(h[1]) === 12 || Number(h[1]) < 7 ? true : Number(h[1]) === 7 ? pm : false) : pm;
    const r = readTime(raw, raw.trim().length <= 2 ? guess : pm);
    if (r) onChange(r.hm);
  };
  return (
    <div className={cx("cp-timebox", out && "cp-timebox-bad")}>
      <label className="min-w-0 flex-1">
        <span className="block text-[13px] text-muted">{label}</span>
        <input
          key={focus}
          autoFocus={!!focus}
          inputMode="text"
          enterKeyHint="done"
          autoComplete="off"
          value={text ?? show(value)}
          aria-label={`${label} time`}
          // Tapped: the time steps back to a hint, so typing starts clean. Left empty, it stays as it was.
          placeholder={show(value)}
          onFocus={() => setText("")}
          onChange={(e) => set(e.target.value.slice(0, 8))}
          onBlur={() => setText(null)}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          className="cp-num mt-1 w-full bg-transparent text-[25px] leading-[1.1] outline-none"
        />
      </label>
      <div role="radiogroup" aria-label={`${label}, AM or PM`} className="cp-ampm">
        {(["AM", "PM"] as const).map((x) => {
          const on = (x === "PM") === pm;
          return (
            <button
              key={x}
              type="button"
              role="radio"
              aria-checked={on}
              // Keeps the keyboard where it is.
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => {
                if (on) return;
                const h = Number(value.slice(0, 2));
                onChange(`${pad(x === "PM" ? h + 12 : h - 12)}:${value.slice(3)}`);
              }}
            >
              {x}
            </button>
          );
        })}
      </div>
    </div>
  );
}
