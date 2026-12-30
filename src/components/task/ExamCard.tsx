"use client";

import { useState } from "react";
import { CalendarClock, MapPin, RefreshCw } from "lucide-react";
import { ConnectLms, timeAgo } from "@/components/College";
import { KIND_ICON } from "@/components/TaskParts";
import { cx, SubjectTile } from "@/components/ui";
import { syncCollege, useCollege } from "@/lib/college";
import { fmtDay, fmtTime } from "@/lib/dates";
import { countdownText, daysBetween, subtaskProgress } from "@/lib/tasks";
import type { Task } from "@/lib/types";

export function Stat({ label, value, ink }: { label: string; value: number; ink?: string }) {
  return (
    <div className="min-w-0 px-3 py-3.5 text-center">
      <p className={cx("text-[22px] font-semibold leading-none tabular-nums", ink)}>{value}</p>
      <p className="mt-1.5 truncate text-[12px] text-muted">{label}</p>
    </div>
  );
}

export function ExamCard({
  task,
  today,
  subject,
  onOpen,
}: {
  task: Task;
  today: string;
  subject?: { name: string; code: string; color: string };
  onOpen: () => void;
}) {
  const days = task.dueDate ? daysBetween(today, task.dueDate) : null;
  const prog = subtaskProgress(task);
  const Icon = KIND_ICON[task.kind];
  const urgent = days !== null && days >= 0 && days <= 3;
  const past = days !== null && days < 0;
  return (
    <button
      onClick={onOpen}
      className="flex w-full items-stretch gap-4 lift rounded-3xl bg-surface p-4 text-left transition active:scale-[0.99]"
    >
      <div
        className={cx(
          "grid w-[4.5rem] shrink-0 place-items-center rounded-2xl py-3 text-center",
          past ? "bg-surface-2 text-muted" : urgent ? "bg-danger-soft text-danger" : "bg-rose-soft text-rose",
        )}
      >
        {days === null ? (
          <Icon size={26} />
        ) : past ? (
          <div>
            <p className="text-[20px] font-semibold leading-none tabular-nums">{-days}</p>
            <p className="mt-1 text-[11px]">days ago</p>
          </div>
        ) : days <= 1 ? (
          <p className="text-[15px] font-semibold">{countdownText(days)}</p>
        ) : (
          <div>
            <p className="text-[28px] font-semibold leading-none tabular-nums">{days}</p>
            <p className="mt-1 text-[11px]">days</p>
          </div>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          {subject && <SubjectTile name={subject.name} code={subject.code} color={subject.color} size={26} />}
          <p className="line-clamp-2 min-w-0 text-[16px] font-semibold leading-snug [overflow-wrap:anywhere]">{task.title}</p>
        </div>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] text-muted">
          {task.dueDate && (
            <span className="inline-flex items-center gap-1">
              <CalendarClock size={14} />
              {fmtDay(task.dueDate)}
              {task.dueTime && ` · ${fmtTime(task.dueTime)}`}
            </span>
          )}
          {task.room && (
            <span className="inline-flex items-center gap-1">
              <MapPin size={14} />
              {task.room}
            </span>
          )}
        </p>
        {prog.total > 0 && (
          <div className="mt-2.5">
            <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
              <div className="h-full rounded-full bg-safe" style={{ width: `${(prog.done / prog.total) * 100}%` }} />
            </div>
            <p className="mt-1 text-xs text-muted tabular-nums">
              {prog.done} of {prog.total} topics revised
            </p>
          </div>
        )}
      </div>
    </button>
  );
}

/**
 * Where LMS deadlines come from. Not connected yet: the card to connect it.
 * Connected: one quiet line with how fresh the list is.
 */
export function LmsLine() {
  const { state, native } = useCollege();
  const [spin, setSpin] = useState(false);
  if (!native) return <div className="h-4" />;
  const lms = state.lms;
  if (!lms?.connected)
    return (
      <div className="mx-5 mt-2 mb-4">
        <ConnectLms />
      </div>
    );
  return (
    <div className="mx-5 mt-1 mb-2 flex items-center gap-2 text-[12.5px] text-muted">
      <span className={cx("size-1.5 shrink-0 rounded-full", lms.error ? "bg-warn" : "bg-safe")} aria-hidden />
      <span className="min-w-0 flex-1 truncate">
        LMS deadlines added by themselves · {lms.error ? lms.error : `checked ${timeAgo(lms.syncedAt)}`}
      </span>
      <button
        onClick={async () => {
          setSpin(true);
          await syncCollege();
          setSpin(false);
        }}
        aria-label="Check the LMS now"
        className="grid size-8 shrink-0 place-items-center rounded-full"
      >
        <RefreshCw size={15} className={cx(spin && "animate-spin")} />
      </button>
    </div>
  );
}
