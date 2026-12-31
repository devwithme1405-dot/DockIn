import { addDays, weekdayOf } from "@/lib/dates";
import type { CamuPeriod, CamuState } from "@/lib/native";

// ---------------------------------------------------------------------------
// The day

export function holidayOn(state: CamuState | undefined, date: string) {
  return (state?.holidays ?? []).find((h) => h.start <= date && date < (h.end > h.start ? h.end : addDays(h.start, 1)));
}

/** Last day of a holiday, from Camu's exclusive end. */
export function holidayLastDay(h: { start: string; end: string }): string {
  return h.end > h.start ? addDays(h.end, -1) : h.start;
}

export interface DayClass extends CamuPeriod {
  /** Camu has not posted this day yet; it is the same weekday from the last week it did. */
  usual: boolean;
}

/**
 * The classes on a date, in order — only what MyCamu has actually published.
 * A day Camu hasn't posted yet stays empty (never guessed from last week), so
 * the timetable, Today and the reminders only ever show real classes.
 */
export function classesOn(state: CamuState | undefined, date: string): DayClass[] {
  const exact = (state?.periods ?? []).filter((p) => p.date === date);
  if (!exact.length || holidayOn(state, date)) return [];
  return dedupeSort(exact).map((p) => ({ ...p, usual: false }));
}

/**
 * Classes on a date for the trip calculator, projected all the way to the last
 * teaching day.
 *
 * `classesOn` shows only what Camu has published, which is right for the live
 * timetable but wrong here: Camu often doesn't post even next
 * week, yet the week itself barely changes. So for any working day Camu hasn't
 * published — up to `semEnd` — this stands in the same weekday from the most
 * recent published week and marks it `usual` (a guess). Past `semEnd`, exams have
 * begun and nothing is guessed. `semStart` keeps last semester's week out of this one.
 */
export function projectedClassesOn(state: CamuState | undefined, date: string, semEnd: string, semStart = ""): DayClass[] {
  const periods = state?.periods ?? [];
  const exact = periods.filter((p) => p.date === date);
  if (exact.length) return dedupeSort(exact).map((p) => ({ ...p, usual: false }));
  if (holidayOn(state, date) || (semEnd && date > semEnd)) return [];
  const last = periods.reduce((m, p) => (p.date > m ? p.date : m), "");
  // A blank day inside the published range is a genuine day off, not a gap to fill.
  if (!last || date <= last) return [];
  const wd = weekdayOf(date);
  const sameDay = periods
    .filter((p) => p.date >= semStart && weekdayOf(p.date) === wd)
    .reduce((m, p) => (p.date > m ? p.date : m), "");
  if (!sameDay) return [];
  return dedupeSort(periods.filter((p) => p.date === sameDay)).map((p) => ({ ...p, date, usual: true }));
}

/** The latest date Camu has actually published a timetable for (empty string if none). */
export function lastPublishedDate(state: CamuState | undefined): string {
  return (state?.periods ?? []).reduce((m, p) => (p.date > m ? p.date : m), "");
}

function dedupeSort(list: CamuPeriod[]): CamuPeriod[] {
  const seen = new Set<string>();
  const out: CamuPeriod[] = [];
  for (const p of [...list].sort((a, b) => a.from.localeCompare(b.from))) {
    const key = `${p.from}|${p.subId || p.code}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(p);
  }
  return out;
}

/** The next class after now, looking up to a week ahead. */
export function nextClass(state: CamuState | undefined, today: string, hm: string): DayClass | null {
  for (let i = 0; i <= 7; i++) {
    const d = addDays(today, i);
    const list = classesOn(state, d).filter((p) => i > 0 || p.from > hm);
    if (list.length) return list[0];
  }
  return null;
}
