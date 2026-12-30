import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod";
import { callerId, serviceDb } from "./db";
import { allow, allowHere } from "./limits";
import { logFailure } from "./log";

/**
 * The one way an API route is made. Before a route's own code runs, this has
 * settled who is calling, that the message is not too big, that it has the
 * right shape and that they are not doing it too often; and whatever goes wrong
 * inside, the answer never says more than it should.
 */

/** Thrown by a route's code to answer with this and nothing else. */
export class Refusal extends Error {
  constructor(
    readonly status: number,
    readonly body: Record<string, unknown>,
  ) {
    super(`refused ${status}`);
  }
}

/** How each family of routes words a failure; the app reads these. */
export type Wording = (status: number, code: string, text: string) => Record<string, unknown>;
export const wording = {
  /** { ok, error: "Sign in again." } */
  text: (_s, _c, text) => ({ ok: false, error: text }),
  /** { error: "sign_in" } */
  code: (_s, code) => ({ error: code }),
  /** { ok, code, message } */
  outcome: (s, code, text) => ({ ok: false, code: s === 429 ? "slow_down" : code === "bad_request" ? "bad_input" : "server", message: text }),
  /** { ok, reason } */
  push: (_s, code) => ({ ok: false, reason: code }),
} satisfies Record<string, Wording>;

interface Rules<T extends z.ZodType> {
  /** For the log and the limits, e.g. "camu.link". */
  name: string;
  who: "anyone" | "student";
  say: Wording;
  /** Whether what this needs is set up; asked before anything else. */
  ready?: () => boolean;
  /** The shape of the JSON body. Left out: the body is not read. */
  body?: T;
  /** Bigger than this is refused unread. 64 KB unless said otherwise. */
  maxBytes?: number;
  /** At most this often per person (per address for "anyone"). `here`: counted on this machine only. */
  limit?: { times: number; secs: number; here?: boolean };
}
export interface Call<B> {
  req: Request;
  /** The signed-in student; "" for "anyone". */
  me: string;
  sb: SupabaseClient;
  body: B;
}

/** The caller's address as the hosting saw it, not as the caller claims. */
export const addressOf = (req: Request) => req.headers.get("x-vercel-forwarded-for")?.split(",")[0].trim() || req.headers.get("x-real-ip") || "unknown";

/** The body as text, or null once it goes over `max`: a lying or missing length header does not help. */
async function readText(req: Request, max: number): Promise<string | null> {
  if (Number(req.headers.get("content-length") ?? 0) > max) return null;
  const reader = req.body?.getReader();
  if (!reader) return "";
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    parts.push(value);
  }
  return Buffer.concat(parts).toString("utf8");
}

export function endpoint<T extends z.ZodType = z.ZodUndefined>(rules: Rules<T>, run: (call: Call<z.infer<T>>) => Promise<Response | Record<string, unknown>>): (req: Request) => Promise<Response> {
  const { name, say } = rules;
  const no = (status: number, code: string, text: string) => Response.json(say(status, code, text), { status, headers: { "cache-control": "no-store" } });
  return async (req) => {
    let me = "";
    try {
      const sb = serviceDb();
      if (!sb || rules.ready?.() === false) return no(503, "not_configured", "This isn't set up on the server yet.");
      if (rules.who === "student") {
        const id = await callerId(req);
        if (!id) return no(401, "sign_in", "Sign in again.");
        me = id;
      }
      if (rules.limit) {
        const { times, secs, here } = rules.limit;
        const key = `${name}:${me || addressOf(req)}`;
        if (!(here ? allowHere(key, times, secs) : await allow(key, times, secs))) return no(429, "slow_down", "That was a lot at once. Try again in a little while.");
      }
      let body = undefined as z.infer<T>;
      if (rules.body) {
        const text = await readText(req, rules.maxBytes ?? 64 * 1024);
        if (text === null) return no(413, "too_long", "That is too big to send.");
        let json: unknown;
        try {
          json = JSON.parse(text || "{}");
        } catch {
          return no(400, "bad_request", "DockIn sent something the server could not read.");
        }
        const read = rules.body.safeParse(json);
        if (!read.success) return no(400, "bad_request", "Something in that was missing or not right.");
        body = read.data;
      }
      const out = await run({ req, me, sb, body });
      return out instanceof Response ? out : Response.json(out, { headers: { "cache-control": "no-store" } });
    } catch (e) {
      if (e instanceof Refusal) return Response.json(e.body, { status: e.status, headers: { "cache-control": "no-store" } });
      const id = logFailure(name, e, { user: me || null });
      return no(500, "server", `Something went wrong on DockIn's side (${id}).`);
    }
  };
}
