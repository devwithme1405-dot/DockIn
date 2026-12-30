"use client";

import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Bell, CalendarClock, Check, Plus } from "lucide-react";
import { TaskForm } from "@/components/task/TaskForm";
import { KIND_LABEL } from "@/components/chat/words";
import { cx, useToast } from "@/components/ui";
import type { ChatMessage } from "@/lib/chat";
import { fmtDay, fmtTime, toDateStr } from "@/lib/dates";
import { db } from "@/lib/db";
import { addTask } from "@/lib/repo";
import { cleanReminders, describeReminder } from "@/lib/taskReminders";
import type { Task } from "@/lib/types";

export function TaskCard({ t, mine }: { t: NonNullable<ChatMessage["data"]>; mine: boolean }) {
  const toast = useToast();
  // Already in my Tasks: the same shared task (even after its sender changed it),
  // or one with the same title and due day — whether I sent it or added it before.
  const have = useLiveQuery(
    () =>
      db.tasks
        .filter(
          (x) =>
            !x.deletedAt &&
            ((!!t.origin && (x.origin === t.origin || t.origin.endsWith(`:${x.id}`))) ||
              (x.title.trim() === (t.title ?? "").trim() && (x.dueDate ?? null) === (t.dueDate ?? null))),
        )
        .count(),
    [t.title, t.dueDate, t.origin],
  );
  const added = (have ?? 0) > 0;
  return (
    <div className="flex items-start gap-3 py-0.5">
      <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl border-[1.5px] border-mess text-mess">
        <Check size={18} strokeWidth={2.6} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-[11px] font-extrabold tracking-wide text-mess uppercase">
          {KIND_LABEL[t.kind] ?? "Task"}
          {t.update && <span className="rounded-full bg-[#d9772b]/15 px-1.5 py-px text-[10px] tracking-normal text-[#b85d1c] normal-case">Updated</span>}
        </p>
        <p className="text-[15px] leading-tight font-extrabold">{t.title}</p>
        {t.subject && <p className="truncate text-[12.5px] text-muted">{t.subject}</p>}
        {t.dueDate && (
          <p className="mt-1 flex items-center gap-1 text-[12.5px] font-semibold">
            <CalendarClock size={13} className="text-mess" /> {fmtDay(t.dueDate)}
            {t.dueTime ? ` · ${fmtTime(t.dueTime)}` : ""}
          </p>
        )}
        {(t.reminders?.length ?? 0) > 0 && (
          <p className="mt-0.5 flex items-center gap-1 text-[12px] font-semibold text-accent">
            <Bell size={12} />
            {t.reminders!.length === 1 ? describeReminder(t.reminders![0], toDateStr()) : `${t.reminders!.length} reminders`}
          </p>
        )}
        <button
          onClick={async (e) => {
            e.stopPropagation();
            if (added) return;
            await addTask({
              title: t.title,
              kind: (t.kind as Task["kind"]) ?? "assignment",
              dueDate: t.dueDate,
              dueTime: t.dueTime,
              notes: t.subject ?? "",
              reminders: cleanReminders(t.reminders),
              // Linked to the sender's task, so later changes they send update this one.
              ...(!mine && t.origin ? { origin: t.origin, originRev: Number(t.rev) || 0 } : {}),
            });
            toast.show("Added to your Tasks");
          }}
          className={cx(
            "mt-2 flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-bold",
            added ? "border-safe text-safe" : "border-orange/50 text-mess",
          )}
        >
          {added ? <Check size={13} /> : <Plus size={13} />} {added ? (t.update ? "Updated in your Tasks" : "In your Tasks") : mine ? "Add to my Tasks" : "Add this to your Tasks?"}
        </button>
      </div>
    </div>
  );
}

export function TaskPicker({ onPick }: { onPick: (t: Task) => void }) {
  const [making, setMaking] = useState(false);
  const subjects = useLiveQuery(() => db.subjects.filter((x) => !x.deletedAt).toArray(), []);
  const tasks = useLiveQuery(
    () => db.tasks.filter((t) => !t.deletedAt && !t.done).toArray(),
    [],
  );
  const list = (tasks ?? []).sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"));
  return (
    <div className="max-h-[66vh] space-y-3 overflow-y-auto pb-2">
      {making ? (
        <TaskForm subjects={subjects ?? []} onDone={() => {}} onCreated={onPick} submitLabel="Add to my Tasks & send" />
      ) : (
        <button
          onClick={() => setMaking(true)}
          className="flex w-full items-center gap-3 rounded-2xl border-[1.5px] border-dashed border-orange/60 px-3.5 py-3 text-left text-[15px] font-bold text-mess"
        >
          <Plus size={18} /> New task
        </button>
      )}
      {tasks && list.length === 0 && !making && <p className="py-3 text-center text-[13.5px] text-muted">No open tasks yet — make one above.</p>}
      {list.length > 0 && <p className="px-1 text-[12.5px] font-bold text-muted">Or share one you already have</p>}
    <ul className="space-y-2">
      {list.map((t) => (
        <li key={t.id}>
          <button
            onClick={() => onPick(t)}
            className="flex w-full items-center gap-3 rounded-2xl border-[1.5px] border-card-edge bg-card px-3.5 py-3 text-left active:scale-[0.99]"
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-semibold">{t.title}</span>
              <span className="block truncate text-[12.5px] text-muted">
                {KIND_LABEL[t.kind] ?? "Task"}
                {t.dueDate ? ` · ${fmtDay(t.dueDate)}${t.dueTime ? ` ${fmtTime(t.dueTime)}` : ""}` : ""}
                {t.source === "lms" && t.notes ? ` · ${t.notes}` : ""}
              </span>
            </span>
            <Check size={16} className="shrink-0 text-mess" />
          </button>
        </li>
      ))}
    </ul>
    </div>
  );
}
