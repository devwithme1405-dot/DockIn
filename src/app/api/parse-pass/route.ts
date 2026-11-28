import { createClient } from "@supabase/supabase-js";

/**
 * Turns a student's casual message ("5.20 se 7 baje tak ka outpass", "kal 3 baje
 * market", "medical leave 6 dec to 9 dec for fever") into a structured outpass,
 * using the same AI the chat assistant uses — any OpenAI-compatible API, so a
 * free Gemini key works via its OpenAI endpoint. The app's own rule-based reader
 * (readPass) is the fallback: this route answers 503 until the AI is configured,
 * and the client falls back to the reader on any 503 / error / timeout, so the
 * form still fills when the AI is off or down.
 *
 * Env (shared with /api/assistant):
 *   ASSISTANT_API_KEY   the provider key (for Gemini: an AI Studio key)
 *   ASSISTANT_MODEL     e.g. "gemini-2.0-flash"
 *   ASSISTANT_BASE_URL  for Gemini: https://generativelanguage.googleapis.com/v1beta/openai
 *   ASSISTANT_FALLBACK_MODELS  optional, comma-separated
 */

const SBURL = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/rest\/v1\/?$/, "").replace(/\/$/, "");
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

export async function POST(req: Request): Promise<Response> {
  const apiKey = process.env.ASSISTANT_API_KEY?.trim();
  const model = process.env.ASSISTANT_MODEL?.trim();
  if (!apiKey || !model || !SBURL || !ANON) return Response.json({ error: "not_configured" }, { status: 503 });

  const jwt = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!jwt) return Response.json({ error: "sign_in" }, { status: 401 });
  const sb = createClient(SBURL, ANON, { auth: { persistSession: false } });
  const { data: auth } = await sb.auth.getUser(jwt);
  if (!auth.user?.id) return Response.json({ error: "sign_in" }, { status: 401 });

  let body: { text?: string; today?: string; now?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }
  const text = String(body.text ?? "").slice(0, 500).trim();
  if (!text) return Response.json({ error: "bad_request" }, { status: 400 });
  const today = /^\d{4}-\d{2}-\d{2}$/.test(String(body.today)) ? String(body.today) : new Date().toISOString().slice(0, 10);
  const now = /^\d{2}:\d{2}$/.test(String(body.now)) ? String(body.now) : "";

  const sys = [
    "You convert a Bennett University student's casual message into a MyCamu outpass. The student may write Hinglish, Hindi or English.",
    `Today is ${today}${now ? `, current time ${now}` : ""}, India time (IST). Use a 24-hour clock.`,
    'Reply with ONLY a JSON object, no prose, no code fences: {"kind":"dayout"|"leave","fromDate":"YYYY-MM-DD","fromTime":"HH:MM","toDate":"YYYY-MM-DD","toTime":"HH:MM","reason":"<short phrase>","leaveType":"Leave"|"Medical"|"On Duty"}.',
    "Rules:",
    "- A day out ('dayout') is the SAME day: toDate equals fromDate, fromTime >= 06:00, toTime <= 19:00 (7 PM). A leave spans one or more days.",
    "- College hours are daytime: a bare 1-7 means afternoon/evening (PM), 8-11 means morning (AM), 12 is noon. So '5 se 7' = 17:00 to 19:00, '3 baje' = 15:00, '9 to 11' = 09:00 to 11:00.",
    "- '5.20' or '5:20' means 5:20. 'saade 4' = 4:30, 'sawa 5' = 5:15, 'paune 6' = 5:45.",
    "- Dates: no date given -> today. 'kal'/'tomorrow' -> next day, 'parso'/'day after' -> +2. '6 dec to 9 dec' -> those dates this year (or next if already past).",
    "- 'medical'/'sick'/'fever'/'hospital' -> leave with leaveType Medical. 'duty'/'event'/'fest'/'competition' -> On Duty. 'ghar'/'home' or multi-day -> leave. Otherwise dayout.",
    "- reason: a short phrase the student gave or implied (Market, Home, Doctor visit, Family function, ...). If none, use 'Outing'. For a dayout leaveType is always 'Leave'.",
    "- If something is unclear, choose the most sensible value that obeys the rules. Never return a time outside 06:00-19:00.",
  ].join("\n");

  const base = (process.env.ASSISTANT_BASE_URL?.trim() || "https://openrouter.ai/api/v1").replace(/\/$/, "");
  const models = [model, ...(process.env.ASSISTANT_FALLBACK_MODELS ?? "").split(",").map((m) => m.trim()).filter(Boolean)];
  let last = "";
  for (const m of models) {
    try {
      const res = await fetch(`${base}/chat/completions`, {
        method: "POST",
        headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json", "x-title": "DockIn" },
        body: JSON.stringify({
          model: m,
          messages: [
            { role: "system", content: sys },
            { role: "user", content: text },
          ],
          temperature: 0,
          max_tokens: 300,
          response_format: { type: "json_object" },
        }),
        signal: AbortSignal.timeout(20_000),
      });
      if (!res.ok) {
        last = `${m}:${res.status}`;
        if (res.status === 429 || res.status >= 500) continue;
        break;
      }
      const j = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      const content = j.choices?.[0]?.message?.content;
      const draft = content ? extractJson(content) : null;
      if (draft) return Response.json({ draft });
      last = `${m}:${content ? "badjson" : "empty"}`;
    } catch (e) {
      last = `${m}:${(e as Error).name}`;
    }
  }
  return Response.json({ error: "ai_unavailable", detail: last }, { status: 502 });
}

/** Pulls the JSON object out of a model reply, tolerating code fences or stray text. */
function extractJson(s: string): Record<string, unknown> | null {
  const start = s.indexOf("{");
  const end = s.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(s.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}
