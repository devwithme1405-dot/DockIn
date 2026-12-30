import { z } from "zod";
import { askAi, jsonIn } from "@/server/ai";
import { env } from "@/server/env";
import { endpoint, wording } from "@/server/http";

/**
 * Turns a student's casual message ("5.20 se 7 baje tak ka outpass", "medical
 * leave 6 dec to 9 dec for fever") into a structured outpass. The app's own
 * reader (readPass) is the fallback: it takes over on any failure here, so the
 * form still fills when the AI is off or down.
 */
const Body = z.object({
  text: z.string().trim().min(1).transform((t) => t.slice(0, 500)),
  today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).catch(() => new Date().toISOString().slice(0, 10)),
  now: z.string().regex(/^\d{2}:\d{2}$/).catch(""),
});

export const POST = endpoint({ name: "ai.pass", who: "student", say: wording.code, ready: () => !!env.ai(), body: Body, limit: { times: 60, secs: 86_400 } }, async ({ body: { text, today, now } }) => {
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
  const { answer } = await askAi({ messages: [{ role: "system", content: sys }, { role: "user", content: text }], temperature: 0, maxTokens: 300, json: true }, jsonIn);
  return { draft: answer };
});
