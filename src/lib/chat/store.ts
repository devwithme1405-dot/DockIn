"use client";

import { noteDelivered } from "@/lib/chat/delivered";
import { absorbSharedTasks } from "@/lib/chat/incoming";
import { myId } from "@/lib/chat/me";
import type { ChatData, ChatMessage } from "@/lib/chat/types";
import { db } from "@/lib/db";

export interface Row {
  id: string;
  thread: string;
  author: string;
  body: string;
  kind: ChatMessage["kind"];
  data: ChatData | null;
  reply_to: string | null;
  created_at: string;
  deleted_at: string | null;
  edited_at?: string | null;
}

export const toMsg = (r: Row): ChatMessage => ({
  id: r.id,
  thread: r.thread,
  author: r.author,
  body: r.deleted_at ? "" : r.body,
  kind: r.kind,
  data: r.deleted_at ? null : r.data,
  replyTo: r.reply_to,
  createdAt: Date.parse(r.created_at),
  deleted: !!r.deleted_at,
  editedAt: r.edited_at ? Date.parse(r.edited_at) : null,
});

/** Keeps this phone's own flags (deleted for me) when a server copy arrives. */
export async function putMsgs(list: ChatMessage[]): Promise<void> {
  const prev = await db.messages.bulkGet(list.map((m) => m.id));
  await db.messages.bulkPut(list.map((m, i) => (prev[i]?.hidden ? { ...m, hidden: true } : m)));
  const fresh = list.filter((m, i) => !prev[i]);
  noteDelivered(list);
  // A snap's own list lives elsewhere (lib/campus/snaps.ts): tell it one has come.
  if (typeof window !== "undefined" && fresh.some((m) => m.data?.snap && m.author !== myId && Date.now() - m.createdAt < 86400_000)) window.dispatchEvent(new Event("dockin:snap"));
  // One at a time: the live channel and a pull can deliver the same message
  // together, and the origin check must see the first one's result.
  absorbing = absorbing.then(() => absorbSharedTasks(fresh)).catch(() => {});
  await absorbing;
}
let absorbing: Promise<void> = Promise.resolve();
