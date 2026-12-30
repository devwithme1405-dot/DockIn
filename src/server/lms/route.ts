import type { z } from "zod";
import { type Call, endpoint, Refusal, wording } from "../http";
import { vaultReady } from "../vault";
import { LmsError, type LmsErrorKind } from "./client";

/** The /api/lms/* routes: a signed-in student, and the LMS's own refusals in words the app knows. */

const STATUS: Record<LmsErrorKind, number> = {
  credentials: 400, // not linked / can't read saved login: the app shows Connect LMS
  auth: 400, // wrong username or password at link time
  webonly: 409, // this LMS login only works through the Android app
  expired: 440, // our own: "reconnect the LMS"
  network: 502,
  lms: 502,
};

export function lmsEndpoint<T extends z.ZodType = z.ZodUndefined>(name: string, options: { body?: T; perHour?: number }, fn: (call: Call<z.infer<T>>) => Promise<unknown>) {
  return endpoint({ name: `lms.${name}`, who: "student", say: wording.text, ready: vaultReady, body: options.body, limit: options.perHour ? { times: options.perHour, secs: 3600 } : { times: 120, secs: 600, here: true } }, async (call) => {
    try {
      return { ok: true, data: (await fn(call)) ?? null };
    } catch (e) {
      if (!(e instanceof LmsError)) throw e;
      throw new Refusal(STATUS[e.kind], { ok: false, error: e.message, kind: e.kind, needsLink: e.kind === "credentials" && /connect|link/i.test(e.message), webOnly: e.kind === "webonly" });
    }
  });
}
