import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { env } from "@/server/env";
import { endpoint, Refusal, wording } from "@/server/http";
import { deliveryTicket } from "@/server/push/ticket";

/**
 * "This phone got the message": sent by DockIn's notification service the
 * moment a chat push lands, so the sender sees two ticks. The receipt was signed
 * by /api/push for exactly this person and thread, so nobody can mark anything
 * else delivered. The phone may not be signed in just then; the signature is
 * what counts.
 */
export const runtime = "nodejs";

const Body = z.object({ uid: z.uuid(), thread: z.string().min(1).max(120), at: z.string().max(40), sig: z.string().max(100) });
const NEWS = /^bc:([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/;

export const POST = endpoint({ name: "delivered", who: "anyone", say: wording.push, body: Body, maxBytes: 4096 }, async ({ sb, body: { uid, thread, at, sig } }) => {
  const want = Buffer.from(deliveryTicket(env.serviceKey()!, uid, thread, at));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) throw new Refusal(403, { ok: false });
  const when = Date.parse(at);
  // A receipt older than two days is not news.
  if (!Number.isFinite(when) || Date.now() - when > 2 * 86400_000) return { ok: true, stale: true };
  const p_at = new Date(when).toISOString();
  const news = NEWS.exec(thread)?.[1];
  const { error } = news ? await sb.rpc("broadcast_delivered_for", { p_broadcast: news, p_user: uid, p_at }) : await sb.rpc("mark_delivered_for", { p_user: uid, p_thread: thread, p_at });
  if (error) throw new Error(error.message);
  return { ok: true };
});
