import { createClient } from "@supabase/supabase-js";

/**
 * Pulls the AUTHOR's own name and enrollment out of an assignment's text —
 * exactly as they are written in the document — so the "Edit & submit" swap
 * changes only the name and roll and nothing around them.
 *
 * The app's rule-based reader (suggestNames / guessRolls) is the fallback: this
 * route answers 503 until the AI is configured, and the client falls back to the
 * reader on any 503 / error / timeout / bad shape, so name detection still works
 * when the AI is off or down. Same free-Gemini setup as /api/parse-pass.
 *
 * Env (shared with /api/assistant):
 *   ASSISTANT_API_KEY, ASSISTANT_MODEL, ASSISTANT_BASE_URL, ASSISTANT_FALLBACK_MODELS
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

  let body: { text?: string; fileName?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }
  // The author's name and roll sit near the top of an assignment — send the head
  // of the document (plus the file name, which often carries the name too).
  const text = String(body.text ?? "").slice(0, 4000).trim();
  const fileName = String(body.fileName ?? "").slice(0, 200).trim();
  if (!text && !fileName) return Response.json({ error: "bad_request" }, { status: 400 });

  const sys = [
    "You are given the raw text near the top of a student's university assignment (and its file name).",
    "Find the AUTHOR / submitter: the student whose name and enrollment (roll / registration / SAP) number the document carries.",
    'Reply with ONLY a JSON object, no prose, no code fences: {"name":"<full name>","roll":"<enrollment or roll number>"}.',
    "Rules:",
    "- Copy BOTH values VERBATIM, exactly as they appear in the text — same spelling, same case, same spacing. Do NOT translate, reformat, title-case, correct, or invent anything.",
    "- name is the person's name ONLY. Never include the label ('Name', 'Submitted by', 'Student Name'), a colon or dash, the course, subject, section, branch, semester, teacher, or any title (Mr/Ms/Prof). The name may appear with no label at all — just a line that is a person's name.",
    "- The name may be written right after a label like 'Name:Sachin Kumar' or 'Submitted By - Sachin Kumar', or on its own line. Return only 'Sachin Kumar'.",
    "- roll is the enrollment/roll/registration/SAP number only (digits, or letters+digits like E23CSEU0123). No label. If there is clearly none, use an empty string.",
    "- If you cannot find a real author name in the text, return an empty string for name. Never guess a name that is not written in the document.",
  ].join("\n");

  const user = fileName ? `File name: ${fileName}\n\nDocument text:\n${text}` : text;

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
            { role: "user", content: user },
          ],
          temperature: 0,
          max_tokens: 120,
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
