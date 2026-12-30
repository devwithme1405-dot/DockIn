"use client";

import { useMemo, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, DoorOpen, UserRound } from "lucide-react";
import { cx } from "@/components/ui";
import { fmtTime, toMinutes, weekdayOf, WEEKDAYS_SHORT } from "@/lib/dates";
import { clock, span } from "@/lib/campus/day";
import type { Profile } from "@/lib/types";
import type { DayOff } from "@/lib/campus/dayoff";
import { ComingUp } from "./ComingUp";
import { DayOffCard } from "./DayOff";
import { H_HALL, hallArt, lookFrom, personArt } from "./art";
import { Seg } from "./bits";
import { Art, SceneBar, skyVars, useMinute } from "./Scene";
import { CampusView } from "./View";

export interface ClassRow {
  id: string;
  name: string;
  from: string;
  to: string;
  room: string;
  teacher: string;
  color: string;
  kind: string;
  status: "present" | "absent" | null;
}

const DOORS = ["#e2603c", "#2f7fc1", "#2c8a63", "#d9415d", "#d08a12"];

/**
 * The day as a corridor: one door a class, the open one is on now, and you are
 * standing at the one that matters. Under it, the same day as a list with its
 * free gaps, so a long break looks like one.
 */
export function CampusClasses({
  profile,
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
}: {
  profile: Profile;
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
}) {
  const t = useMinute();
  const isToday = date === today;
  const off = days.find((d) => d.date === date)?.off ?? null;
  const list = useMemo(() => rows.map((r, i) => ({ ...r, a: toMinutes(r.from), b: Math.max(toMinutes(r.from) + 5, toMinutes(r.to || r.from)), door: DOORS[i % DOORS.length] })), [rows]);
  const now = isToday ? list.findIndex((r) => t >= r.a && t < r.b) : -1;
  const next = isToday ? list.findIndex((r) => r.a > t) : date > today ? 0 : -1;
  const focus = now >= 0 ? now : next >= 0 ? next : Math.max(0, list.length - 1);
  // Four doors fit; keep the one that matters among them.
  const first = Math.max(0, Math.min(focus - 1, list.length - 4));
  const doors = list.slice(first, first + 4);
  const look = useMemo(() => personArt(lookFrom(profile.look), "stand"), [profile.look]);
  const light = Math.floor(t / 10) * 10;
  const key = doors.map((d) => `${d.id}${d.door}`).join() + now + (isToday ? doors.filter((d) => d.b <= t).length : date < today ? "past" : "");
  const art = useMemo(
    () =>
      hallArt(
        light,
        doors.map((d, i) => ({ color: d.door, open: first + i === now, past: isToday ? d.b <= t : date < today })),
        look,
        doors.length ? focus - first : -1,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` holds everything the doors depend on
    [key, light, look, focus, first],
  );
  const say = !list.length
    ? off
      ? { h: off.title, p: off.kind === "break" ? (off.left === 1 ? "Classes start tomorrow" : `${off.left} days until ${off.line.split(" starts")[0].replace("Semester break. ", "")}`) : off.line }
      : { h: isToday ? "No classes today" : "No classes", p: dayTitle }
    : now >= 0
      ? { h: `${span(list[now].b - t)} left`, p: list[now].name }
      : next >= 0 && isToday
        ? { h: `Next in ${span(list[next].a - t)}`, p: list[next].name }
        : isToday
          ? { h: "Done for today", p: `${list.length} ${list.length === 1 ? "class" : "classes"}, finished at ${clock(list[list.length - 1].b, true)}` }
          : { h: `${list.length} ${list.length === 1 ? "class" : "classes"}`, p: `${clock(list[0].a, true)} to ${clock(list[list.length - 1].b, true)}` };

  return (
    <div>
      <SceneBar path="/timetable" title="Classes" />
      {!list.length ? (
        // Nothing to walk to: the campus itself, quiet, in the light of the hour.
        <header className="cp-scene cp-quiet" style={skyVars(t)}>
          <CampusView view="gate" t={t} low />
          <div className="relative z-[2] px-5 pt-[calc(var(--sat)+0.7rem)]">
            <p className="text-[15px] font-semibold">Classes</p>
            <h1 className="cp-say mt-0.5 line-clamp-2">{say.h}</h1>
            <p className="mt-1 line-clamp-1 text-[16px] font-medium">{say.p}</p>
          </div>
        </header>
      ) : (
      <header className="cp-scene" style={{ background: "var(--sc-hall)", color: "var(--hall-ink)" }}>
        <div className="cp-hallhead px-5 pt-[calc(var(--sat)+0.7rem)] pb-3">
          <p className="text-[15px] font-semibold">Classes</p>
          <h1 className="cp-say line-clamp-1">{say.h}</h1>
          <p className="mt-1 line-clamp-1 text-[16px] font-medium">{say.p}</p>
        </div>
        <div className="relative">
          <Art html={art} h={H_HALL} fit className="block" />
          {doors.map((d, i) => (
            <span
              key={d.id}
              className="absolute -translate-x-1/2 truncate rounded-md bg-white px-0.5 text-center text-[clamp(9.5px,3vw,12px)] leading-[18px] tracking-[-0.02em] font-bold text-[#15171c]"
              style={{ left: `${((55 + i * 90) / 390) * 100}%`, top: `${(66 / H_HALL) * 100}%`, width: "17%" }}
            >
              {d.room || clock(d.a)}
            </span>
          ))}
        </div>
      </header>
      )}

      <div className="cp-sheet space-y-5 pb-4">
        <Seg label="Timetable view" value={view} onChange={onView} options={[["week", "Week"], ["calendar", "Calendar and trips"]] as const} className="mx-5" />
        {view === "calendar" ? (
          calendar
        ) : (
          <>
            {top}
            <div>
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
          </>
        )}
      </div>
    </div>
  );
}
