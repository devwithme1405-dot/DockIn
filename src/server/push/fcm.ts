import { createSign } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { env } from "../env";

/**
 * Firebase Cloud Messaging from the server: the service account (env
 * FIREBASE_SERVICE_ACCOUNT) and the short-lived Google token FCM wants.
 * One sender for everything that rings a phone: chats, news, updates.
 */

interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

export function account(): ServiceAccount | null {
  try {
    const raw = env.firebaseAccount();
    if (!raw) return null;
    const a = JSON.parse(raw) as ServiceAccount;
    return a.project_id && a.client_email && a.private_key ? a : null;
  } catch {
    return null;
  }
}

const b64url = (s: string | Buffer) => Buffer.from(s).toString("base64url");

let cached: { token: string; until: number } | null = null;

/** A short-lived Google OAuth token for FCM, signed with the service account. */
export async function googleToken(a: ServiceAccount): Promise<string> {
  if (cached && cached.until > Date.now() + 60_000) return cached.token;
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64url(
    JSON.stringify({
      iss: a.client_email,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    }),
  );
  const signer = createSign("RSA-SHA256");
  signer.update(`${head}.${claim}`);
  const jwt = `${head}.${claim}.${b64url(signer.sign(a.private_key.replace(/\\n/g, "\n")))}`;
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: jwt }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`google token ${res.status}`);
  const j = (await res.json()) as { access_token: string; expires_in: number };
  cached = { token: j.access_token, until: Date.now() + j.expires_in * 1000 };
  return j.access_token;
}

/** Runs `fn` over `items`, at most `n` at a time. */
async function pool<T>(items: T[], n: number, fn: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (next < items.length) await fn(items[next++]);
    }),
  );
}

export interface Outgoing {
  token: string;
  /** FCM's own message, without the token. */
  message: Record<string, unknown>;
}
export interface Sent {
  /** The tokens Google took. */
  sent: string[];
  errors: Record<string, number>;
}

/**
 * Sends each message to its phone. Google's own hiccups (busy, internal error)
 * are tried again, so a notification is not lost to one; phones Google says are
 * gone are forgotten, and only those: a bad message must never wipe good tokens.
 */
export async function sendToPhones(sb: SupabaseClient, fb: ServiceAccount, list: Outgoing[]): Promise<Sent> {
  const access = await googleToken(fb);
  const unique = [...new Map(list.map((m) => [m.token, m])).values()];
  const sent: string[] = [];
  const dead: string[] = [];
  const errors: Record<string, number> = {};
  const note = (e: string) => (errors[e] = (errors[e] ?? 0) + 1);
  await pool(unique, 40, async ({ token, message }) => {
    for (let attempt = 0; attempt < 4; attempt++) {
      if (attempt) await new Promise((ok) => setTimeout(ok, 300 * 3 ** (attempt - 1)));
      let res: Response;
      try {
        res = await fetch(`https://fcm.googleapis.com/v1/projects/${fb.project_id}/messages:send`, {
          method: "POST",
          headers: { authorization: `Bearer ${access}`, "content-type": "application/json" },
          body: JSON.stringify({ message: { token, ...message } }),
          signal: AbortSignal.timeout(10_000),
        });
      } catch {
        if (attempt === 3) note("network");
        continue;
      }
      if (res.ok) {
        sent.push(token);
        return;
      }
      const j = (await res.json().catch(() => null)) as { error?: { status?: string; message?: string; details?: { errorCode?: string }[] } } | null;
      const code = j?.error?.details?.find((d) => d.errorCode)?.errorCode ?? j?.error?.status ?? String(res.status);
      if ((res.status === 429 || res.status >= 500) && attempt < 3) continue;
      note(code);
      if (code === "UNREGISTERED" || res.status === 404 || (code === "INVALID_ARGUMENT" && /registration token/i.test(j?.error?.message ?? ""))) dead.push(token);
      return;
    }
  });
  for (let i = 0; i < dead.length; i += 200) await sb.from("push_tokens").delete().in("token", dead.slice(i, i + 200));
  return { sent, errors };
}

export interface Phone {
  token: string;
  user_id: string;
  /** "data1": this DockIn shows the notification itself and sends a receipt. */
  caps: string | null;
}
export const showsItself = (p: Phone) => !!p.caps?.includes("data1");

/** Every phone of these people. */
export async function phonesOf(sb: SupabaseClient, people: string[]): Promise<Phone[]> {
  const out: Phone[] = [];
  for (let i = 0; i < people.length; i += 200) {
    const { data, error } = await sb.from("push_tokens").select("token,user_id,caps").in("user_id", people.slice(i, i + 200));
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as Phone[]));
  }
  return out;
}

/** All rows of a question, a thousand at a time. */
export async function allRows<T>(q: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < 200_000; from += 1000) {
    const { data, error } = await q(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return out;
}
