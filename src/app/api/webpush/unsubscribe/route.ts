import { z } from "zod";
import { endpoint, wording } from "@/server/http";

/** Forgets a Web Push subscription of the signed-in student. */
export const POST = endpoint({ name: "webpush.unsubscribe", who: "student", say: wording.text, body: z.object({ endpoint: z.string().max(1000).optional() }) }, async ({ me, sb, body }) => {
  if (body.endpoint) await sb.from("web_push_subs").delete().eq("endpoint", body.endpoint).eq("user_id", me);
  return { ok: true };
});
