import { createHash } from "node:crypto";
import { z } from "zod";
import { CamuError } from "@/server/camu/client";
import { prove } from "@/server/camu/proof";
import { endpoint, Refusal, wording } from "@/server/http";
import { allow } from "@/server/limits";
import { vaultReady } from "@/server/vault";

/**
 * iPhone and the browser: "who does MyCamu say I am?" The student types their
 * MyCamu login here; the answer is a locked slip for sign-up or confirming
 * (see server/camu/proof). Nobody is signed in yet, so tries are few per MyCamu
 * login: DockIn must be no way to guess somebody's password.
 */
export const runtime = "nodejs";

const Body = z.object({ email: z.string().trim().min(1).max(200), password: z.string().min(1).max(200) });

export const POST = endpoint({ name: "identity.camu", who: "anyone", say: wording.outcome, ready: vaultReady, body: Body, maxBytes: 4096, limit: { times: 200, secs: 3600 } }, async ({ body: { email, password } }) => {
  const login = createHash("sha256").update(email.toLowerCase()).digest("hex").slice(0, 24);
  if (!(await allow(`identity.camu:${login}`, 8, 3600))) throw new Refusal(429, { ok: false, code: "slow_down", message: "Too many tries with this MyCamu login. Wait an hour and try again." });
  try {
    const who = await prove(email, password);
    if (!who) throw new Refusal(422, { ok: false, code: "no_enrollment", message: "MyCamu let you in but didn't say your enrollment number. The DockIn team has been told." });
    return { ok: true, ...who };
  } catch (e) {
    if (!(e instanceof CamuError)) throw e;
    throw new Refusal(e.kind === "credentials" ? 400 : 502, { ok: false, code: e.kind, message: e.message });
  }
});
