import { daysBetweenDates } from "../dates";

/**
 * What time of year the app dresses up for. Dates only, so it switches itself
 * on and off with no update, and a phone can opt out (Appearance).
 */
export type Season = "newyear" | null;

export function seasonOf(date: string): Season {
  const md = date.slice(5);
  return md >= "12-24" || md <= "01-05" ? "newyear" : null;
}

/** The line for the New Year chip, or null outside the season. */
export function newYearLine(date: string, minute = 0): { text: string; day: boolean } | null {
  if (seasonOf(date) !== "newyear") return null;
  const year = Number(date.slice(0, 4));
  if (date.slice(5, 7) === "01") return date.endsWith("01-01") ? { text: `Happy New Year ${year}`, day: true } : { text: `Welcome to ${year}`, day: false };
  const left = daysBetweenDates(date, `${year + 1}-01-01`);
  if (left > 1) return { text: `${year + 1} in ${left} days`, day: false };
  const min = 1440 - minute;
  return { text: min <= 60 ? `${year + 1} in ${min} min` : min <= 360 ? `${year + 1} in ${Math.ceil(min / 60)} hours` : `${year + 1} begins tonight`, day: true };
}

/** Which of the campus pictures fits the light outside. */
export type Mood = "day" | "dusk" | "night";
export function moodAt(minute: number): Mood {
  if (minute < 355 || minute >= 1175) return "night";
  return minute < 455 || minute >= 1042 ? "dusk" : "day";
}
