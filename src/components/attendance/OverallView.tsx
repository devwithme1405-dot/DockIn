"use client";

import type { ReactNode } from "react";
import type { SubjectStat } from "@/lib/hooks";
import { ChevronRight, PartyPopper, Target, TrendingDown, TrendingUp } from "lucide-react";
import Link from "next/link";
import type { Dispatch, SetStateAction } from "react";
import { BookTile, InkBar, InkRing, Notebook, SectionTitle, TrendPill } from "@/components/Paper";
import { WhatIf } from "@/components/WhatIf";
import { CountPct, SubjectLink, TONE, overallLine, spanDays } from "@/components/attendance/overall";
import { cx } from "@/components/ui";
import { describe, fmtPct } from "@/lib/attendance";
import { fmtDay } from "@/lib/dates";
import type { CamuState } from "@/lib/native";
import type { AttendanceSummary, CalEvent } from "@/lib/types";

interface OverallViewProps {
  bunk: { pct: number; safe: boolean; } | null;
  bunkOrNeed: { label: string; value: string; up: boolean; };
  camu: CamuState | null;
  coming: CalEvent | { title: string; date: string; endDate: string; } | null;
  monthly: { pct: number; present: number; total: number; } | null;
  onHoliday: CalEvent | { title: string; date: string; endDate: string; };
  overall: AttendanceSummary;
  overallCounts: { present: number; absent: number; cancelled: number; };
  setOpen: Dispatch<SetStateAction<string | null>>;
  setTargetOpen: Dispatch<SetStateAction<boolean>>;
  stats: SubjectStat[];
  subjectList: ReactNode;
  target: number;
  tomorrowCount: number;
  trend: number | null;
}

export function OverallView({ bunk, bunkOrNeed, camu, coming, monthly, onHoliday, overall, overallCounts, setOpen, setTargetOpen, stats, subjectList, target, tomorrowCount, trend }: OverallViewProps) {
  return (
    <>
      <Notebook className="mx-5 mt-6 px-4 pb-3.5" label="Overall attendance">
        <div className="flex items-center gap-3.5">
          <InkRing pct={overall.pct} state={overall.state} size={96} stroke={11} target={target}>
            <div>
              <CountPct pct={overall.pct} className="font-display block text-[22px] leading-none font-extrabold tracking-[-0.04em] tnum" />
              <span className="mt-0.5 block text-[10px] font-bold text-muted">overall</span>
            </div>
          </InkRing>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <p className="text-[15.5px] leading-tight font-extrabold">Overall attendance</p>
              {trend !== null && trend !== 0 && <TrendPill delta={trend} />}
            </div>
            <p className={cx("mt-1 text-[12.5px] leading-snug font-semibold", overall.state === "safe" ? "text-muted" : TONE[overall.state])}>
              {overallLine(overall.state, target, overall.mustAttend, overall.canMiss)}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11.5px] font-semibold text-muted tnum">
              <span>
                <span className="text-safe">{overallCounts.present}</span> present · <span className="text-danger">{overallCounts.absent}</span> absent
              </span>
              {monthly && (
                <span>
                  This month <b className="text-text">{fmtPct(monthly.pct)}</b>
                </span>
              )}
            </div>
          </div>
        </div>
        {overall.state !== "none" && (
          <WhatIf className="mt-3" attended={overall.attended} total={overall.total} target={target} />
        )}
      </Notebook>

      <section className="mt-5 grid grid-cols-2 gap-3 px-5">
        <button onClick={() => setTargetOpen(true)} className="btn-paper flex items-center gap-3 rounded-2xl p-3 text-left">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent">
            <Target size={19} strokeWidth={2.3} />
          </span>
          <span className="min-w-0">
            <span className="block text-[20px] leading-none font-extrabold tnum">{target}%</span>
            <span className="mt-1 block truncate text-[11.5px] font-semibold text-muted">Your target</span>
          </span>
        </button>
        <div className="btn-paper flex items-center gap-3 rounded-2xl p-3">
          <span
            className={cx(
              "grid size-10 shrink-0 place-items-center rounded-xl",
              bunkOrNeed.up ? "bg-danger-soft text-danger" : "bg-safe-soft text-safe",
            )}
          >
            {bunkOrNeed.up ? <TrendingUp size={19} strokeWidth={2.3} /> : <TrendingDown size={19} strokeWidth={2.3} />}
          </span>
          <span className="min-w-0">
            <span className="block text-[20px] leading-none font-extrabold tnum">{bunkOrNeed.value}</span>
            <span className="mt-1 block truncate text-[11.5px] font-semibold text-muted">{bunkOrNeed.label}</span>
          </span>
        </div>
      </section>

      {bunk && (
        <p className="mx-5 mt-4 rounded-2xl border-[1.5px] border-dashed border-card-edge px-4 py-3 text-[13.5px] leading-snug">
          Skip {tomorrowCount === 1 ? "tomorrow's class" : `tomorrow's ${tomorrowCount} classes`} and you land at{" "}
          <b className={cx("font-extrabold tnum", bunk.pct >= target ? "text-safe" : "text-warn")}>{fmtPct(bunk.pct)}</b>
          {bunk.pct >= target ? " — still above target." : ` — below your ${target}%.`}
        </p>
      )}

      {(onHoliday || coming) && (
        <Link
          href="/timetable?view=calendar"
          className="mx-5 mt-3 flex items-center gap-3 rounded-2xl border-[1.5px] border-dashed border-violet/40 bg-violet-soft px-4 py-3 transition active:scale-[0.99]"
        >
          <PartyPopper size={19} className="shrink-0 text-violet" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[14.5px] font-bold text-violet">{onHoliday ? onHoliday.title : coming!.title}</span>
            <span className="block text-[12.5px] text-muted">
              {onHoliday
                ? `Holiday today${spanDays(onHoliday) > 1 ? ` · till ${fmtDay(onHoliday.endDate)}` : ""} · nothing counts against you`
                : `Next holiday · ${fmtDay(coming!.date)}${spanDays(coming!) > 1 ? ` · ${spanDays(coming!)} days` : ""}`}
            </span>
          </span>
          <ChevronRight size={18} className="shrink-0 text-violet" />
        </Link>
      )}

      <SectionTitle className="mt-8">Subjects</SectionTitle>
      {subjectList ?? (
        <Notebook rings={false} className="mx-5 overflow-hidden" label="Subjects">
          <ul>
            {stats.map(({ subject, summary, counts: c }) => (
              <li key={subject.id} className="ruled-row">
                <SubjectLink
                  id={subject.id}
                  camu={!!camu}
                  onOpen={setOpen}
                  className="flex w-full items-center gap-3 px-3.5 py-3.5 text-left transition active:bg-surface-2/60"
                >
                  <BookTile size={42} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-bold">{subject.name}</span>
                    <span className="mt-2 flex items-center gap-2.5">
                      <InkBar pct={summary.pct} target={target} state={summary.state} className="flex-1" />
                      <span className={cx("w-10 shrink-0 text-right text-[14.5px] font-extrabold tnum", TONE[summary.state])}>
                        {fmtPct(summary.pct)}
                      </span>
                    </span>
                    {summary.state !== "none" && (
                      <span className="mt-1.5 flex items-center gap-1.5 text-[12.5px] leading-snug font-bold">
                        <span className="shrink-0 text-muted tnum">Missed {c.absent}</span>
                        <span className="text-muted" aria-hidden>·</span>
                        <span className={cx("truncate", summary.state === "safe" ? "text-safe" : TONE[summary.state])}>
                          {describe(summary)}
                        </span>
                      </span>
                    )}
                  </span>
                  <ChevronRight size={18} className="shrink-0 text-muted" />
                </SubjectLink>
              </li>
            ))}
          </ul>
        </Notebook>
      )}
    </>
  );
}
