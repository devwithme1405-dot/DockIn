/**
 * Server side of Web Push (iPhone / browser PWA notifications). Sits ALONGSIDE
 * the Android FCM path — it never touches it. If VAPID isn't configured it's a
 * no-op, so nothing breaks when the keys aren't set yet. Server-only.
 */

import webpush from "web-push";
import type { SupabaseClient } from "@supabase/supabase-js";
import { env } from "../env";

let ready = false;
function configured(): boolean {
  const v = env.vapid();
  if (!v) return false;
  if (ready) return true;
  try {
    webpush.setVapidDetails(v.subject, v.publicKey, v.privateKey);
    return (ready = true);
  } catch {
    return false;
  }
}
export const webPushConfigured = () => !!env.vapid();

/**
 * The browsers' own push services. The address comes from the browser, and this
 * server then calls it: anything else would let a caller point the server at a
 * machine of their choosing.
 */
const SERVICES = [/^fcm\.googleapis\.com$/, /^(updates|autopush)\.(push|stage)\.(services\.)?mozilla\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)notify\.windows\.com$/, /^web\.push\.apple\.com$/, /(^|\.)push\.apple\.com$/, /^jmt17\.google\.com$/];
export function isPushService(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    return u.protocol === "https:" && !u.port && !u.username && SERVICES.some((s) => s.test(u.hostname));
  } catch {
    return false;
  }
}

export interface WebPushPayload {
  title: string;
  body: string;
  path?: string;
  tag?: string;
  /** Broadcast id, for open-tracking (?n=) — matches the FCM path. */
  id?: string;
  /** The sender's picture. */
  pic?: string;
  /** A chat message: what lets the browser mark it read from the notification (see ticket.ts). */
  act?: { uid: string; thread: string; at: string; act: string };
}

interface Sub {
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

/**
 * Sends one payload to every web subscription of the given users (null = all).
 * Drops subscriptions the push service reports as gone (404/410). Returns how
 * many pushes the service accepted.
 */
export async function sendWebPush(sb: SupabaseClient, userIds: string[] | null, payload: WebPushPayload | ((uid: string) => WebPushPayload)): Promise<{ sent: number; failed: number; subs: number }> {
  if (!configured()) return { sent: 0, failed: 0, subs: 0 };

  const subs: Sub[] = [];
  if (userIds === null) {
    for (let done = false, from = 0; !done; from += 1000) {
      const { data } = await sb.from("web_push_subs").select("user_id,endpoint,p256dh,auth").range(from, from + 999);
      if (data) subs.push(...(data as Sub[]));
      done = !data || data.length < 1000;
    }
  } else if (userIds.length) {
    for (let i = 0; i < userIds.length; i += 200) {
      const { data } = await sb.from("web_push_subs").select("user_id,endpoint,p256dh,auth").in("user_id", userIds.slice(i, i + 200));
      if (data) subs.push(...(data as Sub[]));
    }
  }
  if (!subs.length) return { sent: 0, failed: 0, subs: 0 };

  const dataFor = (uid: string) => {
    const p = typeof payload === "function" ? payload(uid) : payload;
    return JSON.stringify({ ...p, path: p.path ?? "/" });
  };
  let sent = 0;
  let failed = 0;
  const dead: string[] = [];
  const pool = 30;
  for (let i = 0; i < subs.length; i += pool) {
    await Promise.all(
      subs.slice(i, i + pool).filter((s) => isPushService(s.endpoint)).map(async (s) => {
        try {
          // urgency "high" matters on iOS: "normal" pushes get held/batched and
          // arrive late or not at all — exactly the "notifications aren't coming
          // through" complaint. High delivers them promptly.
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, dataFor(s.user_id), { TTL: 60 * 60 * 24, urgency: "high" });
          sent++;
        } catch (e) {
          failed++;
          const code = (e as { statusCode?: number }).statusCode;
          if (code === 404 || code === 410) dead.push(s.endpoint);
        }
      }),
    );
  }
  if (dead.length) {
    for (let i = 0; i < dead.length; i += 200) await sb.from("web_push_subs").delete().in("endpoint", dead.slice(i, i + 200));
  }
  return { sent, failed, subs: subs.length };
}
