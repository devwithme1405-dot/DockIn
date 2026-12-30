import { connectWith } from "@/server/camu/proof";
import { endpoint, Refusal, wording } from "@/server/http";
import { ClaimBody, signup, whoIn } from "@/server/identity";
import { allow } from "@/server/limits";

/**
 * A new DockIn account from a MyCamu sign-in: username = enrollment number,
 * password chosen by the student. Nobody is signed in yet, so it is counted by
 * address (a whole hostel shares one, hence the room) and by enrollment.
 */
export const runtime = "nodejs";

export const POST = endpoint({ name: "identity.signup", who: "anyone", say: wording.outcome, body: ClaimBody, maxBytes: 16_384, limit: { times: 400, secs: 3600 } }, async ({ sb, body }) => {
  const who = whoIn(body);
  if (!who) throw new Refusal(400, { ok: false, code: "bad_input", message: body.ticket ? "That took too long. Sign in to MyCamu again." : "MyCamu didn't give a valid enrollment number." });
  const { claim, slip } = who;
  if (!(await allow(`identity.signup:${claim.enrollment}`, 8, 86_400))) throw new Refusal(429, { ok: false, code: "slow_down", message: "Too many tries for this enrollment today. Try again tomorrow." });
  // The account is made either way; MyCamu not being connected yet is one tap on Today.
  return { ...(await signup(sb, claim, body.password, body.notMine, !!slip, (user) => (slip ? connectWith(sb, user, slip).catch(() => {}) : Promise.resolve()))) };
});
