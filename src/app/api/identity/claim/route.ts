import { connectWith } from "@/server/camu/proof";
import { endpoint, Refusal, wording } from "@/server/http";
import { claim, ClaimBody, whoIn } from "@/server/identity";

/**
 * A signed-in student confirms who they are with what their own MyCamu sign-in
 * says (enrollment and MyCamu student id). Their username becomes the enrollment.
 */
export const runtime = "nodejs";

export const POST = endpoint({ name: "identity.claim", who: "student", say: wording.outcome, body: ClaimBody, maxBytes: 16_384, limit: { times: 10, secs: 86_400 } }, async ({ me, sb, body }) => {
  const who = whoIn(body);
  if (!who) throw new Refusal(400, { ok: false, code: "bad_input", message: body.ticket ? "That took too long. Sign in to MyCamu again." : "MyCamu didn't give a valid enrollment number." });
  const out = await claim(sb, me, who.claim, !!who.slip);
  if (out.ok && who.slip) await connectWith(sb, me, who.slip).catch(() => {});
  return { ...out };
});
