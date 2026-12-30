"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { Cap3D, InkBar, Notebook, TrendPill } from "@/components/Paper";
import { cx, useCountUp } from "@/components/ui";
import { describe } from "@/lib/attendance";
import { fmtTime } from "@/lib/dates";
import type { AttendanceSummary } from "@/lib/types";

/** "9:00 am" → "9:00 AM", the way it is written on a timetable. */
export const clock = (t: string) => fmtTime(t).toUpperCase();

// ---------- the attendance card ----------

export function AttendanceCard({ overall, trend, target }: { overall: AttendanceSummary; trend: number | null; target: number }) {
  const shown = useCountUp(overall.pct ?? 0, 900);
  const tone = overall.state === "danger" ? "text-danger" : overall.state === "warn" ? "text-warn" : "text-muted";
  return (
    <Link href="/attendance" className="mx-5 mt-7 block transition active:scale-[0.99]" aria-label="Attendance">
      <Notebook className="px-4 pb-4">
        <div className="flex items-center gap-3.5">
          <span className="grid size-[78px] shrink-0 place-items-center rounded-[22px] bg-accent-soft shadow-[inset_0_1px_3px_rgb(var(--shadow-ink)/0.16)]">
            <Cap3D size={68} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-bold text-muted">Attendance</p>
            <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <p className="font-display text-[44px] leading-none font-extrabold tracking-[-0.045em] tnum">
                {overall.pct === null ? "--" : `${Math.round(shown)}%`}
              </p>
              {trend !== null && trend !== 0 && <TrendPill delta={trend} />}
            </div>
          </div>
          <ChevronRight size={22} className="shrink-0 text-muted" />
        </div>
        <InkBar pct={overall.pct} target={target} state={overall.state} className="mt-4" />
        <p className={cx("mt-2.5 text-[13px] font-semibold", tone)}>
          {overall.state === "none" ? "Mark a few classes to begin" : `Target ${target}% · ${describe(overall)}`}
        </p>
      </Notebook>
    </Link>
  );
}

// ---------- the 2x2 cards ----------

export function StatCard({
  href,
  icon,
  label,
  value,
  foot,
  tint,
  valueSmall,
}: {
  href: string;
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  foot: React.ReactNode;
  tint?: string;
  valueSmall?: boolean;
}) {
  return (
    <Link href={href} className={cx("lift block rounded-3xl p-3.5 transition active:scale-[0.98]", tint)} aria-label={label}>
      <div className="flex items-start justify-between gap-2">
        <span className="grid size-10 place-items-center rounded-2xl bg-card/80 shadow-[inset_0_1px_0_rgb(255_255_255/0.6),0_1px_2px_rgb(var(--shadow-ink)/0.14)]">
          {icon}
        </span>
      </div>
      <p className="mt-2.5 text-[12.5px] font-bold text-muted">{label}</p>
      <p
        className={cx(
          "font-display mt-0.5 truncate font-extrabold tracking-[-0.03em] tnum",
          valueSmall ? "text-[17px] leading-tight" : "text-[24px] leading-none",
        )}
      >
        {value}
      </p>
      <div className="mt-1.5">{foot}</div>
    </Link>
  );
}

export function QuickAction({ href, icon, label }: { href: string; icon: React.ReactNode; label: string }) {
  return (
    <Link
      href={href}
      className="lift flex flex-col items-center justify-center gap-1.5 rounded-2xl bg-accent-soft py-3.5 text-center transition active:scale-[0.97]"
    >
      <span className="grid size-9 place-items-center rounded-full bg-card text-accent shadow-[0_1px_2px_rgb(var(--shadow-ink)/0.18)]">
        {icon}
      </span>
      <span className="text-[12px] font-bold">{label}</span>
    </Link>
  );
}
