"use client";

import { markRead } from "@/lib/chat/marks";
import { deadline, ensureMe, myId } from "@/lib/chat/me";
import { putMsgs, type Row, toMsg } from "@/lib/chat/store";
import type { ChatData, ChatFile, ChatMessage, ChatPoll, ChatTask, ThreadId } from "@/lib/chat/types";
import { db } from "@/lib/db";
import { notifyPush } from "@/lib/push";
import { getSupabase } from "@/lib/supabase";

export async function sendMessage(
  thread: ThreadId,
  body: string,
  opts: { task?: ChatTask; poll?: ChatPoll; file?: ChatFile; invite?: "compare"; snap?: string; fwd?: boolean; upload?: boolean; replyTo?: string | null; silent?: boolean } = {},
): Promise<void> {
  const { task, poll, file, invite, snap, fwd, upload, replyTo, silent } = opts;
  if (!getSupabase() || !(await ensureMe()) || !myId) throw new Error("Sign in to chat.");
  const text = body.trim();
  if (!text && !task && !poll && !file) return;
  // Saved on this phone first, then sent from the outbox — however bad the line,
  // it is never lost: it waits (🕓) and goes as soon as the network lets it.
  await db.messages.put({
    id: crypto.randomUUID(),
    thread,
    author: myId,
    body: text.slice(0, 4000),
    kind: task ? "task" : poll ? "poll" : file ? "file" : "text",
    // An invite is still a text message (older apps just show the words).
    data: (task ?? poll ?? (file && fwd ? { ...file, fwd } : file) ?? (invite ? { invite } : snap ? { snap } : fwd ? { fwd } : null)) as ChatData | null,
    replyTo: replyTo ?? null,
    createdAt: Date.now(),
    pending: true,
    ...(upload ? { upload: true } : {}),
    ...(silent ? { silent: true } : {}),
  } as ChatMessage);
  void flushOutbox();
}

// ---------------------------------------------------------------------------
// Outbox: messages written on this phone that the server hasn't confirmed yet.

let flushing = false;
let flushTimer: ReturnType<typeof setTimeout> | undefined;
let backoff = 0;
const BACKOFF = [2_000, 4_000, 8_000, 15_000, 30_000];

// slow_down: the server's own limit on a burst (0038); it goes through a little later.
export const networkish = (msg: string) => /slow_down|fetch|network|abort|timeout|timed out|load failed|offline|503|502|504|gateway|ECONN|socket/i.test(msg);

/**
 * Sends every waiting message, oldest first. The same id every try, and a
 * duplicate is ignored by the server — so a send whose answer got lost on the
 * way back can be tried again without ever making a second copy.
 */
export function flushOutbox(): Promise<void> {
  // One pass at a time; a call during a pass asks for one more after it.
  if (flushRun) {
    flushAgain = true;
    return flushRun;
  }
  flushRun = (async () => {
    try {
      do {
        flushAgain = false;
        await flushOnce();
      } while (flushAgain);
    } finally {
      flushRun = null;
    }
  })();
  return flushRun;
}
let flushRun: Promise<void> | null = null;
let flushAgain = false;

async function flushOnce(): Promise<void> {
  if (flushing) return;
  const sb = getSupabase();
  if (!sb || !(await ensureMe()) || !myId) return;
  flushing = true;
  clearTimeout(flushTimer);
  try {
    const me = myId;
    const waiting = await db.messages.filter((m) => !!m.pending && !m.failed && m.author === me).sortBy("createdAt");
    for (const m of waiting) {
      // A photo or a voice message: its file goes first, so nobody gets one they cannot open.
      if (m.upload) {
        const { uploadWaiting } = await import("@/lib/chat/files");
        const went = await uploadWaiting(m.data as ChatFile);
        if (went === null) {
          // What was typed after it does not wait for it.
          clearTimeout(flushTimer);
          flushTimer = setTimeout(() => void flushOutbox(), BACKOFF[Math.min(backoff++, BACKOFF.length - 1)]);
          continue;
        }
        if (went !== "sent") {
          await db.messages.update(m.id, { pending: false, failed: true });
          if (went === "setup") window.dispatchEvent(new CustomEvent("dockin:chat-trouble", { detail: "Photos and voice messages are not switched on on the server yet." }));
          continue;
        }
        await db.messages.update(m.id, { upload: false });
      }
      const { error } = await sb
        .from("messages")
        .upsert({ id: m.id, thread: m.thread, body: m.body, kind: m.kind, data: m.data ?? null, reply_to: m.replyTo ?? null }, { onConflict: "id", ignoreDuplicates: true })
        .abortSignal(deadline(25_000));
      if (error) {
        if (networkish(error.message) || !error.code) {
          // The line: keep it waiting, try again soon (and the moment the network is back).
          flushAgain = false;
          flushTimer = setTimeout(() => void flushOutbox(), BACKOFF[Math.min(backoff++, BACKOFF.length - 1)]);
          return;
        }
        // The server said no (not the network): show "tap to retry" on it.
        await db.messages.update(m.id, { pending: false, failed: true });
        continue;
      }
      backoff = 0;
      // The server's own copy (its timestamp) replaces the one written here.
      const { data } = await sb.from("messages").select("*").eq("id", m.id).abortSignal(deadline(15_000)).maybeSingle();
      if (data) await putMsgs([toMsg(data as Row)]);
      else await db.messages.update(m.id, { pending: false });
      void markRead(m.thread).catch(() => {});
      if (!(m as ChatMessage & { silent?: boolean }).silent) notifyPush({ type: "message", id: m.id });
    }
  } catch {
    flushTimer = setTimeout(() => void flushOutbox(), BACKOFF[Math.min(backoff++, BACKOFF.length - 1)]);
  } finally {
    flushing = false;
  }
}

/** Kick the outbox whenever the network might be back. */
if (typeof window !== "undefined") {
  window.addEventListener("online", () => {
    backoff = 0;
    void flushOutbox();
  });
  window.addEventListener("dockin:back-online", () => {
    backoff = 0;
    void flushOutbox();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void flushOutbox();
  });
}

/** "Not sent — tap to retry": the same message (same id) goes back in the outbox. */
export async function retryMessage(m: ChatMessage): Promise<void> {
  await db.messages.update(m.id, { failed: false, pending: true });
  backoff = 0;
  await flushOutbox();
}
