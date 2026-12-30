"use client";

import { useState } from "react";
import { Minus, Plus, RotateCcw } from "lucide-react";
import type { Row } from "@/components/campus/attendance/rows";
import { H2, pctFine, pctText, Seg } from "@/components/campus/bits";
import { cx } from "@/components/ui";
import { after } from "@/lib/campus/semester";

// ---------- what if ----------

/** "Skip the next 4, land at 78%", on a slider. Never more than there are classes left. */
export function WhatIf({ present, total, left, target }: { present: number; total: number; left: number | null; target: number }) {
  const [n, setN] = useState(0);
  const [mode, setMode] = useState<"skip" | "attend">("skip");
  const max = Math.min(left ?? 30, 60);
  const at = Math.min(n, max);
  const then = at ? after(present, total, at, mode) : null;
  const good = then !== null && then + 1e-9 >= target;

  if (!max || !total) return null;
  return (
        <div className="mt-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMode((m) => (m === "skip" ? "attend" : "skip"))}
              className="rounded-full bg-ink px-3.5 py-2 text-[14.5px] font-bold text-on-ink"
              aria-label={`${mode === "skip" ? "Skip" : "Attend"}. Tap to switch`}
            >
              {mode === "skip" ? "Skip" : "Attend"}
            </button>
            <p className="min-w-0 flex-1 text-[15px] font-semibold" aria-live="polite">
              {at ? (
                <>
                  next {at}, land at <b className={cx("text-[19px] tnum", good ? "text-safe" : "text-danger")}>{pctFine(then!)}</b>
                </>
              ) : (
                "slide to see what happens"
              )}
            </p>
          </div>
          <input type="range" className="cp-range" min={0} max={max} value={at} onChange={(e) => setN(Number(e.target.value))} aria-label={`Classes to ${mode}`} />
        </div>
  );
}

// ---------- the planner ----------

/** Subject by subject: miss (or attend) this many, and see where each one lands. */
export function Planner({ rows, target, tomorrow, over, name }: { rows: Row[]; target: number; tomorrow: Map<string, number>; over: boolean; name: string }) {
  const [mode, setMode] = useState<"skip" | "attend">("skip");
  const [plan, setPlan] = useState<Record<string, number>>({});
  const with_ = rows.filter((r) => r.total > 0);
  if (!with_.length) return <p className="mx-5 rounded-3xl bg-card px-5 py-6 text-[15px] text-muted">The planner starts working once your first classes are marked.</p>;
  const cap = (r: Row) => (r.left === null || over ? 60 : r.left);
  const of = (r: Row) => Math.min(plan[r.id] ?? 0, cap(r));
  const n = with_.reduce((s, r) => s + of(r), 0);
  const present = with_.reduce((s, r) => s + r.present, 0);
  const total = with_.reduce((s, r) => s + r.total, 0);
  const now = (present / total) * 100;
  const then = after(present, total, n, mode)!;
  const set = (r: Row, v: number) => setPlan((p) => ({ ...p, [r.id]: Math.max(0, Math.min(cap(r), v)) }));
  return (
    <section aria-label="Subject planner">
      <H2>What if I {mode === "skip" ? "miss" : "attend"}...</H2>
      {over && <p className="mt-1 px-5 text-[14px] text-muted">{name} is over. These are its final numbers, so this is only for trying out.</p>}
      <div className="mt-3 flex flex-wrap items-center gap-2 px-5">
        <Seg label="Plan" value={mode} onChange={setMode} options={[["skip", "Miss"], ["attend", "Attend"]] as const} className="w-[180px]" />
        {tomorrow.size > 0 && !over && (
          <button type="button" className="h-11 rounded-full bg-surface-2 px-4 text-[14px] font-bold" onClick={() => setPlan(Object.fromEntries(tomorrow))}>
            Tomorrow
          </button>
        )}
        {n > 0 && (
          <button type="button" className="inline-flex h-11 items-center gap-1.5 rounded-full px-3 text-[14px] font-bold text-muted" onClick={() => setPlan({})}>
            <RotateCcw size={15} /> Clear
          </button>
        )}
      </div>
      <div className="mx-5 mt-3 flex items-center justify-between gap-3 rounded-3xl bg-ink px-5 py-3.5 text-on-ink" aria-live="polite">
        <span className="text-[15px] font-semibold">
          Overall
          <span className="block text-[13.5px] font-medium opacity-80">{n ? `${n} ${n === 1 ? "class" : "classes"} ${mode === "skip" ? "missed" : "attended"}` : "Pick classes below"}</span>
        </span>
        <span className="cp-num text-[26px] whitespace-nowrap">
          {n > 0 && <span className="text-[18px] opacity-70">{pctFine(now)} → </span>}
          {n ? pctFine(then) : pctText(now, target)}
        </span>
      </div>
      <ul className="mt-2 px-5">
        {with_.map((r) => {
          const k = of(r);
          const a = after(r.present, r.total, k, mode)!;
          const ok = a + 1e-9 >= target;
          return (
            <li key={r.id} className="ruled-row flex items-center gap-3 py-3">
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-[15.5px] leading-tight font-bold [overflow-wrap:anywhere]">{r.name}</span>
                <span className="mt-1 block text-[14px] tnum">
                  <span className="text-muted">
                    {r.present}/{r.total}, {k > 0 ? pctFine((r.present / r.total) * 100) : pctText((r.present / r.total) * 100, target)}
                  </span>
                  {k > 0 && (
                    <b className={ok ? "text-safe" : "text-danger"}>
                      {" → "}
                      {pctFine(a)}
                    </b>
                  )}
                </span>
              </span>
              <span className="flex shrink-0 items-center">
                <button type="button" className="cp-step" disabled={k === 0} onClick={() => set(r, k - 1)} aria-label={`One fewer ${r.name}`}>
                  <Minus size={17} strokeWidth={2.6} />
                </button>
                <span className="w-8 text-center text-[17px] font-bold tnum">{k}</span>
                <button type="button" className="cp-step" disabled={k >= cap(r)} onClick={() => set(r, k + 1)} aria-label={`One more ${r.name}`}>
                  <Plus size={17} strokeWidth={2.6} />
                </button>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
