"use client";

import { Bell, Check, ClipboardList, GraduationCap, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { Cap3D } from "@/components/Paper";
import { cx } from "@/components/ui";
import { describe, fmtPct } from "@/lib/attendance";
import { countdownText, daysBetween } from "@/lib/tasks";
import type { AttendanceSummary, Subject, Task } from "@/lib/types";

// ---------- the bell ----------

type BellRow = { key: string; icon: typeof Bell; tone: string; title: string; body: string; href: string };

/**
 * Everything the bell would ring about, worked out from the same data the page
 * already has. Each key folds in the alert's current state — the rounded
 * percentage, the count, the date — so a mark-read sticks while nothing changes
 * and the alert rings again the moment it does.
 */
export function buildBellRows(args: {
  attention: { subject: Subject; summary: AttendanceSummary }[];
  overdue: number;
  exam: Task | undefined;
  today: string;
  unmarked: { count: number; latest: string | null };
  /** Words for a subject that know how many classes are left (the campus look). */
  say?: (id: string, s: AttendanceSummary) => string;
}): BellRow[] {
  const { attention, overdue, exam, today, unmarked, say } = args;
  const rows: BellRow[] = [];
  for (const { subject, summary } of attention.slice(0, 5)) {
    rows.push({
      key: `att:${subject.id}:${summary.state}:${Math.round(summary.pct ?? 0)}`,
      icon: TriangleAlert,
      tone: summary.state === "danger" ? "bg-danger-soft text-danger" : "bg-warn-soft text-warn",
      title: `${subject.name} · ${fmtPct(summary.pct)}`,
      body: say ? say(subject.id, summary) : describe(summary),
      href: "/attendance",
    });
  }
  if (overdue > 0)
    rows.push({ key: `overdue:${overdue}`, icon: ClipboardList, tone: "bg-danger-soft text-danger", title: `${overdue} overdue ${overdue === 1 ? "task" : "tasks"}`, body: "Finish them or move the date", href: "/tasks" });
  if (exam?.dueDate)
    rows.push({ key: `exam:${exam.id}:${exam.dueDate}`, icon: GraduationCap, tone: "bg-accent-soft text-accent", title: exam.title, body: `Exam · ${countdownText(daysBetween(today, exam.dueDate))}`, href: "/tasks" });
  if (unmarked.count > 0)
    rows.push({ key: `unmarked:${unmarked.count}`, icon: ClipboardList, tone: "bg-warn-soft text-warn", title: `${unmarked.count} past ${unmarked.count === 1 ? "class" : "classes"} not marked`, body: "Catch up to keep your numbers right", href: "/attendance" });
  return rows;
}

export function Updates({
  rows,
  read,
  onMarkRead,
  onClose,
  plain,
}: {
  rows: BellRow[];
  read: Set<string>;
  onMarkRead: (keys: string[]) => void;
  onClose: () => void;
  /** No cap drawing (the campus look). */
  plain?: boolean;
}) {
  const unreadRows = rows.filter((r) => !read.has(r.key));

  if (rows.length === 0 || unreadRows.length === 0)
    return (
      <div className="pb-4 text-center">
        {!plain && <Cap3D size={72} className="mx-auto" />}
        <p className="mt-2 text-[16px] font-extrabold">All caught up</p>
        <p className="mt-1 text-[13.5px] text-muted">{rows.length ? "Everything here is marked read." : "Every subject is above target and nothing is overdue."}</p>
      </div>
    );

  return (
    <>
      <div className="mb-3 flex justify-end">
        <button onClick={() => onMarkRead(rows.map((r) => r.key))} className="text-[13px] font-bold text-accent">
          Mark all as read
        </button>
      </div>
      <ul className="space-y-3 pb-2">
        {unreadRows.map((r) => (
          <li key={r.key} className="lift flex items-center gap-3 rounded-2xl px-3.5 py-3">
            <span className={cx("grid size-10 shrink-0 place-items-center rounded-xl", r.tone)}>
              <r.icon size={18} strokeWidth={2.3} />
            </span>
            <Link href={r.href} onClick={onClose} className="min-w-0 flex-1">
              <span className="block truncate text-[14.5px] font-bold">{r.title}</span>
              <span className="block truncate text-[12.5px] text-muted">{r.body}</span>
            </Link>
            <button
              onClick={() => onMarkRead([r.key])}
              aria-label="Mark as read"
              className="btn-paper lip-sm grid size-8 shrink-0 place-items-center rounded-full text-muted"
            >
              <Check size={15} strokeWidth={2.75} />
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
