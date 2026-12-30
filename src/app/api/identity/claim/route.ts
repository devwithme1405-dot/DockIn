import { endpoint, Refusal, wording } from "@/server/http";
import { claim, ClaimBody, readClaim } from "@/server/identity";

/**
 * A signed-in student confirms who they are with what their own MyCamu sign-in
 * says (enrollment and MyCamu student id). Their username becomes the enrollment.
 */
export const runtime = "nodejs";

export const POST = endpoint({ name: "identity.claim", who: "student", say: wording.outcome, body: ClaimBody, maxBytes: 4096, limit: { times: 10, secs: 86_400 } }, async ({ me, sb, body }) => {
  const c = readClaim(body);
  if (!c) throw new Refusal(400, { ok: false, code: "bad_input", message: "MyCamu didn't give a valid enrollment number." });
  return { ...(await claim(sb, me, c)) };
});
