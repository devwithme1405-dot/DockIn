"use client";

import { useEffect } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { myId } from "@/lib/chat/me";
import type { ChatMessage, ChatPerson, PollVote, ThreadId } from "@/lib/chat/types";
import { db } from "@/lib/db";

export function useReactionsFor(thread: ThreadId): Map<string, { emoji: string; userId: string }[]> {
  const list = useLiveQuery(async () => {
    const ids = (await db.messages.where("thread").equals(thread).primaryKeys()) as string[];
    return db.msgReactions.where("messageId").anyOf(ids).toArray();
  }, [thread]);
  const map = new Map<string, { emoji: string; userId: string }[]>();
  for (const r of list ?? []) {
    const arr = map.get(r.messageId) ?? [];
    arr.push({ emoji: r.emoji, userId: r.userId });
    map.set(r.messageId, arr);
  }
  return map;
}

export function usePollVotes(messageId: string): PollVote[] {
  return useLiveQuery(() => db.pollVotes.where("messageId").equals(messageId).toArray(), [messageId]) ?? [];
}

// ---------------------------------------------------------------------------
// Hooks
// ---------------------------------------------------------------------------

export function useThread(thread: ThreadId | null): ChatMessage[] | undefined {
  return useLiveQuery(
    (): Promise<ChatMessage[]> =>
      thread
        ? db.messages
            .where("thread")
            .equals(thread)
            .filter((m) => !m.hidden)
            .sortBy("createdAt")
        : Promise.resolve([]),
    [thread],
  );
}

export interface ThreadSummary {
  thread: ThreadId;
  last: ChatMessage;
  unread: number;
  muted: boolean;
  pinned: boolean;
}

/** Every thread you have messages in, newest first, with unread counts. */
export function useThreads(): ThreadSummary[] | undefined {
  return useLiveQuery(async () => {
    const [allRaw, reads] = await Promise.all([db.messages.toArray(), db.chatReads.toArray()]);
    const all = allRaw.filter((m) => !m.hidden);
    const readAt = new Map(reads.map((r) => [r.thread, r.readAt]));
    const pref = new Map(reads.map((r) => [r.thread, r]));
    const by = new Map<ThreadId, ThreadSummary>();
    // Replying counts as having read everything before it.
    const myLast = new Map<ThreadId, number>();
    for (const m of all) if (m.author === myId) myLast.set(m.thread, Math.max(myLast.get(m.thread) ?? 0, m.createdAt));
    for (const m of all) {
      const t = by.get(m.thread) ?? {
        thread: m.thread,
        last: m,
        unread: 0,
        muted: !!pref.get(m.thread)?.muted,
        pinned: !!pref.get(m.thread)?.pinned,
      };
      if (m.createdAt >= t.last.createdAt) t.last = m;
      const seen = Math.max(readAt.get(m.thread) ?? 0, myLast.get(m.thread) ?? 0);
      if (m.author !== myId && !m.deleted && m.createdAt > seen) t.unread += 1;
      by.set(m.thread, t);
    }
    // Pinned first; also list pinned/muted chats that have no messages yet.
    for (const r of reads)
      if ((r.pinned || r.muted) && !by.has(r.thread))
        by.set(r.thread, {
          thread: r.thread,
          last: { id: "", thread: r.thread, author: "", body: "", kind: "text", createdAt: 0 },
          unread: 0,
          muted: !!r.muted,
          pinned: !!r.pinned,
        });
    return [...by.values()].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.last.createdAt - a.last.createdAt);
  }, []);
}

/** Total unread messages, for the Friends tab badge. */
export function useUnreadChats(): number {
  const threads = useThreads();
  const unread = (threads ?? []).reduce((n, t) => n + (t.muted ? 0 : t.unread), 0);
  // The number on the app's icon, where a website may set one (an iPhone's home screen, a laptop).
  useEffect(() => {
    if (!threads || !("setAppBadge" in navigator)) return;
    void (unread ? navigator.setAppBadge(unread) : navigator.clearAppBadge()).catch(() => {});
  }, [threads, unread]);
  return unread;
}

export function usePeople(): Map<string, ChatPerson> {
  const list = useLiveQuery(() => db.chatPeople.toArray(), []);
  const friends = useLiveQuery(() => db.friends.toArray(), []);
  const map = new Map<string, ChatPerson>();
  for (const p of list ?? []) map.set(p.id, p);
  for (const f of friends ?? []) map.set(f.id, { id: f.id, name: f.name, avatar: f.avatar });
  return map;
}
