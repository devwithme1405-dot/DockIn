"use client";

import { CalendarDays, ChevronRight } from "lucide-react";
import Link from "next/link";
import type { Dispatch, SetStateAction } from "react";
import { Pic3D } from "@/components/campus/View";
import { Empty, Fact, SubjectRow, type Row } from "@/components/campus/attendance/rows";
import { Semesters } from "@/components/campus/attendance/sheets";
import { H2, pctText } from "@/components/campus/bits";
import type { Sem } from "@/components/campus/useSem";
import { holidayPic } from "@/lib/campus/dayoff";
import type { Outlook, PastSemester } from "@/lib/campus/semester";
import { fmtDay } from "@/lib/dates";
import type { CamuState } from "@/lib/native";

interface SubjectsViewProps {
  camu: CamuState | null;
  counts: { all: number; danger: number; warn: number; safe: number; };
  holiday: { title: string; line: string; } | null;
  monthly: { pct: number; present: number; total: number; } | null;
  o: Outlook;
  onOpen: (id: string) => void;
  openNow: (id: string) => void;
  over: boolean;
  past: PastSemester[];
  rows: Row[];
  sem: Sem;
  setEnds: Dispatch<SetStateAction<boolean>>;
  setPicked: Dispatch<SetStateAction<string>>;
  skipTomorrow: number | null;
  target: number;
  tomorrowN: number;
  totals: { present: number; total: number; };
  trend: number | null;
}

export function SubjectsView({ camu, counts, holiday, monthly, o, onOpen, openNow, over, past, rows, sem, setEnds, setPicked, skipTomorrow, target, tomorrowN, totals, trend }: SubjectsViewProps) {
  return (
    <>
      {totals.total > 0 && (
        <dl className="grid grid-cols-3 gap-2 px-5">
          {over ? (
            <>
              <Fact k="Attended" v={String(totals.present)} />
              <Fact k="Missed" v={String(totals.total - totals.present)} />
              <Fact k="Classes" v={String(totals.total)} />
            </>
          ) : (
            <>
              <Fact k={o.skips || !(o.back ?? o.need) ? "Skips left" : "To attend"} v={String(o.skips || (o.back ?? o.need))} tone={o.skips ? undefined : "text-danger"} />
              <Fact k="This month" v={monthly ? pctText(monthly.pct, target) : "--"} />
              <Fact k="This week" v={trend === null || Math.abs(trend) < 0.05 ? "same" : `${trend > 0 ? "+" : "−"}${Math.abs(trend).toFixed(1).replace(/\.0$/, "")}%`} tone={trend && Math.abs(trend) >= 0.05 ? (trend > 0 ? "text-safe" : "text-danger") : undefined} />
            </>
          )}
        </dl>
      )}
      {skipTomorrow !== null && (
        <p className="mx-5 text-[15.5px] leading-snug">
          Skip {tomorrowN === 1 ? "tomorrow's class" : `all ${tomorrowN} classes tomorrow`} and you land at{" "}
          <b className={skipTomorrow + 1e-9 >= target ? "text-safe" : "text-danger"}>{pctText(skipTomorrow, target)}</b>, {skipTomorrow + 1e-9 >= target ? "still above" : "below"} your {target}%.
        </p>
      )}
      {holiday && (
        <Link href="/timetable?view=calendar" className="mx-5 flex items-center gap-3 rounded-3xl bg-violet-soft py-2.5 pr-5 pl-3 text-violet">
          <Pic3D pic={holidayPic(holiday.title)} size={52} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[16px] font-bold">{holiday.title}</span>
            <span className="block text-[14px]">{holiday.line}</span>
          </span>
          <ChevronRight size={18} className="shrink-0" />
        </Link>
      )}
      <Semesters
        list={[...past.filter((x) => x.total > 0).map((x) => ({ key: x.key, label: x.label, pct: (x.present / x.total) * 100 })).reverse(), ...(totals.total ? [{ key: "now", label: sem.name, pct: (totals.present / totals.total) * 100 }] : [])]}
        target={target}
        onPick={(k) => {
          setPicked(k);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
      />
      {rows.length > 0 ? (
        <section>
          <H2>{counts.danger && !over ? `${counts.danger} below ${target}%` : "Subjects"}</H2>
          <ul className="mt-1 px-5">
            {rows.map((r) => (
              <SubjectRow key={r.id} r={r} target={target} open={camu ? openNow : onOpen} camu={!!camu} />
            ))}
          </ul>
        </section>
      ) : (
        <Empty camu={!!camu} stale={sem.stale} name={sem.name} />
      )}
      <button type="button" onClick={() => setEnds(true)} className="mx-5 flex items-center gap-3 rounded-3xl bg-card px-5 py-3.5 text-left" style={{ width: "calc(100% - 2.5rem)" }}>
        <CalendarDays size={20} className="shrink-0 text-muted" />
        <span className="min-w-0 flex-1 text-[15px]">
          <b className="block">
            Last teaching day {fmtDay(sem.now.end)}
          </b>
          <span className="text-[14px] text-muted">{sem.now.estimated ? "A guess. Tap to set the real date, so skips are exact" : "Skips are counted up to this day"}</span>
        </span>
      </button>
    </>
  );
}
