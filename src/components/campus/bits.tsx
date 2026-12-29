"use client";

import type { ReactNode } from "react";
import { fmtPct } from "@/lib/attendance";
import { cx } from "@/components/ui";

/** Tabs that say which one is on, everywhere the same. */
export function Seg<T extends string>({ value, onChange, options, label, className }: { value: T; onChange: (v: T) => void; options: readonly (readonly [T, ReactNode])[]; label: string; className?: string }) {
  return (
    <div role="tablist" aria-label={label} className={cx("cp-seg", className)}>
      {options.map(([v, text]) => (
        <button key={v} type="button" role="tab" aria-selected={v === value} onClick={() => onChange(v)}>
          {text}
        </button>
      ))}
    </div>
  );
}

export function H2({ children, right, className }: { children: ReactNode; right?: ReactNode; className?: string }) {
  return (
    <div className={cx("flex items-baseline justify-between gap-3 px-5", className)}>
      <h2 className="min-w-0 text-[21px] leading-tight font-bold tracking-[-0.025em]">{children}</h2>
      {right}
    </div>
  );
}

/**
 * Whole numbers, the way Camu shows them, except where rounding would tell a
 * lie: 74.6% is not 75% when 75 is the line.
 */
export function pctText(p: number | null, target: number): string {
  if (p === null) return "--";
  if (p < target && Math.round(p) >= target) return `${Math.min(Math.floor(p * 10) / 10, target - 0.1).toFixed(1)}%`;
  return fmtPct(p);
}

/** For "what if": one class moves the figure by a fraction, so show the fraction. */
export const pctFine = (p: number) => `${(Math.floor(p * 10 + 1e-6) / 10).toFixed(1).replace(/\.0$/, "")}%`;
