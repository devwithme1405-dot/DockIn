import { endpoint, Refusal, wording } from "@/server/http";
import { ClaimBody, readClaim, signup } from "@/server/identity";
import { allow } from "@/server/limits";

/**
 * A new DockIn account from a MyCamu sign-in: username = enrollment number,
 * password chosen by the student. Nobody is signed in yet, so it is counted by
 * address (a whole hostel shares one, hence the room) and by enrollment.
 */
export const runtime = "nodejs";

export const POST = endpoint({ name: "identity.signup", who: "anyone", say: wording.outcome, body: ClaimBody, maxBytes: 4096, limit: { times: 400, secs: 3600 } }, async ({ sb, body }) => {
  const c = readClaim(body);
  if (!c) throw new Refusal(400, { ok: false, code: "bad_input", message: "MyCamu didn't give a valid enrollment number." });
  if (!(await allow(`identity.signup:${c.enrollment}`, 8, 86_400))) throw new Refusal(429, { ok: false, code: "slow_down", message: "Too many tries for this enrollment today. Try again tomorrow." });
  return { ...(await signup(sb, c, body.password, body.notMine)) };
});
