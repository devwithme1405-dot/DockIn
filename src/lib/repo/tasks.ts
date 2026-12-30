import { db } from "@/lib/db";
import { now, uid } from "@/lib/repo/base";
import type { Priority, Subtask, Task, TaskKind, TaskReminder } from "@/lib/types";

// ---------- tasks ----------

export interface TaskInput {
  title: string;
  kind?: TaskKind;
  notes?: string;
  subjectId?: string | null;
  dueDate?: string | null;
  dueTime?: string | null;
  room?: string;
  priority?: Priority;
  subtasks?: Subtask[];
  reminders?: TaskReminder[];
  origin?: string;
  originRev?: number;
}

export async function addTask(input: TaskInput): Promise<Task> {
  const t = now();
  const task: Task = {
    id: uid(),
    title: input.title.trim(),
    notes: (input.notes ?? "").trim(),
    kind: input.kind ?? "assignment",
    subjectId: input.subjectId ?? null,
    dueDate: input.dueDate ?? null,
    dueTime: input.dueTime ?? null,
    room: (input.room ?? "").trim(),
    priority: input.priority ?? "med",
    done: false,
    doneAt: null,
    subtasks: input.subtasks ?? [],
    ...(input.reminders?.length ? { reminders: input.reminders } : {}),
    ...(input.origin ? { origin: input.origin, originRev: input.originRev ?? 0 } : {}),
    createdAt: t,
    updatedAt: t,
    deletedAt: null,
  };
  await db.tasks.put(task);
  return task;
}

export async function updateTask(
  id: string,
  patch: Partial<Omit<Task, "id" | "createdAt">>,
): Promise<void> {
  await db.tasks.update(id, { ...patch, updatedAt: now() });
}

export async function copyTask(id: string, date: string | null): Promise<Task | null> {
  const src = await db.tasks.get(id);
  if (!src) return null;
  return addTask({
    title: src.title,
    notes: src.notes,
    kind: src.kind,
    subjectId: src.subjectId,
    dueDate: date,
    dueTime: src.dueTime,
    room: src.room,
    priority: src.priority,
    subtasks: src.subtasks.map((s) => ({ ...s, done: false })),
    // Repeating and "before the deadline" reminders still fit the copy; one-off dates don't.
    reminders: (src.reminders ?? []).filter((r) => r.kind !== "at").map((r) => ({ ...r, id: uid() })),
  });
}

export async function setTaskDone(id: string, done: boolean): Promise<void> {
  await db.tasks.update(id, { done, doneAt: done ? now() : null, updatedAt: now() });
}

export async function deleteTask(id: string): Promise<void> {
  await db.tasks.update(id, { deletedAt: now(), updatedAt: now() });
}

export async function restoreTask(id: string): Promise<void> {
  await db.tasks.update(id, { deletedAt: null, updatedAt: now() });
}
