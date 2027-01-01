"use client";

import { fileFor } from "@/lib/chat/files";
import { ensureMe, myId } from "@/lib/chat/me";
import { sendMessage } from "@/lib/chat/outbox";
import { type ChatFile, type ChatMessage, type ChatPoll, type ChatTask, isPhoto, isVoice, type ThreadId } from "@/lib/chat/types";
import { db } from "@/lib/db";
import { getSupabase } from "@/lib/supabase";
import type { Task } from "@/lib/types";

/**
 * Sends one of my tasks to chats (friends and/or groups). Everyone there gets
 * it added to their Tasks once, however many of these chats they are in.
 *
 * `update`: the task was sent before and I changed it — the copies people
 * already have change in place (a new person in the list simply gets it).
 * The chats it went to are remembered on the task, for "send changes" later.
 */
export async function sendTaskTo(threads: ThreadId[], t: Task, subject?: string | null, update = false): Promise<void> {
  if (!(await ensureMe()) || !myId) throw new Error("Sign in to share.");
  const current = (await db.tasks.get(t.id)) ?? t;
  const origin = `${myId}:${current.id}`;
  await markTaskShared(origin, current.id);
  const rev = update ? (current.shareRev ?? 0) + 1 : (current.shareRev ?? 0);
  const task: ChatTask = {
    title: current.title,
    kind: current.kind,
    dueDate: current.dueDate,
    dueTime: current.dueTime,
    subject: subject ?? null,
    origin,
    notes: current.notes || null,
    priority: current.priority,
    reminders: current.reminders?.length ? current.reminders : null,
    rev,
  };
  const list = [...new Set(threads)];
  const before = new Set(current.sharedWith ?? []);
  // Chats that had it get "changes"; a chat new to it just gets the task.
  for (const th of list) await sendMessage(th, "", { task: update && before.has(th) ? { ...task, update: true } : task });
  const { updateTask } = await import("@/lib/repo");
  await updateTask(current.id, { sharedWith: [...new Set([...(current.sharedWith ?? []), ...list])], shareRev: rev });
}

/** Remember my own task as shared, so it never comes back to me as a copy. */
async function markTaskShared(origin: string, taskId: string): Promise<void> {
  await db.taskOrigins.put({ key: origin, taskId, at: Date.now() });
}

/** Edit your own text message (WhatsApp allows it for a while; so do we). */
export async function editMessage(id: string, body: string): Promise<void> {
  const text = body.trim().slice(0, 4000);
  if (!text) return;
  const sb = getSupabase();
  const at = new Date().toISOString();
  await db.messages.update(id, { body: text, editedAt: Date.parse(at) });
  if (sb) await sb.from("messages").update({ body: text, edited_at: at }).eq("id", id);
}

/** Delete for me: gone from this phone only. */
export async function hideMessage(id: string): Promise<void> {
  await db.messages.update(id, { hidden: true });
}

/** Clear a whole chat from this phone (others keep it). */
export async function clearThreadForMe(thread: ThreadId): Promise<void> {
  const ids = (await db.messages.where("thread").equals(thread).primaryKeys()) as string[];
  await db.messages.bulkUpdate(ids.map((key) => ({ key, changes: { hidden: true } })));
}

/** Forward: the same text, task, poll or document into another chat. */
export async function forwardMessage(m: ChatMessage, to: ThreadId): Promise<void> {
  const d = m.data ?? undefined;
  await sendMessage(to, m.body, {
    task: m.kind === "task" ? d : undefined,
    poll: m.kind === "poll" ? (d as ChatPoll) : undefined,
    file: m.kind === "file" && d ? await fileFor(to, d as ChatFile) : undefined,
    fwd: true,
  });
}

/** "Delete for everyone": your own message only. */
export async function unsendMessage(id: string): Promise<void> {
  const sb = getSupabase();
  if (!sb) return;
  const m = await db.messages.get(id);
  await db.messages.update(id, { deleted: true, body: "", data: null });
  // A photo or a voice message goes from the server as well, not only from the chat.
  if (m && (isPhoto(m) || isVoice(m))) void sb.storage.from("chat-files").remove([m.data!.path!]);
  await sb.from("messages").update({ deleted_at: new Date().toISOString() }).eq("id", id);
}

/** Your vote on a poll; tapping your current choice again takes the vote back. */
export async function votePoll(messageId: string, choice: number): Promise<void> {
  const sb = getSupabase();
  if (!sb || !(await ensureMe()) || !myId) return;
  const id = `${messageId}:${myId}`;
  const prev = await db.pollVotes.get(id);
  if (prev?.choice === choice) {
    await db.pollVotes.delete(id);
    await sb.from("poll_votes").delete().eq("message_id", messageId).eq("user_id", myId);
    return;
  }
  await db.pollVotes.put({ id, messageId, userId: myId, choice });
  await sb.from("poll_votes").upsert({ message_id: messageId, user_id: myId, choice, updated_at: new Date().toISOString() });
}

/** React to a message; the same emoji again takes it back. */
export async function reactMessage(messageId: string, emoji: string): Promise<void> {
  const sb = getSupabase();
  if (!sb || !(await ensureMe()) || !myId) return;
  const id = `${messageId}:${myId}`;
  const prev = await db.msgReactions.get(id);
  if (prev?.emoji === emoji) {
    await db.msgReactions.delete(id);
    await sb.from("message_reactions").delete().eq("message_id", messageId).eq("user_id", myId);
    return;
  }
  await db.msgReactions.put({ id, messageId, userId: myId, emoji });
  await sb.from("message_reactions").upsert({ message_id: messageId, user_id: myId, emoji, updated_at: new Date().toISOString() });
}
