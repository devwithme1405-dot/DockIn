"use client";

import { addDays, fmtTime, fromDateStr, toDateStr } from "@/lib/dates";
import { DAYOUT_END, type LeaveType, PASS_START, type PassDraft, type PassKind, type PassReading } from "@/lib/outpass";

export const DEFAULT_REASON = "Outing";
/** A day out starting `mins` from now (clamped to pass hours), back by 7 PM. */
function soonPass(mins: number): PassReading {
  const now = new Date();
  const today = toDateStr(now);
  const m = Math.min(Math.max(now.getHours() * 60 + now.getMinutes() + mins, 6 * 60), 18 * 60 + 50);
  const fromTime = `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  const draft: PassDraft = { kind: "dayout", leaveType: "Leave", fromDate: today, fromTime, toDate: today, toTime: DAYOUT_END, reason: "Outing" };
  return { draft, asks: [], needStart: false, reasonGiven: true, heard: ["Day Out", "Today", `${fmtTime(fromTime)} \u2192 ${fmtTime(DAYOUT_END)}`, "Outing"] };
}

/** A leave starting today, spanning `days` days. */
function leaveFromToday(days: number): PassReading {
  const today = toDateStr(new Date());
  const toDate = addDays(today, days - 1);
  const label = (d: string) => fromDateStr(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  const draft: PassDraft = { kind: "leave", leaveType: "Leave", fromDate: today, fromTime: PASS_START, toDate, toTime: DAYOUT_END, reason: "" };
  return { draft, asks: [], needStart: false, reasonGiven: true, heard: ["Leave", `Today \u2192 ${label(toDate)}`, "Outing"] };
}

/** One-tap quick passes shown under the box; times are worked out when tapped. */
export const PRESETS: { label: string; build: () => PassReading }[] = [
  { label: "Next min, Outing", build: () => soonPass(1) },
  { label: "3-day leave from today", build: () => leaveFromToday(3) },
  { label: "In 5 min, Outing", build: () => soonPass(5) },
];
export const LEAVE_TYPES: LeaveType[] = ["Leave", "On Duty", "Medical"];

export function blank(kind: PassKind = "dayout"): PassDraft {
  const now = new Date();
  const mins = Math.min(Math.ceil((now.getHours() * 60 + now.getMinutes() + 30) / 30) * 30, 18 * 60);
  const from = `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
  const today = toDateStr(now);
  if (kind === "leave") return { kind, leaveType: "Leave", fromDate: today, fromTime: from, toDate: addDays(today, 1), toTime: DAYOUT_END, reason: "" };
  return { kind, leaveType: "Leave", fromDate: today, fromTime: from, toDate: today, toTime: DAYOUT_END, reason: "" };
}

/** Fill in what a draft is missing, without inventing a reason. */
export function settle(d: PassDraft): PassDraft {
  const p = { ...d };
  if (p.kind === "dayout") {
    p.toDate = p.fromDate;
    if (!p.toTime || p.toTime > DAYOUT_END) p.toTime = DAYOUT_END;
  } else if (p.toDate < p.fromDate) p.toDate = p.fromDate;
  if (p.reason === ".") p.reason = "";
  return p;
}
