"use client";

import { addDays, weekdayOf } from "@/lib/dates";

// ---------- one row in a list ----------

/** Common deadlines — LMS likes 11:59 PM; a custom time is one tap away. */
export const TIME_CHIPS = ["09:00", "13:00", "17:00", "20:00", "23:59"];

// ---------- add / edit form ----------

export function dateChips(today: string): { label: string; date: string }[] {
  const toMonday = ((8 - weekdayOf(today)) % 7) || 7;
  return [
    { label: "Today", date: today },
    { label: "Tomorrow", date: addDays(today, 1) },
    { label: "In 3 days", date: addDays(today, 3) },
    { label: "Next Mon", date: addDays(today, toMonday) },
    { label: "In 2 weeks", date: addDays(today, 14) },
  ];
}
