"use client";

import { useState } from "react";
import { Bell, Check, CircleHelp, FileText, Flame, GraduationCap, Pin, Rocket, Send, Trash2, UserRound } from "lucide-react";
import { cx, useToast } from "@/components/ui";
import { deleteTask, restoreTask, setTaskDone, updateTask } from "@/lib/repo";
import { assignInstance } from "@/lib/solution";
import { reminderSummary } from "@/lib/taskReminders";
import { bucketOf, dueLabel, KIND_BY_ID, subtaskProgress } from "@/lib/tasks";
import type { Subject, Task, TaskKind } from "@/lib/types";

export const KIND_ICON: Record<TaskKind, typeof FileText> = {
  assignment: FileText,
  exam: GraduationCap,
  quiz: CircleHelp,
  project: Rocket,
  personal: UserRound,
};

export function fmtClock(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  const ap = h >= 12 ? "PM" : "AM";
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${ap}`;
}

export function TaskRow({
  task,
  subject,
  today,
  origin,
  onOpen,
  onDone,
}: {
  task: Task;
  subject?: Subject;
  today: string;
  /** Where this came from — "Personal", a group, a friend. */
  origin?: { label: string; icon: typeof UserRound };
  onOpen: () => void;
  onDone?: (id: string) => void;
}) {
  const toast = useToast();
  const kind = KIND_BY_ID[task.kind];
  const Icon = KIND_ICON[task.kind];
  const prog = subtaskProgress(task);
  const overdue = !task.done && bucketOf(task, today) === "overdue";
  // Deleting is two steps on purpose: the first strikes the row out and says
  // what will happen, the second does it. A list where one tap destroys
  // something is a list people stop trusting, and an undo you have four seconds
  // to notice is not a real answer.
  const [removing, setRemoving] = useState(false);

  async function toggle() {
    const next = !task.done;
    await setTaskDone(task.id, next);
    if (next) onDone?.(task.id);
  }

  async function remove() {
    await deleteTask(task.id);
    setRemoving(false);
    toast.show("Deleted", () => restoreTask(task.id));
  }

  if (removing) {
    return (
      <li data-flip={task.id} className="flex items-center gap-3 bg-danger-soft px-3.5 py-3">
        <span className="min-w-0 flex-1">
          <span className="line-clamp-1 text-[15px] font-medium text-muted line-through">
            {task.title}
          </span>
          <span className="text-[12.5px] text-muted">Delete this?</span>
        </span>
        <button
          onClick={() => setRemoving(false)}
          className="h-9 shrink-0 rounded-full px-3 text-[13.5px] font-medium"
        >
          Keep
        </button>
        <button
          onClick={remove}
          className="h-9 shrink-0 rounded-full bg-danger px-3.5 text-[13.5px] font-medium text-white"
        >
          Delete
        </button>
      </li>
    );
  }

  return (
    <li data-flip={task.id} className="flex items-center gap-3 bg-card px-3.5 py-3">
      <button
        onClick={toggle}
        aria-label={task.done ? "Mark as not done" : "Mark as done"}
        aria-pressed={task.done}
        className={cx(
          "grid size-7 shrink-0 place-items-center rounded-full border-2 transition active:scale-90",
          task.done ? "anim-check border-safe bg-safe text-white" : "border-line bg-bg text-transparent",
        )}
      >
        <Check size={15} strokeWidth={3} />
      </button>
      <button onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <span
          className={cx(
            "grid size-10 shrink-0 place-items-center rounded-xl",
            task.done ? "bg-surface-2 text-muted" : cx(kind.tint, kind.ink),
          )}
        >
          <Icon size={18} />
        </span>
        <span className="min-w-0 flex-1">
          <span
            className={cx(
              "line-clamp-2 text-[15px] font-medium leading-snug [overflow-wrap:anywhere]",
              task.done && "text-muted line-through",
            )}
          >
            {task.title}
          </span>
          {!subject && task.source === "lms" && task.notes && (
            <span className="mt-0.5 block truncate text-[12.5px] font-semibold text-mess">{task.notes}</span>
          )}
          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12.5px] text-muted">
            {task.done ? (
              <span className="font-medium text-safe">Completed</span>
            ) : (
              <>
                <span className="font-medium">{kind.label}</span>
                {subject && (
                  <span className="font-medium" style={{ color: subject.color }}>
                    {subject.code || subject.name}
                  </span>
                )}
                <span className={cx(overdue && "font-medium text-danger")}>
                  {dueLabel(task, today)}
                </span>
                {prog.total > 0 && (
                  <span className="tabular-nums">
                    {prog.done}/{prog.total}
                  </span>
                )}
                {reminderSummary(task, today) && (
                  <span className="inline-flex items-center gap-0.5 font-medium text-accent">
                    <Bell size={11} /> {reminderSummary(task, today)}
                  </span>
                )}
              </>
            )}
            {origin && (
              <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-1.5 py-0.5 text-[11px] font-medium">
                <origin.icon size={11} /> {origin.label}
              </span>
            )}
            {!origin && task.source === "lms" && (
              <span className="inline-flex items-center rounded-full bg-accent-soft px-1.5 py-0.5 text-[11px] font-medium text-accent">
                {/* An assignment can be handed in from the task itself (tap it). */}
                {!task.done && assignInstance(task.id) !== null ? "LMS · Hand in" : "LMS"}
              </span>
            )}
            {(task.sharedWith?.length ?? 0) > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#d9772b]/12 px-1.5 py-0.5 text-[11px] font-medium text-[#b85d1c]">
                <Send size={10} /> Shared
              </span>
            )}
          </span>
        </span>
        {task.priority === "high" && !task.done && (
          <Flame size={16} className="shrink-0 text-danger" aria-label="High priority" />
        )}
      </button>
      <button
        onClick={() => void updateTask(task.id, { pinned: !task.pinned })}
        aria-label={task.pinned ? "Unpin" : "Pin to top"}
        aria-pressed={!!task.pinned}
        className={cx("grid size-8 shrink-0 place-items-center rounded-full", task.pinned ? "text-accent" : "text-muted")}
      >
        <Pin size={15} className={task.pinned ? "fill-current" : ""} />
      </button>
      <button
        onClick={() => setRemoving(true)}
        aria-label={`Delete ${task.title}`}
        className="grid size-8 shrink-0 place-items-center rounded-full text-muted"
      >
        <Trash2 size={15} />
      </button>
    </li>
  );
}
