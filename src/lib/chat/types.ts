"use client";

import type { ChatSolution } from "@/lib/solution";
import type { TaskReminder } from "@/lib/types";

/**
 * Chat: one-to-one with a friend, or a whole group.
 *
 * Messages live in Supabase (table `messages`, guarded by RLS) and are mirrored
 * into the phone's own database, so a chat opens instantly and reads offline.
 * While the app is open a realtime channel streams new ones in; on open and on
 * resume a pull catches up whatever arrived while it was closed.
 */

export type ThreadId = string;

export interface ChatMessage {
  id: string;
  thread: ThreadId;
  author: string;
  body: string;
  kind: "text" | "task" | "poll" | "file";
  /** A task card, a poll, or a document — by kind. */
  data?: ChatData | null;
  replyTo?: string | null;
  /** Epoch ms. */
  createdAt: number;
  deleted?: boolean;
  /** Epoch ms of the last edit. */
  editedAt?: number | null;
  /** Deleted for me only (this phone). */
  hidden?: boolean;
  /** Written here, not yet confirmed by the server (in the outbox: sent as soon as the line lets it). */
  pending?: boolean;
  /** Its file is still only on this phone: the outbox sends that first. */
  upload?: boolean;
  /** The server refused it (not a network problem): shown with "tap to retry". */
  failed?: boolean;
}

export interface ChatTask {
  title: string;
  kind: string;
  dueDate: string | null;
  dueTime: string | null;
  subject?: string | null;
  shareId?: string | null;
  /** "<sender>:<their task id>" — the same task shared twice is the same origin. */
  origin?: string | null;
  notes?: string | null;
  priority?: string | null;
  /** The sender's reminders — everyone who gets the task gets them too (they can change their own). */
  reminders?: TaskReminder[] | null;
  /** 0 when first shared; each "send changes" counts up. A higher one updates the copy people already have. */
  rev?: number;
  /** This message carries changes to a task sent before (not a new task). */
  update?: boolean;
}

export interface ChatPoll {
  question: string;
  options: string[];
}

export interface ChatFile {
  name: string;
  size: number;
  type: string;
  path: string;
  /** Stored gzip-compressed (big files); unpacked on download. */
  gz?: boolean;
  /** Sent as the answer to an LMS assignment (see lib/solution.ts). */
  solution?: ChatSolution;
  /** A photo: its size in pixels, and a few blurred pixels to show before it is here. */
  w?: number;
  h?: number;
  tiny?: string;
  /** A voice message: how long, and how loud along the way (0 to 99). */
  secs?: number;
  wave?: number[];
}

/** A text message that also carries a button: "compare" opens Compare's sharing switches. */
type ChatInvite = {
  invite?: "compare";
  /** A photo that opens once (lib/campus/snaps.ts): this is its id, the words are for apps without snaps. */
  snap?: string;
  /** Passed on from another chat. */
  fwd?: boolean;
};
export type ChatData = ChatTask & Partial<ChatPoll> & Partial<ChatFile> & ChatInvite;

/** A photo or a voice message is a document to older versions, and more than that here. */
export const isPhoto = (m: Pick<ChatMessage, "kind" | "data">) => m.kind === "file" && !!m.data?.type?.startsWith("image/");
export const isVoice = (m: Pick<ChatMessage, "kind" | "data">) => m.kind === "file" && !!m.data?.type?.startsWith("audio/");

export interface PollVote {
  /** messageId:userId */
  id: string;
  messageId: string;
  userId: string;
  choice: number;
}

export interface ChatRead {
  thread: ThreadId;
  /** Epoch ms of the newest message you have seen. */
  readAt: number;
  muted?: boolean;
  pinned?: boolean;
}

export interface ChatPerson {
  id: string;
  name: string;
  avatar?: string;
}

export const groupThread = (groupId: string): ThreadId => `g:${groupId}`;
export function directThread(a: string, b: string): ThreadId {
  const [x, y] = [a, b].sort();
  return `d:${x}:${y}`;
}
/** The other person in a one-to-one thread. */
export function otherIn(thread: ThreadId, me: string): string | null {
  if (!thread.startsWith("d:")) return null;
  const [, a, b] = thread.split(":");
  return a === me ? b : a;
}
