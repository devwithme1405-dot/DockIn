import { addDays, daysBetweenDates as days, fmtDay, WEEKDAYS_SHORT as W, weekdayOf } from "../dates";
import { nextHolidayAfter } from "../academic";

/** The small 3D pictures in public/cp-i-*.webp. */
export type Pic = "pass" | "todo" | "camera" | "mug" | "party" | "sun" | "flag" | "diya" | "kite" | "holi" | "star" | "ring" | "book" | "thali" | "door" | "map" | "chat" | "bell";

export interface DayOff {
  kind: "break" | "holiday" | "weekend";
  title: string;
  line: string;
  pic: Pic;
  /** Days until classes are back, on a break. */
  left?: number;
  /** The first day of classes after the break. */
  back?: string;
}

const PICS: [RegExp, Pic][] = [
  [/new year/i, "party"],
  [/republic|independence|gandhi|ambedkar/i, "flag"],
  [/diwali|deepavali|dhanteras|bhai dooj|govardhan|dussehra|vijayadashami/i, "diya"],
  [/holi\b/i, "holi"],
  [/sankranti|lohri|pongal|basant|bihu|raksha/i, "kite"],
  [/christmas|guru|gurpurab|eid|id-|bakrid|buddha|mahavir|janmashtami|shivratri|ram navami|good friday/i, "star"],
];
export function holidayPic(name: string): Pic {
  return PICS.find(([r]) => r.test(name))?.[1] ?? "sun";
}

/**
 * Why a day has no classes, in the student's words: the semester break first
 * (a Sunday inside it is still the break), then a named holiday, then the weekend.
 * Null when it is an ordinary day.
 */
export function dayOff(i: {
  date: string;
  closure: { name: string; kind: string } | null;
  /** The last day of teaching that has passed and the first day of the next semester. */
  brk: { name: string; next: string; from: string; back: string } | null;
}): DayOff | null {
  const { date, closure, brk } = i;
  const named = closure && closure.kind !== "weekend" ? closure.name : null;
  if (brk && date >= brk.from && date < brk.back) {
    const left = days(date, brk.back);
    return {
      kind: "break",
      title: named ?? "Semester break",
      line: `${named ? "Semester break. " : ""}${brk.next} starts ${fmtDay(brk.back)}`,
      pic: named ? holidayPic(named) : "mug",
      left,
      back: brk.back,
    };
  }
  if (named) return { kind: "holiday", title: named, line: longWeekend(date) ?? "College is closed", pic: holidayPic(named) };
  if (closure) return { kind: "weekend", title: closure.name, line: "No classes at the weekend", pic: "sun" };
  return null;
}

/** "3 days off, Fri to Sun", when a holiday touches a weekend or another holiday. */
export function longWeekend(date: string): string | null {
  const off = (d: string) => nextHolidayAfter(addDays(d, -1))?.date === d;
  if (!off(date)) return null;
  let [a, b] = [date, date];
  while (off(addDays(a, -1))) a = addDays(a, -1);
  while (off(addDays(b, 1))) b = addDays(b, 1);
  const n = days(a, b) + 1;
  return n >= 3 ? `${n} days off, ${W[weekdayOf(a)]} to ${W[weekdayOf(b)]}` : null;
}
