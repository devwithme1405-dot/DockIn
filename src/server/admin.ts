import type { SupabaseClient } from "@supabase/supabase-js";
import { callerId, serviceDb } from "./db";
import { env } from "./env";
import { account, allRows, type Phone, phonesOf, sendToPhones, showsItself } from "./push/fcm";
import { deliveryTicket } from "./push/ticket";

/**
 * Server side of DockIn Admin: who is calling (only admins pass), who a
 * notification is for, and sending it. Uses the service role, so every route
 * checks the caller against public.admins first. Server-only.
 */

export interface Caller {
  sb: SupabaseClient;
  me: string;
  role: "owner" | "moderator";
}

/** The admin making this request, or the Response to send back instead. */
export async function adminCaller(req: Request): Promise<Caller | Response> {
  const sb = serviceDb();
  if (!sb) return Response.json({ error: "Admin isn't set up on the server (Supabase service key missing)." }, { status: 503 });
  const me = await callerId(req);
  if (!me) return Response.json({ error: "Sign in" }, { status: 401 });
  const { data: row } = await sb.from("admins").select("role").eq("user_id", me).maybeSingle();
  if (!row) return Response.json({ error: "Not an admin" }, { status: 403 });
  return { sb, me, role: row.role as Caller["role"] };
}

export async function audit(c: Caller, action: string, target: string | null, detail: unknown) {
  await c.sb.from("admin_audit").insert({ admin: c.me, action, target, detail });
}

/** Who a notification goes to. */
export type Audience =
  | { kind: "all" }
  | { kind: "android" }
  | { kind: "inactive"; days: number }
  | { kind: "active"; days: number }
  | { kind: "no_camu" }
  | { kind: "version_below"; version: string }
  | { kind: "outdated" }
  | { kind: "preview" }
  | { kind: "unverified" }
  | { kind: "branch"; value: string }
  | { kind: "year"; value: number }
  | { kind: "users"; ids: string[] }
  | { kind: "user"; userId: string }
  | { kind: "me" };

const AUDIENCE_KINDS = new Set<Audience["kind"]>([
  "all", "android", "inactive", "active", "no_camu", "version_below", "outdated", "preview", "unverified", "branch", "year", "users", "user", "me",
]);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Checks and tidies an audience from the browser; null if it isn't one. */
export function cleanAudience(a: unknown): Audience | null {
  const o = (a ?? {}) as Record<string, unknown>;
  const kind = o.kind as Audience["kind"];
  if (!AUDIENCE_KINDS.has(kind)) return null;
  const days = Math.min(365, Math.max(1, Math.round(Number(o.days) || 7)));
  switch (kind) {
    case "active":
    case "inactive":
      return { kind, days };
    case "version_below":
      return typeof o.version === "string" && /^[0-9][0-9a-z.-]{0,29}$/i.test(o.version) ? { kind, version: o.version } : null;
    case "branch":
      return typeof o.value === "string" && o.value.trim() ? { kind, value: o.value.trim().slice(0, 40) } : null;
    case "year": {
      const y = Math.round(Number(o.value));
      return y >= 1 && y <= 5 ? { kind, value: y } : null;
    }
    case "users": {
      const ids = Array.isArray(o.ids) ? [...new Set(o.ids.filter((x): x is string => typeof x === "string" && UUID.test(x)))].slice(0, 2000) : [];
      return ids.length ? { kind, ids } : null;
    }
    case "user":
      return typeof o.userId === "string" && UUID.test(o.userId) ? { kind, userId: o.userId } : null;
    default:
      return { kind } as Audience;
  }
}

/** "2.0.57" → [2,0,57]; "3.0-preview.4" → [3,0,0,4]. Non-numbers count as 0. Same rule as the database's version_key. */
export function versionParts(v: string): number[] {
  return v.split(/[.-]/).map((x) => Number(x.replace(/\D/g, "")) || 0);
}

function compareVersions(a: string, b: string): number {
  const x = versionParts(a);
  const y = versionParts(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d) return d < 0 ? -1 : 1;
  }
  return 0;
}

export function olderThan(v: string | null | undefined, than: string): boolean {
  if (!v || v === "web") return false;
  return compareVersions(v, than) < 0;
}

type Seen = { user_id: string; last_seen: string; platform: string | null; app_version: string | null; channel: string | null; camu: boolean | null };

/** The people (user ids) an audience means, or null for "everyone with a phone". */
export async function audienceIds(c: Caller, a: Audience): Promise<string[] | null> {
  const seen = () =>
    allRows<Seen>((f, t) => c.sb.from("user_seen").select("user_id,last_seen,platform,app_version,channel,camu").range(f, t));
  const ago = (d: number) => Date.now() - d * 86_400_000;
  switch (a.kind) {
    case "all":
      return null;
    case "me":
      return [c.me];
    case "user":
      return [a.userId];
    case "users":
      return a.ids;
    case "android":
      return (await seen()).filter((s) => s.platform === "android").map((s) => s.user_id);
    case "preview":
      return (await seen()).filter((s) => s.channel === "preview").map((s) => s.user_id);
    case "no_camu":
      return (await seen()).filter((s) => !s.camu).map((s) => s.user_id);
    case "inactive":
      return (await seen()).filter((s) => Date.parse(s.last_seen) < ago(a.days)).map((s) => s.user_id);
    case "active":
      return (await seen()).filter((s) => Date.parse(s.last_seen) >= ago(a.days)).map((s) => s.user_id);
    case "version_below":
      return (await seen()).filter((s) => olderThan(s.app_version, a.version)).map((s) => s.user_id);
    case "outdated": {
      const rows = (await seen()).filter((s) => s.platform === "android" && s.channel !== "preview" && s.app_version);
      const latest = rows.reduce<string | null>((m, s) => (m === null || compareVersions(s.app_version!, m) > 0 ? s.app_version! : m), null);
      return latest ? rows.filter((s) => compareVersions(s.app_version!, latest) < 0).map((s) => s.user_id) : [];
    }
    case "unverified": {
      const [verified, people, phones] = await Promise.all([
        allRows<{ user_id: string }>((f, t) => c.sb.from("identities").select("user_id").range(f, t)),
        seen(),
        allRows<{ user_id: string }>((f, t) => c.sb.from("push_tokens").select("user_id").range(f, t)),
      ]);
      const ok = new Set(verified.map((r) => r.user_id));
      return [...new Set([...people.map((r) => r.user_id), ...phones.map((r) => r.user_id)])].filter((u) => !ok.has(u));
    }
    case "branch": {
      const rows = await allRows<{ user_id: string }>((f, t) => c.sb.from("profiles").select("user_id").ilike("branch", `%${a.value.replace(/[%_]/g, "")}%`).range(f, t));
      return rows.map((r) => r.user_id);
    }
    case "year": {
      const rows = await allRows<{ user_id: string }>((f, t) => c.sb.from("profiles").select("user_id").eq("year", a.value).range(f, t));
      return rows.map((r) => r.user_id);
    }
  }
}

export const tokensFor = (c: Caller, ids: string[] | null): Promise<Phone[]> =>
  ids === null ? allRows<Phone>((f, t) => c.sb.from("push_tokens").select("token,user_id,caps").range(f, t)) : phonesOf(c.sb, ids);

/** The path the notification opens, tagged so the app reports the open. */
function withOpenTag(path: string, id: string): string {
  const u = new globalThis.URL(path, "https://x.invalid");
  u.searchParams.set("n", id);
  return u.pathname + u.search;
}

/**
 * One FCM message for one phone. A phone on the current app (caps "data1")
 * gets the notification as data: DockIn shows it itself — open, in the
 * background or closed alike — and sends back a signed receipt the moment it
 * lands (/api/delivered), which is how the dashboard knows it really arrived.
 * Older apps get a plain notification (Android shows it; no receipt).
 */
function broadcastMessage(p: Phone, n: { title: string; body: string; path: string; id: string; at: string }) {
  const open = withOpenTag(n.path, n.id);
  const secret = env.serviceKey();
  if (showsItself(p) && secret) {
    const thread = `bc:${n.id}`;
    return {
      data: {
        kind: "note",
        title: n.title,
        body: n.body,
        path: open,
        tag: `dockin-news-${n.id}`,
        nid: `bc-${n.id}`,
        uid: p.user_id,
        thread,
        at: n.at,
        sig: deliveryTicket(secret, p.user_id, thread, n.at),
      },
      android: { priority: "high", ttl: "172800s" },
    };
  }
  return {
    notification: { title: n.title, body: n.body },
    data: { path: open, kind: "broadcast", id: n.id },
    android: {
      priority: "high",
      ttl: "172800s",
      notification: { channel_id: "updates", tag: `dockin-news-${n.id}`, icon: "ic_stat_dockin", color: "#7C3D1B", default_sound: true },
    },
  };
}

/** Send one notification to these phones. Google's busy / internal errors are retried; dead tokens are removed. */
export async function sendNotice(
  c: Caller,
  phones: Phone[],
  n: { title: string; body: string; path: string; id: string },
): Promise<{ sent: number; failed: number; instant: number; errors: Record<string, number> }> {
  const fb = account();
  if (!fb) throw new Error("Push isn't set up on the server (FIREBASE_SERVICE_ACCOUNT missing).");
  const at = new Date().toISOString();
  const unique = [...new Map(phones.map((p) => [p.token, p])).values()];
  const { sent, errors } = await sendToPhones(c.sb, fb, unique.map((p) => ({ token: p.token, message: broadcastMessage(p, { ...n, at }) })));
  const took = new Set(sent);
  return { sent: sent.length, failed: unique.length - sent.length, instant: unique.filter((p) => took.has(p.token) && showsItself(p)).length, errors };
}
