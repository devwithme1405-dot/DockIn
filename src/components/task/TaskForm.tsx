"use client";

import { useEffect, useRef, useState } from "react";
import { BookOpen, Flag, Plus, Send } from "lucide-react";
import { ReminderEditor } from "@/components/TaskReminders";
import { LmsHandIn } from "@/components/solution/LmsHandIn";
import { dateChips } from "@/components/task/dates";
import { DuePicker, Steps, TitleBox } from "@/components/task/formParts";
import { Button, cx, useToast } from "@/components/ui";
import { addDays, toDateStr } from "@/lib/dates";
import { db } from "@/lib/db";
import { addTask, copyTask, deleteTask, restoreTask, uid, updateTask } from "@/lib/repo";
import { KIND_BY_ID, PRIORITY_LABEL } from "@/lib/tasks";
import type { Priority, Subject, Subtask, Task, TaskKind, TaskReminder } from "@/lib/types";

export function TaskForm({
  task,
  subjects,
  defaultKind = "assignment",
  defaultDate = null,
  onDone,
  onCreated,
  onShare,
  submitLabel,
}: {
  task?: Task;
  subjects: Subject[];
  defaultKind?: TaskKind;
  defaultDate?: string | null;
  onDone: () => void;
  /** A new task was saved (e.g. to offer sharing it). */
  onCreated?: (t: Task) => void;
  /** Overrides the main button's text for a new task. */
  submitLabel?: string;
  /**
   * Editing: send this task to friends ("send"), or — a task already shared
   * whose details just changed — offer to send the changes ("update").
   */
  onShare?: (t: Task, mode: "send" | "update") => void;
}) {
  const toast = useToast();
  const today = toDateStr();
  const [kind, setKind] = useState<TaskKind>(task?.kind ?? defaultKind);
  const [title, setTitle] = useState(task?.title ?? "");
  const [subjectId, setSubjectId] = useState<string | null>(task?.subjectId ?? null);
  const [dueDate, setDueDate] = useState<string | null>(task ? task.dueDate : defaultDate);
  const [dueTime, setDueTime] = useState(task?.dueTime ?? "");
  const [room, setRoom] = useState(task?.room ?? "");
  const [priority, setPriority] = useState<Priority>(task?.priority ?? "med");
  const [notes, setNotes] = useState(task?.notes ?? "");
  const [subtasks, setSubtasks] = useState<Subtask[]>(task?.subtasks ?? []);
  const [reminders, setReminders] = useState<TaskReminder[]>(task?.reminders ?? []);
  const [newSub, setNewSub] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);

  // For a new task, focus the title — but only once the sheet has slid up. Doing
  // it immediately pops the keyboard mid-animation, and the viewport resizing
  // under the opening sheet is what read as a flicker on tapping +.
  const titleRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (task) return;
    const t = setTimeout(() => titleRef.current?.focus(), 260);
    return () => clearTimeout(t);
  }, [task]);

  const isExam = kind === "exam" || kind === "quiz";
  const valid = title.trim().length > 0;

  function addSub() {
    const text = newSub.trim();
    if (!text) return;
    setSubtasks((s) => [...s, { id: uid(), text, done: false }]);
    setNewSub("");
  }

  async function save(thenShare = false) {
    if (!valid || busy) return;
    setBusy(true);
    const data = {
      title: title.trim(),
      kind,
      subjectId,
      dueDate,
      dueTime: dueTime || null,
      room: isExam ? room : "",
      priority,
      notes,
      subtasks: newSub.trim()
        ? [...subtasks, { id: uid(), text: newSub.trim(), done: false }]
        : subtasks,
      reminders,
    };
    if (task) {
      // What friends see of it: a change here is worth sending them.
      const theySee = (x: Pick<Task, "title" | "kind" | "subjectId" | "dueDate" | "dueTime" | "notes" | "priority">) =>
        JSON.stringify([x.title.trim(), x.kind, x.subjectId ?? null, x.dueDate ?? null, x.dueTime || null, (x.notes ?? "").trim(), x.priority]);
      const changed = theySee(task) !== theySee(data);
      await updateTask(task.id, data);
      const fresh = (await db.tasks.get(task.id)) ?? { ...task, ...data };
      if (onShare && thenShare) {
        onDone();
        onShare(fresh, "send");
        return;
      }
      if (onShare && changed && (task.sharedWith?.length ?? 0) > 0) {
        onDone();
        onShare(fresh, "update");
        return;
      }
      toast.show("Saved");
    } else {
      const t = await addTask(data);
      toast.show(`${KIND_BY_ID[kind].label} added`, () => {
        deleteTask(t.id);
      });
      onCreated?.(t);
    }
    onDone();
  }

  async function remove() {
    if (!task) return;
    await deleteTask(task.id);
    toast.show("Deleted", () => restoreTask(task.id));
    onDone();
  }

  async function copyTo(date: string | null) {
    if (!task) return;
    const made = await copyTask(task.id, date);
    toast.show(`Copied${date ? "" : " with no date"}`, made ? () => void deleteTask(made.id) : undefined);
    onDone();
  }

  const inputBase = "field h-12 w-full px-3.5 text-[16px]";

  return (
    <div className="space-y-3">
      {task?.source === "lms" && <LmsHandIn task={task} />}

      {/* What: the title, big and on white, with its type right under it. */}
      <TitleBox isExam={isExam} kind={kind} setKind={setKind} setTitle={setTitle} title={title} titleRef={titleRef} />

      {/* When */}
      <DuePicker dueDate={dueDate} dueTime={dueTime} inputBase={inputBase} isExam={isExam} room={room} setDueDate={setDueDate} setDueTime={setDueTime} setRoom={setRoom} today={today} />

      <ReminderEditor value={reminders} onChange={setReminders} dueDate={dueDate} dueTime={dueTime} />

      {/* Subject + priority */}
      {subjects.length > 0 && (
        <section className="form-card">
          <p className="form-label">
            <BookOpen size={14} /> Subject
          </p>
          <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none]">
            <button type="button" aria-pressed={subjectId === null} onClick={() => setSubjectId(null)} className="chip">
              None
            </button>
            {subjects.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-pressed={subjectId === s.id}
                onClick={() => setSubjectId(s.id)}
                className="chip inline-flex items-center gap-1.5"
              >
                <span className="size-2 rounded-full" style={{ background: s.color }} />
                {s.code || s.name}
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="form-card">
        <p className="form-label">
          <Flag size={14} /> Priority
        </p>
        <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Priority">
          {(["low", "med", "high"] as Priority[]).map((p) => (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={priority === p}
              onClick={() => setPriority(p)}
              className="chip inline-flex items-center justify-center gap-1.5"
            >
              <span className={cx("size-2 rounded-full", p === "high" ? "bg-danger" : p === "med" ? "bg-warn" : "bg-safe")} />
              {PRIORITY_LABEL[p]}
            </button>
          ))}
        </div>
      </section>

      <Steps addSub={addSub} inputBase={inputBase} isExam={isExam} newSub={newSub} setNewSub={setNewSub} setSubtasks={setSubtasks} subtasks={subtasks} />

      <textarea
        className="field min-h-24 w-full px-4 py-3 text-[16px]"
        placeholder="Notes (optional) — links, page numbers, who to ask…"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        aria-label="Notes"
      />

      {task && onShare && !task.deletedAt && (
        <button type="button" onClick={() => void save(true)} disabled={!valid || busy} className="form-card flex w-full items-center gap-3 text-left active:scale-[0.99]">
          <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-[#d9772b]/15 text-[#b85d1c]">
            <Send size={18} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-extrabold">{task.sharedWith?.length ? "Send changes to friends" : "Send to friends"}</span>
            <span className="block text-[12.5px] text-muted">
              {task.sharedWith?.length
                ? `Shared with ${task.sharedWith.length} ${task.sharedWith.length === 1 ? "chat" : "chats"} — their copy updates, or add more people`
                : "Pick friends or groups — it lands in their Tasks"}
            </span>
          </span>
        </button>
      )}

      {task && (
        <section className="form-card">
          <p className="form-label">
            <Plus size={14} /> Copy to another day
          </p>
          <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none]">
            {[
              { label: "Tomorrow", date: addDays(today, 1) },
              { label: "In 3 days", date: addDays(today, 3) },
              { label: dateChips(today)[3].label, date: dateChips(today)[3].date },
              { label: "In a week", date: addDays(today, 7) },
            ].map((c) => (
              <button key={c.label} type="button" onClick={() => void copyTo(c.date)} className="chip">
                {c.label}
              </button>
            ))}
          </div>
        </section>
      )}

      {confirmDel ? (
        <div className="rounded-2xl border-[1.5px] border-dashed border-danger/40 bg-danger-soft p-3.5">
          <p className="text-[14px] font-bold text-danger">Delete this task?</p>
          <p className="mt-0.5 text-[12.5px] text-muted">This removes it for good (you get a few seconds to undo).</p>
          <div className="mt-3 flex gap-2.5">
            <Button variant="secondary" className="flex-1" onClick={() => setConfirmDel(false)}>
              Keep it
            </Button>
            <Button variant="danger" className="flex-1" onClick={remove}>
              Delete
            </Button>
          </div>
        </div>
      ) : (
        <div className="sticky bottom-0 -mx-5 flex gap-3 bg-gradient-to-t from-bg via-bg/95 to-transparent px-5 pt-4 pb-1">
          {task && (
            <Button variant="danger" onClick={() => setConfirmDel(true)}>
              Delete
            </Button>
          )}
          <Button className="h-12 flex-1 text-[15.5px]" onClick={() => void save()} disabled={!valid || busy}>
            {task ? "Save changes" : (submitLabel ?? `Add ${KIND_BY_ID[kind].label.toLowerCase()}`)}
          </Button>
        </div>
      )}
    </div>
  );
}
