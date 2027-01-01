"use client";

import { type ChatMessage, isPhoto, isVoice } from "@/lib/chat/types";
import { fmtDay, fmtTime, toDateStr } from "@/lib/dates";

export const KIND_LABEL: Record<string, string> = {
  assignment: "Assignment",
  exam: "Exam",
  quiz: "Quiz",
  project: "Project",
  todo: "To-do",
  task: "Task",
};

export function clock(ms: number): string {
  const d = new Date(ms);
  return fmtTime(`${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`);
}

export function dayLabel(ms: number): string {
  const d = toDateStr(new Date(ms));
  if (d === toDateStr()) return "Today";
  const y = new Date();
  y.setDate(y.getDate() - 1);
  if (d === toDateStr(y)) return "Yesterday";
  return fmtDay(d);
}

/** When a chat was last written in, as its list says it: a time today, then a day, then a date. */
export function listTime(ms: number, now = Date.now()): string {
  const [d, today] = [new Date(ms), new Date(now)];
  const days = Math.round((new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86400_000);
  if (days <= 0) return clock(ms);
  if (days === 1) return "Yesterday";
  if (days < 7) return d.toLocaleDateString("en-IN", { weekday: "short" });
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", ...(d.getFullYear() === today.getFullYear() ? {} : { year: "2-digit" }) });
}

/** One line describing a message, for reply quotes and previews. */
export function gist(m: ChatMessage): string {
  if (m.deleted) return "Message deleted";
  if (m.kind === "task") return `📌 ${m.data?.title ?? "Task"}`;
  if (m.kind === "poll") return `📊 ${m.data?.question ?? "Poll"}`;
  if (isPhoto(m)) return m.body || "Photo";
  if (isVoice(m)) return "Voice message";
  if (m.data?.snap) return "Snap";
  if (m.kind === "file") return `📄 ${m.data?.name ?? "Document"}`;
  return m.body;
}
