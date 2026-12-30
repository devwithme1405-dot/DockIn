import { z } from "zod";
import { endpoint, wording } from "@/server/http";
import { isPushService } from "@/server/push/web";

const Body = z.object({ endpoint: z.string().max(1000).refine(isPushService), p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100), ua: z.string().default("").transform((s) => s.slice(0, 300)) });

/** Saves this browser's Web Push subscription for the signed-in student. */
export const POST = endpoint({ name: "webpush.subscribe", who: "student", say: wording.text, body: Body, limit: { times: 30, secs: 3600, here: true } }, async ({ me, sb, body }) => {
  const { error } = await sb.from("web_push_subs").upsert({ ...body, user_id: me }, { onConflict: "endpoint" });
  if (error) throw new Error(error.message);
  return { ok: true };
});
