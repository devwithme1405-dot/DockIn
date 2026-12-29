"use client";

import { useMemo } from "react";
import type { ViewSession } from "@/lib/college";
import { addDays, WEEKDAYS_SHORT, weekdayOf } from "@/lib/dates";

/** This week, a bar a day: how many of its classes you were at. Nothing when there were none. */
export function WeekBars({ sessions, today }: { sessions: ViewSession[]; today: string }) {
  const week = useMemo(() => {
    const wd = weekdayOf(today);
    const mon = addDays(today, wd === 0 ? -6 : 1 - wd);
    const out = Array.from({ length: 6 }, (_, i) => {
      const date = addDays(mon, i);
      const held = sessions.filter((s) => s.date === date && s.status !== "cancelled" && s.status !== "holiday");
      return { date, n: held.length, there: held.filter((s) => s.status === "present").length, missed: held.filter((s) => s.status === "absent").length };
    });
    return out[5].n ? out : out.slice(0, 5);
  }, [sessions, today]);
  if (!week.some((d) => d.there + d.missed)) return null;
  return (
    <span className="mt-4 grid gap-2" style={{ gridTemplateColumns: `repeat(${week.length}, minmax(0, 1fr))` }}>
      {week.map((d) => (
        <span key={d.date} className="block text-center" role="img" aria-label={`${WEEKDAYS_SHORT[weekdayOf(d.date)]}: ${d.there + d.missed ? `${d.there} of ${d.n} attended` : `${d.n} classes`}`}>
          <span className="flex h-2 gap-[2px] overflow-hidden rounded-full bg-surface-2">
            {d.there > 0 && <span className="bg-safe" style={{ flex: d.there }} />}
            {d.missed > 0 && <span className="bg-danger" style={{ flex: d.missed }} />}
            {d.n - d.there - d.missed > 0 && <span style={{ flex: d.n - d.there - d.missed }} />}
          </span>
          <span className={d.date === today ? "mt-1.5 block text-[13px] font-bold" : "mt-1.5 block text-[13px] text-muted"}>
            {WEEKDAYS_SHORT[weekdayOf(d.date)]} <span className="tnum">{d.there + d.missed ? `${d.there}/${d.n}` : ""}</span>
          </span>
        </span>
      ))}
    </span>
  );
}
