"use client";

/**
 * The AI way to read a pass request, used by the Outpass "Fill" before the
 * rule-based reader. It asks DockIn's server (which uses whatever AI is
 * configured — a free Gemini key works) to turn the student's words into a pass,
 * then clamps the result to MyCamu's rules. Returns null on anything unexpected —
 * the AI being off (503), down (502), slow, or giving a bad shape — so the caller
 * quietly falls back to the built-in reader and the form still fills.
 */

import { getSupabase } from "@/lib/supabase";
import { addDays, fmtTime, fromDateStr, toDateStr } from "@/lib/dates";
import { DAYOUT_END, PASS_START, type LeaveType, type PassKind, type PassReading } from "@/lib/outpass";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const s = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** Round up to the next 10 minutes, kept inside pass hours — the default start for "now". */
function soonish(now: Date): string {
  const mins = Math.min(Math.max(Math.ceil((now.getHours() * 60 + now.getMinutes() + 1) / 10) * 10, 6 * 60), 18 * 60 + 50);
  return `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
}

function dayLabel(d: string): string {
  return fromDateStr(d).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
}

export async function parsePassAi(text: string): Promise<PassReading | null> {
  const sb = getSupabase();
  const jwt = sb ? (await sb.auth.getSession()).data.session?.access_token : null;
  if (!jwt) return null;
  const now = new Date();
  const today = toDateStr(now);

  let raw: Record<string, unknown>;
  try {
    const res = await fetch("/api/parse-pass", {
      method: "POST",
      headers: { authorization: `Bearer ${jwt}`, "content-type": "application/json" },
      body: JSON.stringify({ text, today, now: now.toTimeString().slice(0, 5) }),
      signal: AbortSignal.timeout(22_000),
    });
    if (!res.ok) return null; // 503 off, 502 down, 429 limit — fall back to the reader
    const j = (await res.json()) as { draft?: Record<string, unknown> };
    if (!j.draft || typeof j.draft !== "object") return null;
    raw = j.draft;
  } catch {
    return null;
  }

  // ---- clamp everything to MyCamu's rules, never trust the model blindly
  const kind: PassKind = raw.kind === "leave" ? "leave" : "dayout";
  const leaveType: LeaveType = raw.leaveType === "Medical" ? "Medical" : raw.leaveType === "On Duty" ? "On Duty" : "Leave";

  const fd = s(raw.fromDate);
  const fromDate = DATE.test(fd) && fd >= today ? fd : today;
  const td = s(raw.toDate);
  let toDate = kind === "dayout" ? fromDate : DATE.test(td) ? td : fromDate;
  if (toDate < fromDate) toDate = fromDate;
  const sameDay = fromDate === toDate;

  const ft = s(raw.fromTime);
  let fromTime = TIME.test(ft) ? ft : "";
  if (fromTime && fromTime < PASS_START) fromTime = PASS_START;
  if (fromTime && fromTime >= DAYOUT_END) fromTime = "18:00";
  if (!fromTime) fromTime = fromDate === today && kind === "dayout" ? soonish(now) : kind === "dayout" ? "10:00" : "08:00";

  const tt = s(raw.toTime);
  let toTime = TIME.test(tt) ? tt : "";
  if (toTime && toTime > DAYOUT_END) toTime = DAYOUT_END;
  if (!toTime) toTime = DAYOUT_END;
  if (sameDay && fromTime >= toTime) {
    toTime = DAYOUT_END;
    if (fromTime >= toTime) fromTime = PASS_START;
  }

  const reason = s(raw.reason).slice(0, 80) || "Outing";

  const heard: string[] = [
    kind === "dayout" ? "Day Out" : leaveType === "Leave" ? "Leave" : `${leaveType} leave`,
    sameDay
      ? fromDate === today
        ? "Today"
        : fromDate === addDays(today, 1)
          ? "Tomorrow"
          : dayLabel(fromDate)
      : `${dayLabel(fromDate)} → ${dayLabel(toDate)}`,
    `${fmtTime(fromTime)} → ${fmtTime(toTime)}`,
    reason,
  ];

  return {
    draft: { kind, leaveType: kind === "dayout" ? "Leave" : leaveType, fromDate, fromTime, toDate, toTime, reason },
    asks: [],
    needStart: false,
    reasonGiven: true,
    heard,
  };
}
