"use client";

import type { RealtimeChannel } from "@supabase/supabase-js";
import { clearDrafts } from "@/lib/chat/drafts";
import { deadline, ensureMe, myId, setMe } from "@/lib/chat/me";
import { flushOutbox } from "@/lib/chat/outbox";
import { putMsgs, type Row, toMsg } from "@/lib/chat/store";
import { db } from "@/lib/db";
import { callServer } from "@/lib/remote";
import { getSupabase, signedInId } from "@/lib/supabase";

const SINCE_KEY = "dockin-chat-since";

function since(): string {
  try {
    return localStorage.getItem(SINCE_KEY) || new Date(Date.now() - 30 * 86400_000).toISOString();
  } catch {
    return new Date(Date.now() - 30 * 86400_000).toISOString();
  }
}

/**
 * A phone that is new, or was installed again, starts with the last thirty days
 * so chats open at once. Everything older follows behind, newest first, a page
 * at a time; how far it got is remembered, and "done" means all of it is here.
 * Without this, a reinstall looked like the old chats had been lost.
 */
const OLDER_KEY = "dockin-chat-older";
const PAGE = 500;
let older: Promise<void> | null = null;
function pullOlder(): Promise<void> {
  return (older ??= (async () => {
    const sb = getSupabase();
    if (!sb || !(await ensureMe())) return;
    const me = myId;
    let at: string;
    try {
      const saved = localStorage.getItem(OLDER_KEY);
      if (saved === `done:${me}`) return;
      at = saved?.startsWith(`${me}:`) ? saved.slice(me!.length + 1) : new Date(Date.now() - 29 * 86400_000).toISOString();
    } catch {
      return;
    }
    for (let i = 0; i < 40; i++) {
      const one = await callServer<Row[]>(sb, "chat_older", { p_before: at, p_limit: PAGE }, deadline());
      const old = one === "missing" ? await sb.from("messages").select("*").lt("created_at", at).order("created_at", { ascending: false }).limit(PAGE).abortSignal(deadline()) : one;
      if (("error" in old && old.error) || me !== myId) return;
      const rows = ("data" in old ? (old.data ?? []) : []) as Row[];
      if (rows.length) {
        await putMsgs(rows.map(toMsg));
        at = rows[rows.length - 1].created_at;
      }
      try {
        localStorage.setItem(OLDER_KEY, rows.length < PAGE ? `done:${me}` : `${me}:${at}`);
      } catch {
        /* it starts over next time */
      }
      if (rows.length < PAGE) return;
    }
  })().finally(() => (older = null)));
}

/**
 * Pulls re-read a few minutes before the last one ended: a message the server
 * stamped a moment earlier but committed a moment later (busy server, weak
 * line) would otherwise fall between two pulls and never show up.
 */
const OVERLAP = 5 * 60_000;
/** Reactions, votes and names are re-read in full only this often. */
const FULL_EVERY = 5 * 60_000;
let lastFull = 0;
let pulling: Promise<void> | null = null;
let pullAgain = false;

/**
 * Catch up on everything since the last pull, plus read and delivered marks.
 * One at a time: calls made while one runs are folded into one more after it.
 */
export function pullChat(opts: { full?: boolean } = {}): Promise<void> {
  if (opts.full) lastFull = 0;
  if (pulling) {
    pullAgain = true;
    return pulling;
  }
  pulling = (async () => {
    try {
      do {
        pullAgain = false;
        await pullOnce();
      } while (pullAgain);
    } finally {
      pulling = null;
    }
  })();
  return pulling;
}

async function pullOnce(): Promise<void> {
  const sb = getSupabase();
  if (!sb) return;
  // Re-check who is signed in (another account may have signed in), without
  // ever forgetting them because the network is bad.
  const who = await signedInId();
  if (!who) return;
  if (who !== myId) setMe(who);
  void flushOutbox();

  const from = new Date(Math.max(0, Date.parse(since()) - OVERLAP)).toISOString();
  const full = Date.now() - lastFull >= FULL_EVERY;
  const got = await askServer(sb, from, full);
  if (!got) return; // offline or timed out: the next pull catches up
  const { messages: rows, changed } = got;
  if (rows.length || changed.length) {
    const have = new Set(rows.map((r) => r.id));
    await putMsgs([...rows, ...changed.filter((r) => !have.has(r.id))].map(toMsg));
    if (rows.length)
      try {
        localStorage.setItem(SINCE_KEY, rows[rows.length - 1].created_at);
      } catch {
        /* a full re-pull next time is fine */
      }
    // A whole page came: there is more behind it.
    if (rows.length >= NEW_PAGE) pullAgain = true;
  }
  if (got.marks) await keepMarks(got.marks);
  void pullOlder();
  if (!full) return;
  lastFull = Date.now();
  const { reactions, votes, people } = got;
  if (reactions)
    await db.transaction("rw", db.msgReactions, async () => {
      await db.msgReactions.clear();
      await db.msgReactions.bulkPut(reactions.map((r) => ({ id: `${r.message_id}:${r.user_id}`, messageId: r.message_id, userId: r.user_id, emoji: r.emoji })));
    });
  if (votes)
    await db.transaction("rw", db.pollVotes, async () => {
      await db.pollVotes.clear();
      await db.pollVotes.bulkPut(votes.map((v) => ({ id: `${v.message_id}:${v.user_id}`, messageId: v.message_id, userId: v.user_id, choice: v.choice })));
    });
  if (people) await db.chatPeople.bulkPut(people.map((p) => ({ id: p.user_id, name: p.name?.trim() || "Someone", avatar: p.avatar ?? undefined })));
}

const NEW_PAGE = 1000;
interface Pulled {
  messages: Row[];
  /** Edited, or deleted for everyone, while this phone was not listening. */
  changed: Row[];
  /** Any of these left out: that part could not be read now, keep what is here. */
  marks?: MarkRow[];
  reactions?: { message_id: string; user_id: string; emoji: string }[];
  votes?: { message_id: string; user_id: string; choice: number }[];
  people?: { user_id: string; name: string | null; avatar: string | null }[];
}
type Sb = NonNullable<ReturnType<typeof getSupabase>>;

/** Everything in one question (migration 0039), or table by table on a server without it. Null when there was no answer. */
async function askServer(sb: Sb, from: string, full: boolean): Promise<Pulled | null> {
  const one = await callServer<Pulled>(sb, "chat_pull", { p_from: from, p_full: full }, deadline());
  if (one !== "missing") return "data" in one ? one.data : null;

  const rowsOf = <T,>(r: { data: unknown; error: unknown }) => (r.error ? undefined : ((r.data ?? []) as T[]));
  const [msgs, changed, marks] = await Promise.all([
    sb.from("messages").select("*").gt("created_at", from).order("created_at", { ascending: true }).limit(NEW_PAGE).abortSignal(deadline()),
    sb.from("messages").select("*").or(`edited_at.gt.${from},deleted_at.gt.${from}`).limit(500).abortSignal(deadline()),
    sb.from("thread_reads").select("user_id,thread,read_at,delivered_at,muted,pinned").abortSignal(deadline()),
  ]);
  if (msgs.error) return null;
  const out: Pulled = { messages: rowsOf<Row>(msgs)!, changed: rowsOf<Row>(changed) ?? [], marks: rowsOf<MarkRow>(marks) };
  if (!full) return out;
  const [reacts, votes, people] = await Promise.all([
    sb.from("message_reactions").select("message_id,user_id,emoji").abortSignal(deadline()),
    sb.from("poll_votes").select("message_id,user_id,choice").abortSignal(deadline()),
    sb.from("profiles").select("user_id,name,avatar").abortSignal(deadline()),
  ]);
  return { ...out, reactions: rowsOf(reacts), votes: rowsOf(votes), people: rowsOf(people) };
}

type MarkRow = { user_id: string; thread: string; read_at: string; delivered_at?: string | null; muted?: boolean; pinned?: boolean };

/** Read marks (mine: unread counts; theirs: blue ticks) and delivered marks (grey double ticks). */
async function keepMarks(list: MarkRow[]): Promise<void> {
  await db.seenBy.bulkPut(list.filter((r) => r.user_id !== myId).map(markOf));
  const mine = list.filter((r) => r.user_id === myId);
  if (!mine.length) return;
  const local = new Map((await db.chatReads.bulkGet(mine.map((m) => m.thread))).filter(Boolean).map((r) => [r!.thread, r!]));
  await db.chatReads.bulkPut(
    mine.map((m) => {
      const here = local.get(m.thread);
      // Never move a read mark back: this phone may have read further than the server knows yet.
      return { ...here, thread: m.thread, readAt: Math.max(Date.parse(m.read_at) || 0, here?.readAt ?? 0), muted: !!m.muted, pinned: !!m.pinned };
    }),
  );
}

const markOf = (r: Pick<MarkRow, "user_id" | "thread" | "read_at" | "delivered_at">) => {
  const readAt = Date.parse(r.read_at) || 0;
  return {
    id: `${r.thread}:${r.user_id}`,
    thread: r.thread,
    userId: r.user_id,
    readAt,
    // Read means delivered too.
    deliveredAt: Math.max(readAt, r.delivered_at ? Date.parse(r.delivered_at) || 0 : 0),
  };
};

let channel: RealtimeChannel | null = null;

/** Live updates while the app is open. Safe to call repeatedly. */
export function listenChat(): () => Promise<unknown> | void {
  const sb = getSupabase();
  if (!sb || channel) return () => {};
  channel = sb
    .channel("dockin-chat")
    .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, (payload) => {
      const row = payload.new as Row | undefined;
      if (row?.id) void putMsgs([toMsg(row)]);
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "thread_reads" }, (payload) => {
      const r = payload.new as Partial<MarkRow> | undefined;
      if (!r?.user_id || !r.thread || r.user_id === myId) return;
      void db.seenBy.put(markOf({ user_id: r.user_id, thread: r.thread, read_at: r.read_at ?? "", delivered_at: r.delivered_at }));
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "message_reactions" }, (payload) => {
      const r = (payload.new ?? payload.old) as { message_id?: string; user_id?: string; emoji?: string } | undefined;
      if (!r?.message_id || !r.user_id) return;
      const id = `${r.message_id}:${r.user_id}`;
      if (payload.eventType === "DELETE") void db.msgReactions.delete(id);
      else void db.msgReactions.put({ id, messageId: r.message_id, userId: r.user_id, emoji: r.emoji ?? "👍" });
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "poll_votes" }, (payload) => {
      const v = (payload.new ?? payload.old) as { message_id?: string; user_id?: string; choice?: number } | undefined;
      if (!v?.message_id || !v.user_id) return;
      const id = `${v.message_id}:${v.user_id}`;
      if (payload.eventType === "DELETE") void db.pollVotes.delete(id);
      else void db.pollVotes.put({ id, messageId: v.message_id, userId: v.user_id, choice: v.choice ?? 0 });
    })
    // Every (re)connect: catch up on whatever came while the line was down —
    // the live stream alone misses those.
    .subscribe((status) => {
      if (status === "SUBSCRIBED") void pullChat();
    });
  return () => {
    const ch = channel;
    channel = null;
    return ch ? sb.removeChannel(ch) : undefined;
  };
}

export async function clearChat(): Promise<void> {
  clearDrafts();
  await Promise.all([db.messages.clear(), db.chatReads.clear(), db.chatPeople.clear(), db.pollVotes.clear(), db.msgReactions.clear(), db.seenBy.clear()]);
  try {
    localStorage.removeItem(SINCE_KEY);
    localStorage.removeItem(OLDER_KEY);
  } catch {
    /* nothing to clear */
  }
  lastFull = 0; // the next person's first pull is a whole one
  setMe(null);
}
