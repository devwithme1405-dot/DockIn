/**
 * Shared plumbing for the /api/lms/* routes: who's calling (the signed-in DockIn
 * user), and turning an LMS result or error into a clean JSON response.
 * Server-only.
 */

import { callerId } from "../identityServer";
import { LmsError, type LmsErrorKind } from "./client";
import { lmsConfigured } from "./store";

const STATUS: Record<LmsErrorKind, number> = {
  credentials: 400, // not linked / can't read saved login → app shows Connect LMS
  auth: 400, // wrong username/password at link time
  webonly: 409, // this LMS login only works through the Android app
  expired: 440, // our own: "reconnect the LMS"
  network: 502,
  lms: 502,
};

export function ok(data: unknown): Response {
  return Response.json({ ok: true, data }, { status: 200 });
}

export async function run(req: Request, fn: (userId: string) => Promise<unknown>): Promise<Response> {
  if (!lmsConfigured()) return Response.json({ ok: false, error: "The LMS isn't set up on the server yet." }, { status: 503 });
  const userId = await callerId(req);
  if (!userId) return Response.json({ ok: false, error: "Sign in again." }, { status: 401 });
  try {
    return ok(await fn(userId));
  } catch (e) {
    if (e instanceof LmsError) {
      const needsLink = e.kind === "credentials" && /connect|link/i.test(e.message);
      const webOnly = e.kind === "webonly";
      return Response.json({ ok: false, error: e.message, kind: e.kind, needsLink, webOnly }, { status: STATUS[e.kind] });
    }
    return Response.json({ ok: false, error: (e as Error).message || "Something went wrong." }, { status: 500 });
  }
}

export async function body<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    return {} as T;
  }
}
