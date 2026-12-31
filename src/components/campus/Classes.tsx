"use client";

import { useMemo, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, DoorOpen, UserRound } from "lucide-react";
import { cx } from "@/components/ui";
import { fmtTime, toMinutes, weekdayOf, WEEKDAYS_SHORT } from "@/lib/dates";
import { clock, span, type ClassRow } from "@/lib/campus/day";
import type { DayOff } from "@/lib/campus/dayoff";
import { ComingUp } from "./ComingUp";
import { DayOffCard } from "./DayOff";
import { Seg } from "./bits";
import { WeekGrid } from "@/components/desktop/WeekGrid";
import { useWide } from "@/lib/campus/wide";
import { SceneBar, useMinute } from "./Scene";
import { Classroom, Pic3D } from "./View";

const DOORS = ["#e2603c", "#2f7fc1", "#2c8a63", "#d9415d", "#d08a12"];

/**
 * A lecture hall: its two screens say what is on and what comes next. Under it,
 * the day as a list with its free gaps, so a long break looks like one.
 */
export function CampusClasses({
  rows,
  date,
  today,
  days,
  range,
  dayTitle,
  view,
  onView,
  onDate,
  onWeek,
  calendar,
  top,
  empty,
  unmarked,
  rowsOn,
}: {
  rows: ClassRow[];
  date: string;
  today: string;
  /** The week on screen: its classes, or why there are none. */
  days: { date: string; n: number; off: DayOff | null }[];
  range: string;
  dayTitle: string;
  view: "week" | "calendar";
  onView: (v: "week" | "calendar") => void;
  onDate: (d: string) => void;
  onWeek: (by: 1 | -1) => void;
  calendar: ReactNode;
  top: ReactNode;
  empty: ReactNode;
  unmarked: (r: ClassRow) => ReactNode;
  /** The classes of any day, for the whole week on a laptop. */
  rowsOn: (date: string) => ClassRow[];
}) {
  const wide = useWide();
  const t = useMinute();
  const isToday = date === today;
  const off = days.find((d) => d.date === date)?.off ?? null;
  const list = useMemo(() => rows.map((r, i) => ({ ...r, a: toMinutes(r.from), b: Math.max(toMinutes(r.from) + 5, toMinutes(r.to || r.from)), door: DOORS[i % DOORS.length] })), [rows]);
  const now = isToday ? list.findIndex((r) => t >= r.a && t < r.b) : -1;
  const next = isToday ? list.findIndex((r) => r.a > t) : date > today ? 0 : -1;
  // What the two screens say: this moment on the left, what comes after it on the right.
  const line = (r: (typeof list)[number]) => [r.room, clock(r.a, true)].filter(Boolean).join(", ");
  const count = `${list.length} ${list.length === 1 ? "class" : "classes"}`;
  const then = now >= 0 ? list[now + 1] : next >= 0 ? list[isToday ? next + 1 : 0] : undefined;
  const say = !list.length
    ? { over: dayTitle, h: off?.title ?? "No classes", p: off?.kind === "break" ? (off.left === 1 ? "Classes start tomorrow" : `${off.left} days to go`) : off ? "" : "A free day" }
    : now >= 0
      ? { over: list[now].room || "On now", h: `${span(list[now].b - t)} left`, p: list[now].name }
      : next >= 0 && isToday
        ? { over: line(list[next]), h: `Next in ${span(list[next].a - t)}`, p: list[next].name }
        : { over: dayTitle, h: isToday ? "Done for today" : count, p: isToday ? `${count}, till ${clock(list[list.length - 1].b)}` : `${clock(list[0].a, true)} to ${clock(list[list.length - 1].b, true)}` };
  const there = list.filter((r) => r.status === "present").length;
  const seen = list.filter((r) => r.status).length;

  return (
    <div className={cx("cd-page cd-classes", view === "calendar" && "cd-cal")}>
      <SceneBar path="/timetable" title="Classes" />
      <header className="cp-scene cp-hallscene">
        <p className="absolute top-[calc(var(--sat)+0.35rem)] left-5 z-[2] text-[15px] font-bold">Classes</p>
        <Classroom
          full={now >= 0}
          left={
            <>
              <small className="truncate">{say.over}</small>
              <h1 className="line-clamp-2">{say.h}</h1>
              {say.p && <small className="line-clamp-2">{say.p}</small>}
            </>
          }
          right={
            off && !list.length ? (
              <span className="flex items-center gap-2">
                <Pic3D pic={off.pic} size={52} />
                <small className="min-w-0">{off.kind === "break" ? off.line.replace("Semester break. ", "") : off.line}</small>
              </span>
            ) : then ? (
              <>
                <small className="truncate">{line(then)}</small>
                <b className="line-clamp-2">{then.name}</b>
              </>
            ) : seen ? (
              <>
                <small>Attended</small>
                <b>
                  {there} of {seen}
                </b>
              </>
            ) : list.length ? (
              <b>{now >= 0 ? "Last class of the day" : "Nothing after this"}</b>
            ) : (
              <small>Nothing on MyCamu for this day</small>
            )
          }
        />
      </header>

      <div className="cp-sheet space-y-5 pb-4">
        <Seg label="Timetable view" value={view} onChange={onView} options={[["week", "Week"], ["calendar", "Calendar and trips"]] as const} className="mx-5" />
        {view === "calendar" ? (
          calendar
        ) : (
          <>
            {top}
            {wide && (
              <section aria-label="The week" className="cd-panel cd-weekbox">
                <div className="mb-3 flex items-center gap-2">
                  <button type="button" aria-label="Previous week" onClick={() => onWeek(-1)} className="cp-step">
                    <ChevronLeft size={19} />
                  </button>
                  <button type="button" aria-label="Next week" onClick={() => onWeek(1)} className="cp-step">
                    <ChevronRight size={19} />
                  </button>
                  <p className="ml-1 flex-1 text-[19px] font-bold tracking-[-0.02em] tnum">{range}</p>
                  {!isToday && (
                    <button type="button" onClick={() => onDate(today)} className="h-10 rounded-full bg-surface-2 px-5 text-[14.5px] font-bold">
                      Today
                    </button>
                  )}
                </div>
                <WeekGrid days={days} rowsOn={rowsOn} date={date} today={today} onDate={onDate} />
              </section>
            )}
            <div className="cd-hide">
              <div className="flex items-center justify-between px-5">
                <button type="button" aria-label="Previous week" onClick={() => onWeek(-1)} className="cp-step">
                  <ChevronLeft size={19} />
                </button>
                <p className="text-[15.5px] font-bold tnum">{range}</p>
                <button type="button" aria-label="Next week" onClick={() => onWeek(1)} className="cp-step">
                  <ChevronRight size={19} />
                </button>
              </div>
              <div className="mt-2 grid grid-cols-7 gap-1 px-4">
                {days.map(({ date: d, n, off: o }) => {
                  const on = d === date;
                  const rest = !!o && !n;
                  return (
                    <button key={d} type="button" aria-pressed={on} aria-label={`${WEEKDAYS_SHORT[weekdayOf(d)]} ${Number(d.slice(8))}, ${n ? `${n} ${n === 1 ? "class" : "classes"}` : (o?.title ?? "no classes")}`} onClick={() => onDate(d)} className={cx("cp-date", on ? "cp-date-on" : d === today ? "cp-date-today" : rest && o.kind !== "weekend" && "cp-date-off")}>
                      <span className="text-[12.5px] font-semibold opacity-75">{WEEKDAYS_SHORT[weekdayOf(d)]}</span>
                      <span className="text-[18px] leading-6 font-bold tnum">{Number(d.slice(8))}</span>
                      <span className="cp-dots" aria-hidden>
                        {rest && o.kind !== "weekend" ? <em>Off</em> : Array.from({ length: Math.min(5, n) }, (_, i) => <i key={i} />)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="cd-day space-y-5">
            <div className="flex items-baseline justify-between gap-3 px-5">
              <h2 className="text-[21px] font-bold tracking-[-0.025em]">{dayTitle}</h2>
              {list.length > 0 && (
                <span className="shrink-0 text-[14.5px] text-muted">
                  {list.length} {list.length === 1 ? "class" : "classes"}
                </span>
              )}
            </div>
            {!list.length ? (
              off ? <DayOffCard off={off} /> : empty
            ) : (
              <ol className="px-5">
                {list.map((r, i) => {
                  const gap = i ? r.a - Math.max(...list.slice(0, i).map((x) => x.b)) : 0;
                  const on = i === now;
                  const past = isToday ? r.b <= t : date < today;
                  return (
                    <li key={r.id}>
                      {gap >= 20 && (
                        <p className="flex items-center gap-3 text-[14px] font-semibold text-muted" style={{ height: Math.min(76, 34 + gap / 4) }}>
                          <span className="w-[52px]" />
                          <span className="h-full border-l-[3px] border-dotted border-card-edge" aria-hidden />
                          {isToday && t >= r.a - gap && t < r.a ? `Free for ${span(r.a - t)} more` : `Free ${span(gap)}`}
                        </p>
                      )}
                      <div className="flex gap-3 py-1">
                        <span className="w-[52px] shrink-0 pt-3 text-right leading-tight tnum">
                          <b className="block text-[15.5px]">{clock(r.a)}</b>
                          <span className="text-[13px] text-muted">{clock(r.b)}</span>
                        </span>
                        <div className="min-w-0 flex-1 rounded-[22px] py-3 pr-4 pl-[18px] shadow-[inset_7px_0_0_var(--d)]" style={{ ["--d" as string]: r.door, background: on ? "var(--accent-soft)" : "var(--card)", minHeight: Math.min(132, 62 + (r.b - r.a) / 3), borderRadius: "10px 22px 22px 10px" }}>
                          <div className="flex items-start justify-between gap-2">
                            <p className="min-w-0 text-[16.5px] leading-tight font-bold [overflow-wrap:anywhere]">
                              {r.name}
                              {r.kind === "practical" && <span className="ml-2 rounded-md bg-surface-2 px-1.5 py-0.5 align-middle text-[12px] font-bold text-accent">Lab</span>}
                            </p>
                            {r.status ? <span className={cx("stamp shrink-0", r.status === "present" ? "text-safe" : "text-danger")}>{r.status === "present" ? "Present" : "Absent"}</span> : on ? <span className="stamp shrink-0 text-accent">Now</span> : null}
                          </div>
                          <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] text-muted">
                            {r.room && (
                              <span className="inline-flex items-center gap-1.5 font-semibold text-text">
                                <DoorOpen size={15} /> {r.room}
                              </span>
                            )}
                            {r.teacher && (
                              <span className="inline-flex min-w-0 items-center gap-1.5">
                                <UserRound size={14} className="shrink-0" /> <span className="truncate">{r.teacher}</span>
                              </span>
                            )}
                            <span className="sr-only">
                              {fmtTime(r.from)} to {fmtTime(r.to)}
                            </span>
                          </p>
                          {on && (
                            <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-black/10" aria-hidden>
                              <div className="h-full origin-left rounded-full bg-[#ff7a33]" style={{ transform: `scaleX(${(t - r.a) / (r.b - r.a)})` }} />
                            </div>
                          )}
                          {past && unmarked(r)}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
            <ComingUp today={today} after={days.find((d) => d.off?.back)?.off?.back} onDate={onDate} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
