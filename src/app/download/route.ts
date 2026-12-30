import { serviceDb } from "@/server/db";
import { addressOf } from "@/server/http";
import { allowHere } from "@/server/limits";

/**
 * dock-in.vercel.app/download — the link to share for the app. Counts the tap
 * (for DockIn Admin's downloads number), then hands over to the APK on GitHub.
 * ?ch=preview gives the DockIn 3 test build.
 */
export const runtime = "nodejs";

const BASE = "https://github.com/devwithme1405-dot/DockIn/releases/download";

export async function GET(req: Request): Promise<Response> {
  const ch = new URL(req.url).searchParams.get("ch") === "preview" ? "preview" : "stable";
  const sb = serviceDb();
  // One person tapping, not a script raising the number.
  if (sb && allowHere(`download:${addressOf(req)}`, 60, 3600)) {
    try {
      await sb.from("downloads").insert({ channel: ch, agent: (req.headers.get("user-agent") ?? "").slice(0, 200) });
    } catch {
      /* never block the download on counting it */
    }
  }
  return Response.redirect(`${BASE}/${ch === "preview" ? "apk-v3-preview" : "apk-latest"}/DockIn.apk`, 302);
}
