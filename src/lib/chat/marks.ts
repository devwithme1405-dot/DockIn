"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { ensureMe, myId } from "@/lib/chat/me";
import type { ThreadId } from "@/lib/chat/types";
import { db } from "@/lib/db";
import { getSupabase } from "@/lib/supabase";

/** When each other person last read this chat — for the blue ✓✓. */
export function useSeenBy(thread: ThreadId): Map<string, number> {
  const list = useLiveQuery(() => db.seenBy.where("thread").equals(thread).toArray(), [thread]);
  return new Map((list ?? []).map((r) => [r.userId, r.readAt]));
}

/** Up to when each other person's phone has received this chat — for the grey ✓✓. */
export function useDeliveredTo(thread: ThreadId): Map<string, number> {
  const list = useLiveQuery(() => db.seenBy.where("thread").equals(thread).toArray(), [thread]);
  return new Map((list ?? []).map((r) => [r.userId, Math.max(r.readAt, r.deliveredAt ?? 0)]));
}

export async function markRead(thread: ThreadId): Promise<void> {
  const last = await db.messages.where("thread").equals(thread).last();
  const readAt = Math.max(Date.now(), last?.createdAt ?? 0);
  const prev = await db.chatReads.get(thread);
  await db.chatReads.put({ ...prev, thread, readAt });
  const sb = getSupabase();
  if (!sb || !(await ensureMe()) || !myId) return;
  await sb.from("thread_reads").upsert({ user_id: myId, thread, read_at: new Date(readAt).toISOString() });
}

/** Puts the unread dot back on a chat (this phone only; others still see it as read). */
export async function markUnread(thread: ThreadId): Promise<void> {
  const mine = myId;
  const theirs = await db.messages.where("thread").equals(thread).filter((m) => m.author !== mine && !m.hidden).sortBy("createdAt");
  const last = theirs[theirs.length - 1];
  if (!last) return;
  const prev = await db.chatReads.get(thread);
  await db.chatReads.put({ ...prev, thread, readAt: last.createdAt - 1 });
}

/** Mute (no notifications) or pin (top of the list) a chat — yours only. */
export async function setThreadPref(thread: ThreadId, pref: { muted?: boolean; pinned?: boolean }): Promise<void> {
  const prev = await db.chatReads.get(thread);
  await db.chatReads.put({ thread, readAt: prev?.readAt ?? 0, muted: prev?.muted, pinned: prev?.pinned, ...pref });
  const sb = getSupabase();
  if (!sb || !(await ensureMe()) || !myId) return;
  await sb.from("thread_reads").upsert({ user_id: myId, thread, read_at: new Date(prev?.readAt || Date.now()).toISOString(), ...pref });
}
