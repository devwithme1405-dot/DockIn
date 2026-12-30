import { after } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { env } from "@/server/env";
import { endpoint, wording } from "@/server/http";
import { account, type Phone, phonesOf, sendToPhones, showsItself } from "@/server/push/fcm";
import { deliveryTicket } from "@/server/push/ticket";

/**
 * Sends push notifications for social events.
 *
 * The caller proves who they are with their Supabase access token; everything
 * else — who is told, and what — is worked out here from the database with the
 * service role, after checking the caller really authored the thing. So a
 * phone can ask "tell people about my message", never "send this text to X".
 *
 * Needs two server env vars on Vercel: FIREBASE_SERVICE_ACCOUNT (the service
 * account JSON) and SUPABASE_SERVICE_ROLE_KEY. Without them it answers 503 and
 * the app carries on.
 */

export const runtime = "nodejs";

const Event = z.discriminatedUnion("type", [
  z.object({ type: z.literal("test") }),
  z.object({ type: z.literal("message"), id: z.uuid() }),
  z.object({ type: z.literal("share"), id: z.uuid() }),
  z.object({ type: z.literal("friend"), to: z.uuid().optional(), code: z.string().max(20).optional() }).refine((e) => e.to || e.code),
]);
type Event = z.infer<typeof Event>;
type Note = { title: string; body: string; path: string; tag: string; nid?: string; thread?: string; at?: string };

/** Happened just now. Some stamps come from the phone's own clock, which can drift, hence the slack. */
const fresh = (ms: number, windowMs = 10 * 60_000) => Number.isFinite(ms) && Math.abs(Date.now() - ms) < windowMs;

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

async function nameOf(sb: SupabaseClient, id: string): Promise<string> {
  const { data } = await sb.from("profiles").select("name").eq("user_id", id).maybeSingle();
  return (data?.name as string | undefined)?.trim() || "Someone";
}

async function groupMembers(sb: SupabaseClient, groupId: string): Promise<string[]> {
  const { data } = await sb.from("group_members").select("user_id").eq("group_id", groupId);
  return (data ?? []).map((r) => r.user_id as string);
}

/** Who to tell and what to say, or null when the caller may not do this. */
async function plan(sb: SupabaseClient, me: string, e: Exclude<Event, { type: "test" }>): Promise<{ to: string[]; note: Note } | null> {
  const who = await nameOf(sb, me);

  if (e.type === "message") {
    const { data: m } = await sb.from("messages").select("thread,author,body,kind,data,created_at").eq("id", e.id).maybeSingle();
    if (!m || m.author !== me) return null;
    // Only a message just sent: replaying an old id must not ring everyone again.
    // (Ten minutes: a phone on a weak line may only get to ask a little later.)
    if (!fresh(Date.parse(String(m.created_at)), 10 * 60_000)) return null;
    const thread = m.thread as string;
    const d = (m.data ?? {}) as { title?: string; question?: string; name?: string; solution?: { title?: string } };
    const sol = m.kind === "file" && d.solution?.title ? String(d.solution.title).slice(0, 80) : null;
    const text = sol
      ? `📝 Sent the solution for "${sol}" — tap to put your name on it and submit`
      : m.kind === "task"
        ? `📌 ${d.title ?? "Task"}`
        : m.kind === "poll"
          ? `📊 Poll: ${d.question ?? ""}`
          : m.kind === "file"
            ? `📄 ${d.name ?? "Document"}`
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
        note: { title, body: clip(`${who}: ${text}`, 180), path, tag: thread, nid: e.id, thread, at: String(m.created_at) },
      };
    }
    const [, a, b] = thread.split(":");
    if (me !== a && me !== b) return null;
    return { to: [me === a ? b : a], note: { title: who, body: clip(text, 180), path, tag: thread, nid: e.id, thread, at: String(m.created_at) } };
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

let sweptAt = 0;
/** At most every ten minutes on this instance. Before snaps exist on the server it does nothing. */
async function sweepSnaps(sb: SupabaseClient): Promise<void> {
  if (Date.now() - sweptAt < 10 * 60_000) return;
  sweptAt = Date.now();
  try {
    const { data, error } = await sb.rpc("snap_sweep");
    if (!error && Array.isArray(data) && data.length) await sb.storage.from("snaps").remove(data as string[]);
  } catch {
    /* next time */
  }
}

/** What one phone gets. New app: the notification as data (shown by DockIn itself, with a receipt). Older app: a plain notification. */
function messageFor(p: Phone, note: Note): Record<string, unknown> {
  if (showsItself(p)) {
    const data: Record<string, string> = { kind: "note", title: note.title, body: note.body, path: note.path, tag: note.tag, nid: note.nid ?? note.tag };
    if (note.thread && note.at) Object.assign(data, { uid: p.user_id, thread: note.thread, at: note.at, sig: deliveryTicket(env.serviceKey()!, p.user_id, note.thread, note.at) });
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

const testNote = (me: string): Note => ({
  title: "DockIn notifications work ✓",
  body: "Messages, shared tasks and requests will show up like this.",
  path: "/settings",
  tag: "test",
  // A receipt too, so the test can tell whether this phone sends one back.
  nid: `test-${Date.now()}`,
  thread: `test:${me}`,
  at: new Date().toISOString(),
});

// Counted on this machine only: this runs for every message, and the database has its own limit on those (0038).
export const POST = endpoint({ name: "push", who: "student", say: wording.push, ready: () => !!account(), body: Event, maxBytes: 4096, limit: { times: 40, secs: 60, here: true } }, async ({ me, sb, body: event }) => {
  const p = event.type === "test" ? { to: [me], note: testNote(me) } : await plan(sb, me, event);
  if (!p?.to.length) return { ok: true, sent: 0 };
  if (event.type === "message") {
    // A snap may just have gone out: a good moment to delete the pictures nobody can open any more.
    after(() => sweepSnaps(sb));
    // People who muted this chat are not told about its messages.
    const { data: muted } = await sb.from("thread_reads").select("user_id").eq("thread", p.note.tag).eq("muted", true);
    const off = new Set((muted ?? []).map((r) => r.user_id as string));
    p.to = p.to.filter((u) => !off.has(u));
  }
  const phones = await phonesOf(sb, p.to);
  if (!phones.length) return { ok: true, sent: 0, tokens: 0 };
  const { sent, errors } = await sendToPhones(sb, account()!, phones.map((x) => ({ token: x.token, message: messageFor(x, p.note) })));
  return { ok: true, sent: sent.length, tokens: phones.length, instant: phones.filter(showsItself).length, errors: Object.keys(errors) };
});
