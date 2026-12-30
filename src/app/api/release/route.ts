import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { env } from "@/server/env";
import { endpoint, Refusal, wording } from "@/server/http";
import { account, allRows, sendToPhones } from "@/server/push/fcm";

/**
 * "A new DockIn is out": a push to every phone with notifications on, sent by
 * CI right after it publishes the APK. Tapping it opens DockIn's update popup.
 * Phones without push still hear about it from the app's own check.
 *
 * Only CI may call this: it sends the RELEASE_PUSH_KEY in the x-release-key
 * header. Without that setting this answers 503 and does nothing.
 */
export const runtime = "nodejs";
export const maxDuration = 60;

const Body = z.object({ versionCode: z.coerce.number().int().positive(), versionName: z.string().default("").transform((s) => s.slice(0, 20)) });

function allowed(given: string | null): boolean {
  const key = env.releaseKey();
  if (!key || key.length < 24 || !given) return false;
  const [a, b] = [Buffer.from(given.trim()), Buffer.from(key)];
  return a.length === b.length && timingSafeEqual(a, b);
}

export const POST = endpoint({ name: "release", who: "anyone", say: wording.push, ready: () => !!env.releaseKey() && !!account(), body: Body, limit: { times: 20, secs: 60, here: true } }, async ({ req, sb, body }) => {
  if (!allowed(req.headers.get("x-release-key"))) throw new Refusal(401, { ok: false });
  const phones = await allRows<{ token: string }>((f, t) => sb.from("push_tokens").select("token").range(f, t));
  const tokens = [...new Set(phones.map((p) => p.token))];
  if (!tokens.length) return { ok: true, sent: 0, tokens: 0 };
  const message = {
    notification: { title: "DockIn update ready 🎉", body: `Version ${body.versionName} is here. Tap to update — takes a few seconds, your data stays.` },
    data: { path: "/?update=1", kind: "update", versionCode: String(body.versionCode) },
    android: {
      priority: "high",
      // An update stays worth telling about for a few days.
      ttl: "259200s",
      collapse_key: "dockin-update",
      notification: { channel_id: "updates", tag: "dockin-update", icon: "ic_stat_dockin", color: "#7C3D1B", default_sound: true, notification_priority: "PRIORITY_HIGH" },
    },
  };
  const { sent, errors } = await sendToPhones(sb, account()!, tokens.map((token) => ({ token, message })));
  return { ok: true, sent: sent.length, tokens: tokens.length, errors };
});
