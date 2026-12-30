import type { z } from "zod";
import { type Call, endpoint, Refusal, wording } from "../http";
import { vaultReady } from "../vault";
import { CamuError, type CamuSession } from "./client";
import { withCamu } from "./session";

/** The /api/camu/* routes: a signed-in student, and MyCamu's own refusals in words the app knows. */

const STATUS: Record<CamuError["kind"], number> = {
  credentials: 400,
  expired: 440, // our own: "reconnect MyCamu"
  network: 502,
  camu: 502,
};
interface Options<T extends z.ZodType> {
  body?: T;
  /** Bigger than this is refused unread (64 KB unless said). */
  maxBytes?: number;
  /** How often one student may do it in an hour. */
  perHour?: number;
}

export function camuEndpoint<T extends z.ZodType = z.ZodUndefined>(name: string, options: Options<T>, fn: (call: Call<z.infer<T>>) => Promise<unknown>) {
  return endpoint({ name: `camu.${name}`, who: "student", say: wording.text, ready: vaultReady, body: options.body, maxBytes: options.maxBytes, limit: options.perHour ? { times: options.perHour, secs: 3600 } : { times: 120, secs: 600, here: true } }, async (call) => {
    try {
      return { ok: true, data: (await fn(call)) ?? null };
    } catch (e) {
      if (!(e instanceof CamuError)) throw e;
      throw new Refusal(STATUS[e.kind], { ok: false, error: e.message, kind: e.kind, needsLink: e.kind === "credentials" && /connect|link/i.test(e.message) });
    }
  });
}

/** The same, with the student's live MyCamu session in hand. */
export const camuSession = <T extends z.ZodType = z.ZodUndefined>(name: string, options: Options<T>, fn: (s: CamuSession, call: Call<z.infer<T>>) => Promise<unknown>) =>
  camuEndpoint(name, options, (call) => withCamu(call.me, (s) => fn(s, call)));
