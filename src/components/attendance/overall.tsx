"use client";

import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { StickyBar } from "@/components/PageHeader";
import { PaperIconButton } from "@/components/Paper";
import { cx, inputCls, useCountUp } from "@/components/ui";
import { daysBetweenDates } from "@/lib/dates";
import type { AttendanceState } from "@/lib/types";

export const TONE: Record<AttendanceState, string> = {
  none: "text-muted",
  safe: "text-text",
  warn: "text-warn",
  danger: "text-danger",
};

export function overallLine(state: AttendanceState, target: number, mustAttend: number, canMiss: number): string {
  if (state === "none") return "Mark a few classes to begin";
  if (state === "danger")
    return Number.isFinite(mustAttend)
      ? `Attend the next ${mustAttend} ${mustAttend === 1 ? "class" : "classes"} to reach ${target}%`
      : `You are below ${target}%`;
  if (state === "warn") return `Right on the edge of ${target}%`;
  return Number.isFinite(canMiss)
    ? `Above ${target}% — you can miss ${canMiss} more ${canMiss === 1 ? "class" : "classes"}`
    : `Comfortably above ${target}%`;
}

/** Back, the title in the middle, the holiday calendar on the right. */
export function Header() {
  return (
    <StickyBar className="px-5 pb-2.5">
      <div className="grid h-12 grid-cols-[44px_1fr_44px] items-center gap-2">
        <PaperIconButton label="Back to Today" href="/">
          <ArrowLeft size={20} strokeWidth={2.4} />
        </PaperIconButton>
        <h1 className="font-display truncate text-center text-[22px] font-extrabold tracking-[-0.03em]">Attendance</h1>
        {/* The calendar lives on the Timetable screen now — one place for it. */}
        <span aria-hidden />
      </div>
    </StickyBar>
  );
}

export function CountPct({ pct, className }: { pct: number | null; className?: string }) {
  const shown = useCountUp(pct ?? 0, 900);
  return <span className={className}>{pct === null ? "--" : `${Math.round(shown)}%`}</span>;
}

/** Any whole-number target from 1 to 100 (DockIn 3). */
export function CustomTarget({ current, onSave }: { current: number; onSave: (t: number) => Promise<void> }) {
  const [v, setV] = useState(String(current));
  const n = Number(v);
  const ok = /^\d{1,3}$/.test(v.trim()) && n >= 1 && n <= 100;
  return (
    <form
      className="mt-3 flex items-center gap-2 border-t border-dashed border-line pt-4 pb-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (ok) void onSave(n);
      }}
    >
      <label className="flex-1">
        <span className="mb-1 block text-[13px] font-medium text-muted">Custom</span>
        <span className="relative block">
          <input
            inputMode="numeric"
            value={v}
            onChange={(e) => setV(e.target.value.replace(/[^0-9]/g, "").slice(0, 3))}
            aria-label="Custom target percent"
            className={cx(inputCls, "h-11 w-full pr-9 text-[15px]")}
          />
          <span className="absolute top-1/2 right-3 -translate-y-1/2 text-[15px] font-bold text-muted">%</span>
        </span>
      </label>
      <button type="submit" disabled={!ok} className="btn-leather mt-6 h-11 rounded-xl px-5 text-[14px] disabled:opacity-50">
        Set
      </button>
    </form>
  );
}

/** Days a holiday covers, both ends included. */
export function spanDays(h: { date: string; endDate: string }): number {
  return daysBetweenDates(h.date, h.endDate) + 1;
}

/** A subject opens its own page, or Camu's class list when Camu is the source. */
export function SubjectLink({
  id,
  camu,
  onOpen,
  className,
  children,
}: {
  id: string;
  camu: boolean;
  onOpen: (id: string) => void;
  className: string;
  children: React.ReactNode;
}) {
  if (camu)
    return (
      <button type="button" onClick={() => onOpen(id)} className={className}>
        {children}
      </button>
    );
  return (
    <Link href={`/attendance/${id}`} className={className}>
      {children}
    </Link>
  );
}
