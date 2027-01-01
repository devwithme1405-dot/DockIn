import { timingSafeEqual } from "node:crypto";
import { after } from "next/server";
import { z } from "zod";
import { env } from "@/server/env";
import { endpoint, Refusal, wording } from "@/server/http";
import { allow } from "@/server/limits";
import { plan, tell } from "@/server/push/notes";
import { actionTicket } from "@/server/push/ticket";

/**
 * Reply and Mark as read, straight from a chat notification. DockIn is closed
 * then, so nobody is signed in: the ticket that came with the notification says
 * who this is, for that one chat (server/push/ticket.ts). Everything a message
 * sent from the app has to pass holds here too: a friend who was removed or
 * blocked, a group that was left and a suspended account are all refused.
 */
export const runtime = "nodejs";

const Who = { uid: z.uuid(), thread: z.string().min(1).max(120), at: z.string().max(40), act: z.string().max(100) };
const Body = z.discriminatedUnion("do", [
  z.object({ do: z.literal("read"), ...Who }),
  // The phone makes the id, so a reply tried again is never sent twice.
  z.object({ do: z.literal("reply"), ...Who, id: z.uuid(), text: z.string().trim().min(1).max(4000) }),
]);

const GOOD_FOR = 3 * 86400_000;

export const POST = endpoint({ name: "push.act", who: "anyone", say: wording.push, body: Body, maxBytes: 20_000 }, async ({ sb, body: b }) => {
  const want = Buffer.from(actionTicket(env.serviceKey()!, b.uid, b.thread, b.at));
  const got = Buffer.from(b.act);
  if (want.length !== got.length || !timingSafeEqual(want, got)) throw new Refusal(403, { ok: false, reason: "ticket" });
  const when = Date.parse(b.at);
  if (!Number.isFinite(when) || Date.now() - when > GOOD_FOR) throw new Refusal(410, { ok: false, reason: "old" });

  /** Read up to here, never back. */
  const read = async (upTo: string) => {
    const { data, error } = await sb.from("thread_reads").select("read_at").eq("user_id", b.uid).eq("thread", b.thread).maybeSingle();
    if (error) throw new Error(error.message);
    if (data && Date.parse(data.read_at as string) >= Date.parse(upTo)) return;
    const { error: e } = await sb.from("thread_reads").upsert({ user_id: b.uid, thread: b.thread, read_at: upTo });
    if (e) throw new Error(e.message);
  };
  if (b.do === "read") {
    await read(b.at);
    return { ok: true };
  }

  if (!(await allow(`push.act:${b.uid}`, 30, 60))) throw new Refusal(429, { ok: false, reason: "slow_down" });
  const [may, banned] = await Promise.all([sb.rpc("can_use_thread", { t: b.thread, uid: b.uid }), sb.rpc("is_banned", { uid: b.uid })]);
  if (may.error || banned.error) throw new Error((may.error ?? banned.error)!.message);
  if (!may.data || banned.data) throw new Refusal(403, { ok: false, reason: "not_allowed" });
  const { data: made, error } = await sb
    .from("messages")
    .upsert({ id: b.id, thread: b.thread, author: b.uid, body: b.text, kind: "text" }, { onConflict: "id", ignoreDuplicates: true })
    .select("id,created_at");
  if (error) throw new Error(error.message);
  const row = made?.[0];
  // Nothing made: this is the same reply again, and everybody has been told.
  if (!row) return { ok: true, again: true };
  await read(String(row.created_at));
  after(async () => {
    const p = await plan(sb, b.uid, { type: "message", id: b.id });
    if (p) await tell(sb, p.to, p.note);
  });
  return { ok: true };
});
