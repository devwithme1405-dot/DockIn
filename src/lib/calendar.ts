import type { CalEvent } from "./types";
import { fromDateStr } from "./dates";
import { holidayInfo } from "./academic";

export type ClosureKind = "festival" | "weekend" | "custom";

/** A holiday you added yourself that covers this date, if any. */
export function userHolidayOn(events: CalEvent[], date: string): CalEvent | null {
  return (
    events.find((e) => !e.deletedAt && e.kind === "holiday" && e.date <= date && date <= e.endDate) ?? null
  );
}

/**
 * Whether the college is closed on a date, from any source: a university festival,
 * a weekend, or a holiday you marked yourself. Used wherever a class must not count —
 * the calendar shading and the trip calculator both read this, so a chutti you add
 * is respected everywhere.
 */
export function dayClosure(events: CalEvent[], date: string): { name: string; kind: ClosureKind } | null {
  const academic = holidayInfo(date);
  if (academic) return academic;
  const mine = userHolidayOn(events, date);
  return mine ? { name: mine.title || "Holiday", kind: "custom" } : null;
}

/** Fixed-date national holidays in India. your college's own calendar may differ, so these are optional. */
export function nationalHolidays(year: number): { title: string; date: string }[] {
  return [
    { title: "Republic Day", date: `${year}-01-26` },
    { title: "Independence Day", date: `${year}-08-15` },
    { title: "Gandhi Jayanti", date: `${year}-10-02` },
    { title: "Christmas", date: `${year}-12-25` },
  ];
}

/**
 * What the academic calendar says about one day.
 *
 * Attendance already stops counting on a holiday — the sessions are marked as
 * such when the holiday is saved. What was missing is anybody being told: a day
 * with no classes looked exactly like a day someone had forgotten to mark.
 */
export function eventsOn(events: CalEvent[], date: string) {
  const live = events.filter((e) => !e.deletedAt && e.date <= date && date <= e.endDate);
  return {
    holidays: live.filter((e) => e.kind === "holiday"),
    others: live.filter((e) => e.kind !== "holiday"),
  };
}

/** The next holiday starting after `date`, for a one-line "coming up". */
export function nextHoliday(events: CalEvent[], date: string): CalEvent | null {
  return (
    events
      .filter((e) => !e.deletedAt && e.kind === "holiday" && e.date > date)
      .sort((a, b) => a.date.localeCompare(b.date))[0] ?? null
  );
}

/** How many days a holiday covers, counted inclusively. */
export function holidayLength(e: CalEvent): number {
  return Math.max(1, Math.round((fromDateStr(e.endDate).getTime() - fromDateStr(e.date).getTime()) / 86_400_000) + 1);
}
