import { after } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { endpoint, wording } from "@/server/http";
import { account } from "@/server/push/fcm";
import { type Note, plan, tell } from "@/server/push/notes";

/**
 * Sends push notifications for social events.
 *
 * The caller proves who they are with their Supabase access token; everything
 * else — who is told, and what — is worked out from the database with the
 * service role (server/push/notes.ts), after checking the caller really authored the thing. So a
 * phone can ask "tell people about my message", never "send this text to X".
 *
 * Needs two server env vars on Vercel: FIREBASE_SERVICE_ACCOUNT (the service
 * account JSON) and SUPABASE_SERVICE_ROLE_KEY. Without them it answers 503 and
 * the app carries on.
 */

export const runtime = "nodejs";

const Event = z.discriminatedUnion("type", [
  z.object({ type: z.literal("test") }),
  z.object({ type: z.literal("message"), id: z.uuid() }),
  z.object({ type: z.literal("share"), id: z.uuid() }),
  z.object({ type: z.literal("friend"), to: z.uuid().optional(), code: z.string().max(20).optional() }).refine((e) => e.to || e.code),
]);
let sweptAt = 0;
/** At most every ten minutes on this instance. Before snaps exist on the server it does nothing. */
async function sweepSnaps(sb: SupabaseClient): Promise<void> {
  if (Date.now() - sweptAt < 10 * 60_000) return;
  sweptAt = Date.now();
  try {
    const { data, error } = await sb.rpc("snap_sweep");
    if (!error && Array.isArray(data) && data.length) await sb.storage.from("snaps").remove(data as string[]);
  } catch {
    /* next time */
  }
}

const testNote = (me: string): Note => ({
  title: "DockIn notifications work ✓",
  body: "Messages, shared tasks and requests will show up like this.",
  path: "/settings",
  tag: "test",
  // A receipt too, so the test can tell whether this phone sends one back.
  nid: `test-${Date.now()}`,
  thread: `test:${me}`,
  at: new Date().toISOString(),
});

// Counted on this machine only: this runs for every message, and the database has its own limit on those (0038).
export const POST = endpoint({ name: "push", who: "student", say: wording.push, ready: () => !!account(), body: Event, maxBytes: 4096, limit: { times: 40, secs: 60, here: true } }, async ({ me, sb, body: event }) => {
  const p = event.type === "test" ? { to: [me], note: testNote(me) } : await plan(sb, me, event);
  if (!p?.to.length) return { ok: true, sent: 0 };
  // A snap may just have gone out: a good moment to delete the pictures nobody can open any more.
  if (event.type === "message") after(() => sweepSnaps(sb));
  return { ok: true, ...(await tell(sb, p.to, p.note)) };
});
