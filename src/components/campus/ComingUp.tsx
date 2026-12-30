"use client";

import { useMemo } from "react";
import { ChevronRight } from "lucide-react";
import { ACADEMIC_HOLIDAYS } from "@/lib/academic";
import { holidayPic, longWeekend } from "@/lib/campus/dayoff";
import { daysBetweenDates, fmtDay, weekdayOf } from "@/lib/dates";
import { useEvents } from "@/lib/hooks";
import { H2 } from "./bits";
import { Pic3D } from "./View";

/** The next three holidays, the long weekends said out loud. */
export function ComingUp({ today, after, onDate }: { today: string; /** Nothing before this day counts: it is a break already. */ after?: string; onDate: (d: string) => void }) {
  const events = useEvents();
  const next = useMemo(() => {
    const mine = (events ?? []).filter((e) => !e.deletedAt && e.kind === "holiday" && e.date > today).map((e) => ({ date: e.date, name: e.title || "Holiday" }));
    const all = [...ACADEMIC_HOLIDAYS.filter((h) => h.date > today && weekdayOf(h.date) % 6 !== 0), ...mine].filter((h) => !after || h.date >= after).sort((a, b) => a.date.localeCompare(b.date));
    return all.filter((h, i) => all.findIndex((x) => x.date === h.date) === i).slice(0, 3);
  }, [events, today, after]);
  if (!next.length) return null;
  return (
    <section aria-label="Coming up" className="pt-2">
      <H2>Holidays coming up</H2>
      <ul className="mt-1.5 px-5">
        {next.map((h) => {
          const left = daysBetweenDates(today, h.date);
          return (
            <li key={h.date} className="ruled-row">
              <button type="button" onClick={() => onDate(h.date)} className="flex w-full items-center gap-3.5 py-2.5 text-left">
                <Pic3D pic={holidayPic(h.name)} size={50} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[16px] font-bold">{h.name}</span>
                  <span className="block truncate text-[14px] text-muted">{longWeekend(h.date) ?? fmtDay(h.date)}</span>
                </span>
                <span className="shrink-0 text-[14px] font-semibold text-muted">{left === 1 ? "Tomorrow" : `${left} days`}</span>
                <ChevronRight size={18} className="-ml-1.5 shrink-0 text-muted" aria-hidden />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
