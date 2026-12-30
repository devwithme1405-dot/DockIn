"use client";

import type { ChatMessage } from "@/lib/chat";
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

/** One line describing a message, for reply quotes and previews. */
export function gist(m: ChatMessage): string {
  if (m.deleted) return "Message deleted";
  if (m.kind === "task") return `📌 ${m.data?.title ?? "Task"}`;
  if (m.kind === "poll") return `📊 ${m.data?.question ?? "Poll"}`;
  if (m.kind === "file") return `📄 ${m.data?.name ?? "Document"}`;
  return m.body;
}
