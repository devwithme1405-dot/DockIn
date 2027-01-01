import type { SupabaseClient } from "@supabase/supabase-js";
import { parseAvatar } from "@/lib/avatars";
import { env } from "../env";
import { account, type Phone, phonesOf, sendToPhones, showsItself } from "./fcm";
import { actionTicket, deliveryTicket } from "./ticket";
import { sendWebPush } from "./web";

/**
 * What a notification about a social event says, who gets it, and sending it:
 * to phones with the app (Firebase) and to browsers and iPhones (Web Push).
 *
 * What is said is always worked out here from the database. A phone can ask
 * "tell people about my message", never "send this text to X".
 */

export type SocialEvent = { type: "message"; id: string } | { type: "share"; id: string } | { type: "friend"; to?: string; code?: string };
export interface Note {
  title: string;
  body: string;
  path: string;
  tag: string;
  nid?: string;
  /** A chat message: its chat and when it was sent. Gets a receipt, and Reply and Mark as read. */
  thread?: string;
  at?: string;
  /** In a chat: who wrote it, their picture, and their words without the name in front. */
  who?: string;
  pic?: string;
  words?: string;
}

/** Happened just now. Some stamps come from the phone's own clock, which can drift, hence the slack. */
const fresh = (ms: number, windowMs = 10 * 60_000) => Number.isFinite(ms) && Math.abs(Date.now() - ms) < windowMs;

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

async function personOf(sb: SupabaseClient, id: string): Promise<{ name: string; pic?: string }> {
  const { data } = await sb.from("profiles").select("name,avatar").eq("user_id", id).maybeSingle();
  const name = (data?.name as string | undefined)?.trim() || "Someone";
  return { name, pic: parseAvatar((data?.avatar as string | null) ?? undefined, name).url };
}

/** A photo and a voice message say so; a document says its name. */
function fileWords(d: { name?: string; type?: string; secs?: number }, caption: string): string {
  if (d.type?.startsWith("image/")) return `📷 ${caption || "Photo"}`;
  if (d.type?.startsWith("audio/")) return `🎤 Voice message${d.secs ? ` (${Math.floor(d.secs / 60)}:${String(Math.round(d.secs) % 60).padStart(2, "0")})` : ""}`;
  return `📄 ${d.name ?? "Document"}`;
}

async function groupMembers(sb: SupabaseClient, groupId: string): Promise<string[]> {
  const { data } = await sb.from("group_members").select("user_id").eq("group_id", groupId);
  return (data ?? []).map((r) => r.user_id as string);
}

/** Who to tell and what to say, or null when the caller may not do this. */
export async function plan(sb: SupabaseClient, me: string, e: SocialEvent): Promise<{ to: string[]; note: Note } | null> {
  const { name: who, pic } = await personOf(sb, me);

  if (e.type === "message") {
    const { data: m } = await sb.from("messages").select("thread,author,body,kind,data,created_at").eq("id", e.id).maybeSingle();
    if (!m || m.author !== me) return null;
    // Only a message just sent: replaying an old id must not ring everyone again.
    // (Ten minutes: a phone on a weak line may only get to ask a little later.)
    if (!fresh(Date.parse(String(m.created_at)), 10 * 60_000)) return null;
    const thread = m.thread as string;
    const d = (m.data ?? {}) as { title?: string; question?: string; name?: string; type?: string; secs?: number; solution?: { title?: string } };
    const sol = m.kind === "file" && d.solution?.title ? String(d.solution.title).slice(0, 80) : null;
    const text = sol
      ? `📝 Sent the solution for "${sol}" — tap to put your name on it and submit`
      : m.kind === "task"
        ? `📌 ${d.title ?? "Task"}`
        : m.kind === "poll"
          ? `📊 Poll: ${d.question ?? ""}`
          : m.kind === "file"
            ? fileWords(d, m.body as string)
            : (m.body as string);
    const path = `/circle?chat=${encodeURIComponent(thread)}`;
    if (thread.startsWith("g:")) {
      const gid = thread.slice(2);
      const members = await groupMembers(sb, gid);
      if (!members.includes(me)) return null;
      const { data: g } = await sb.from("groups").select("name,emoji").eq("id", gid).maybeSingle();
      const title = `${g?.emoji ? `${g.emoji} ` : ""}${g?.name ?? "Group"}`;
      return {
        to: members.filter((u) => u !== me),
        note: { title, body: clip(`${who}: ${text}`, 180), path, tag: thread, nid: e.id, thread, at: String(m.created_at), who, pic, words: clip(text, 400) },
      };
    }
    const [, a, b] = thread.split(":");
    if (me !== a && me !== b) return null;
    return { to: [me === a ? b : a], note: { title: who, body: clip(text, 180), path, tag: thread, nid: e.id, thread, at: String(m.created_at), who, pic, words: clip(text, 400) } };
  }

  if (e.type === "share") {
    const { data: s } = await sb.from("shares").select("author,group_id,data,created_at").eq("id", e.id).maybeSingle();
    if (!s || s.author !== me) return null;
    if (!fresh(Number(s.created_at))) return null;
    const d = (s.data ?? {}) as { title?: string; kind?: string; dueDate?: string | null };
    let to: string[] = [];
    let where = "";
    if (s.group_id) {
      to = await groupMembers(sb, s.group_id as string);
      const { data: g } = await sb.from("groups").select("name").eq("id", s.group_id).maybeSingle();
      where = g?.name ? ` in ${g.name}` : "";
    } else {
      const { data: t } = await sb.from("share_targets").select("user_id").eq("share_id", e.id);
      to = (t ?? []).map((r) => r.user_id as string);
    }
    const due = d.dueDate ? ` · due ${d.dueDate.slice(8, 10)}/${d.dueDate.slice(5, 7)}` : "";
    return {
      to: to.filter((u) => u !== me),
      note: { title: `${who} added a ${d.kind ?? "task"}${where}`, body: clip(`${d.title ?? "New task"}${due}`, 180), path: "/circle?tab=work", tag: `share:${e.id}` },
    };
  }

  // A friend request (or the acceptance of one), by user id or by their code.
  let to = e.to ?? "";
  if (!to && e.code) {
    const { data: p } = await sb.from("profiles").select("user_id").eq("code", e.code.toUpperCase()).maybeSingle();
    to = (p?.user_id as string | undefined) ?? "";
  }
  if (!to || to === me) return null;
  const [x, y] = [me, to].sort();
  const { data: f } = await sb.from("friends").select("status,requested_by,updated_at").eq("a", x).eq("b", y).maybeSingle();
  if (!f) return null;
  if (!fresh(Number(f.updated_at))) return null;
  const accepted = f.status === "accepted";
  if (!accepted && f.requested_by !== me) return null;
  return {
    to: [to],
    note: accepted
      ? { title: `${who} is now your friend`, body: "Say hi 👋", path: "/circle", tag: `friend:${me}` }
      : { title: "Friend request", body: `${who} wants to add you on DockIn`, path: "/circle", tag: `friend:${me}` },
  };
}

/** What one phone gets. New app: the notification as data (shown by DockIn itself, with a receipt). Older app: a plain notification. */
export function messageFor(p: Phone, note: Note): Record<string, unknown> {
  if (showsItself(p)) {
    const data: Record<string, string> = { kind: "note", title: note.title, body: note.body, path: note.path, tag: note.tag, nid: note.nid ?? note.tag };
    if (note.thread && note.at) Object.assign(data, { uid: p.user_id, thread: note.thread, at: note.at, sig: deliveryTicket(env.serviceKey()!, p.user_id, note.thread, note.at) });
    // A chat message: who wrote it, and what lets this phone answer it without opening DockIn.
    if (note.who && note.thread && note.at)
      Object.assign(data, { who: note.who, words: note.words ?? note.body, ...(note.pic ? { pic: note.pic } : {}), act: actionTicket(env.serviceKey()!, p.user_id, note.thread, note.at) });
    return { data, android: { priority: "high", ttl: "86400s" } };
  }
  return {
    notification: { title: note.title, body: note.body },
    data: { path: note.path },
    android: {
      priority: "high",
      ttl: "86400s",
      notification: { channel_id: "social", tag: note.tag, icon: "ic_stat_dockin", color: "#7C3D1B", default_sound: true, notification_priority: "PRIORITY_HIGH", visibility: "PRIVATE" },
    },
  };
}

export interface Told {
  /** Phones Google took it for, and how many there were. */
  sent: number;
  tokens: number;
  instant: number;
  errors: string[];
}

/** Tells these people, on every phone and browser of theirs. Whoever muted the chat is left out. */
export async function tell(sb: SupabaseClient, people: string[], note: Note): Promise<Told> {
  let to = people;
  if (note.thread && note.who) {
    const { data: muted } = await sb.from("thread_reads").select("user_id").eq("thread", note.thread).eq("muted", true);
    const off = new Set((muted ?? []).map((r) => r.user_id as string));
    to = people.filter((u) => !off.has(u));
  }
  if (!to.length) return { sent: 0, tokens: 0, instant: 0, errors: [] };
  const secret = env.serviceKey()!;
  const [phones] = await Promise.all([
    phonesOf(sb, to),
    // A browser that is not reachable must not cost the phones their notification.
    sendWebPush(sb, to, (uid) => ({
      title: note.title,
      body: note.body,
      path: note.path,
      tag: note.tag,
      pic: note.pic,
      act: note.who && note.thread && note.at ? { uid, thread: note.thread, at: note.at, act: actionTicket(secret, uid, note.thread, note.at) } : undefined,
    })).catch(() => null),
  ]);
  const fb = account();
  if (!phones.length || !fb) return { sent: 0, tokens: phones.length, instant: 0, errors: [] };
  const { sent, errors } = await sendToPhones(sb, fb, phones.map((x) => ({ token: x.token, message: messageFor(x, note) })));
  return { sent: sent.length, tokens: phones.length, instant: phones.filter(showsItself).length, errors: Object.keys(errors) };
}
