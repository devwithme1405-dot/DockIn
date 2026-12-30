"use client";

import { myId } from "@/lib/chat/me";
import type { ChatMessage, ChatTask } from "@/lib/chat/types";
import { db } from "@/lib/db";
import { cleanReminders } from "@/lib/taskReminders";
import type { Task } from "@/lib/types";

/** The key that makes one shared task land once, however many ways it arrives. */
function taskOriginOf(author: string, d: Pick<ChatTask, "origin" | "title" | "dueDate">): string {
  return d.origin || `${author}:${(d.title ?? "").trim().toLowerCase()}:${d.dueDate ?? ""}`;
}

/**
 * A task a friend sends you (directly or in a group you are in) goes straight
 * into your Tasks — once. Sent twice, or to the group and to you as well, it is
 * still one task: the origin is remembered, and a task already in your list
 * with the same title and day counts as having it. Only recent messages are
 * taken in, so signing in on a new phone doesn't replay months of shares.
 */
export async function absorbSharedTasks(fresh: ChatMessage[]): Promise<void> {
  const me = myId;
  if (!me) return;
  const recent = Date.now() - 7 * 86400_000;
  const incoming = fresh
    .filter((m) => m.kind === "task" && m.author !== me && !m.deleted && m.data?.title && m.createdAt > recent)
    .sort((a, b) => a.createdAt - b.createdAt);
  if (!incoming.length) return;
  // Let this login's tasks arrive from the cloud first: a shared task deleted or
  // finished before a logout must not come back as a new one.
  const { afterFirstSync } = await import("@/lib/sync");
  await afterFirstSync();
  const { addTask, updateTask } = await import("@/lib/repo");
  const kinds = ["assignment", "exam", "project", "quiz", "personal"];
  for (const m of incoming) {
    const d = m.data as ChatTask;
    const key = taskOriginOf(m.author, d);
    const rev = Number.isFinite(Number(d.rev)) ? Math.max(0, Math.floor(Number(d.rev))) : 0;
    const fields = {
      title: d.title.trim().slice(0, 120),
      kind: (kinds.includes(d.kind) ? d.kind : "assignment") as Task["kind"],
      dueDate: d.dueDate ?? null,
      dueTime: d.dueTime ?? null,
      notes: [d.subject, d.notes].filter(Boolean).join(" · "),
      priority: (["low", "med", "high"].includes(d.priority ?? "") ? d.priority : "med") as Task["priority"],
    };

    // Already have it (by the link kept on this phone, or the one on the task itself)?
    const known = await db.taskOrigins.get(key);
    const mineId = known?.taskId ?? (await db.tasks.filter((t) => t.origin === key).first())?.id;
    if (mineId) {
      const mine = await db.tasks.get(mineId);
      // The sender changed it: change my copy in place — never a second task.
      // A copy I deleted stays deleted; ticked off stays ticked off.
      if (mine && !mine.deletedAt && rev > (mine.originRev ?? 0)) {
        await updateTask(mine.id, { ...fields, origin: key, originRev: rev });
      }
      if (!known) await db.taskOrigins.put({ key, taskId: mineId, at: Date.now() });
      continue;
    }
    // Deleted ones count too: deleting a shared task means "I don't want it".
    const same = await db.tasks
      .filter((t) => t.title.trim().toLowerCase() === d.title.trim().toLowerCase() && (t.dueDate ?? null) === (d.dueDate ?? null))
      .first();
    if (same) {
      await db.taskOrigins.put({ key, taskId: same.id, at: Date.now() });
      if (!same.origin) await updateTask(same.id, { origin: key, originRev: rev });
      continue;
    }
    const t = await addTask({
      ...fields,
      // Only what is well-formed survives (it came from someone else's phone).
      reminders: cleanReminders(d.reminders),
      origin: key,
      originRev: rev,
    });
    await db.taskOrigins.put({ key, taskId: t.id, at: Date.now() });
  }
}
