"use client";

import { useMemo } from "react";
import { Check, X } from "lucide-react";
import { useMinute } from "@/components/campus/Scene";
import { Pic3D } from "@/components/campus/View";
import { cx } from "@/components/ui";
import { clock, type ClassRow } from "@/lib/campus/day";
import type { DayOff } from "@/lib/campus/dayoff";
import { toMinutes, weekdayOf, WEEKDAYS_SHORT } from "@/lib/dates";

/** Pixels to the hour. */
const HOUR = 80;

/** The whole week at once, the way a timetable hangs on a wall: days across, hours down, a line at this minute. */
export function WeekGrid({ days, rowsOn, date, today, onDate }: { days: { date: string; n: number; off: DayOff | null }[]; rowsOn: (date: string) => ClassRow[]; date: string; today: string; onDate: (d: string) => void }) {
  const t = useMinute();
  const week = useMemo(
    () =>
      days
        .map((d) => ({ ...d, list: rowsOn(d.date).map((r) => ({ ...r, a: toMinutes(r.from), b: Math.max(toMinutes(r.from) + 30, toMinutes(r.to || r.from)) })) }))
        // A weekend has a column only when it has classes.
        .filter((d) => weekdayOf(d.date) % 6 !== 0 || d.list.length > 0),
    [days, rowsOn],
  );
  const all = week.flatMap((d) => d.list);
  const from = Math.floor(Math.min(9 * 60, ...all.map((r) => r.a)) / 60);
  const to = Math.ceil(Math.max(16 * 60, ...all.map((r) => r.b)) / 60);
  const y = (m: number) => ((m - from * 60) / 60) * HOUR;
  const now = week.some((d) => d.date === today) && t >= from * 60 && t <= to * 60;
  return (
    <div className="cd-week" style={{ gridTemplateColumns: `58px repeat(${week.length}, minmax(0, 1fr))` }}>
      <span />
      {week.map((d) => (
        <button key={d.date} type="button" aria-pressed={d.date === date} onClick={() => onDate(d.date)} className={cx("cd-weekday", d.date === today && "cd-weekday-now", d.date === date && "cd-weekday-on")}>
          <small>{WEEKDAYS_SHORT[weekdayOf(d.date)]}</small>
          <b>{Number(d.date.slice(8))}</b>
        </button>
      ))}
      <div className="relative" style={{ height: (to - from) * HOUR }} aria-hidden>
        {Array.from({ length: to - from }, (_, i) => (
          <span key={i} className="cd-hour" style={{ top: i * HOUR }}>
            {clock((from + i) * 60)}
          </span>
        ))}
        {now && <span className="cd-nowtag" style={{ top: y(t) }}>{clock(t)}</span>}
      </div>
      {week.map((d) => (
        <div key={d.date} className={cx("cd-col", d.date === date && "cd-col-on")} style={{ height: (to - from) * HOUR, backgroundSize: `100% ${HOUR}px` }}>
          {d.list.map((r) => {
            const on = d.date === today && t >= r.a && t < r.b;
            return (
              <button key={r.id} type="button" onClick={() => onDate(d.date)} className={cx("cd-class", on && "cd-class-now")} style={{ top: y(r.a) + 2, height: ((r.b - r.a) / 60) * HOUR - 4, ["--d" as string]: r.color }} aria-label={`${r.name}, ${clock(r.a, true)}${r.room ? `, ${r.room}` : ""}${r.status ? `, ${r.status}` : ""}`}>
                <b>{r.name}</b>
                {r.b - r.a >= 45 && <small>{[r.room, clock(r.a)].filter(Boolean).join(", ")}</small>}
                {r.status && <i className={r.status === "present" ? "text-safe" : "text-danger"}>{r.status === "present" ? <Check size={15} strokeWidth={3} /> : <X size={15} strokeWidth={3} />}</i>}
              </button>
            );
          })}
          {!d.list.length && (
            <span className="cd-dayoff">
              {d.off && <Pic3D pic={d.off.pic} size={56} />}
              {d.off?.title ?? "No classes"}
            </span>
          )}
          {now && d.date === today && <span className="cd-nowline" style={{ top: y(t) }} aria-hidden />}
        </div>
      ))}
    </div>
  );
}
