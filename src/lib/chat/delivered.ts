"use client";

import { deadline, myId } from "@/lib/chat/me";
import type { ChatMessage, ThreadId } from "@/lib/chat/types";
import { getSupabase } from "@/lib/supabase";

// ---------------------------------------------------------------------------
// Delivered (✓✓): this phone tells the sender their messages reached it.

const deliveredSent = new Map<ThreadId, number>();
let deliverTimer: ReturnType<typeof setTimeout> | undefined;
const deliverQueue = new Map<ThreadId, number>();

/** Messages from others reached this phone: say so, a few at a time. */
export function noteDelivered(list: ChatMessage[]): void {
  for (const m of list) {
    if (m.author === myId || m.deleted) continue;
    if ((deliveredSent.get(m.thread) ?? 0) >= m.createdAt) continue;
    deliverQueue.set(m.thread, Math.max(deliverQueue.get(m.thread) ?? 0, m.createdAt));
  }
  if (!deliverQueue.size) return;
  clearTimeout(deliverTimer);
  deliverTimer = setTimeout(() => void sendDelivered(), 1200);
}

async function sendDelivered(): Promise<void> {
  const sb = getSupabase();
  if (!sb || !myId) return;
  const batch = [...deliverQueue];
  deliverQueue.clear();
  for (const [thread, at] of batch) {
    const { error } = await sb.rpc("mark_delivered", { p_thread: thread, p_at: new Date(at).toISOString() }).abortSignal(deadline(15_000));
    if (!error) deliveredSent.set(thread, Math.max(deliveredSent.get(thread) ?? 0, at));
    // Not set up on the server yet: nothing to retry.
    else if (!/mark_delivered|function/i.test(error.message)) deliverQueue.set(thread, Math.max(deliverQueue.get(thread) ?? 0, at));
  }
  if (deliverQueue.size) deliverTimer = setTimeout(() => void sendDelivered(), 15_000);
}
