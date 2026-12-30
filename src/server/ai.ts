import { env } from "./env";
import { Refusal } from "./http";

/**
 * Asking the AI model, for DockBot, for reading an outpass from a sentence and
 * for finding the author of a document. Any OpenAI-compatible service. The
 * models are tried in order; the app has its own answer for when none does.
 */
export interface Question {
  messages: unknown[];
  temperature: number;
  maxTokens: number;
  /** Wants one JSON object back. */
  json?: boolean;
  timeoutMs?: number;
}

/** The first model's usable message, read by `take`; a Refusal when there is none. */
export async function askAi<T>(q: Question, take: (message: { content?: string }) => T | null): Promise<{ answer: T; model: string }> {
  const ai = env.ai();
  if (!ai) throw new Refusal(503, { error: "not_configured" });
  let last = "";
  for (const model of ai.models) {
    try {
      const res = await fetch(`${ai.base}/chat/completions`, {
        method: "POST",
        headers: { authorization: `Bearer ${ai.key}`, "content-type": "application/json", "x-title": "DockIn" },
        body: JSON.stringify({ model, messages: q.messages, temperature: q.temperature, max_tokens: q.maxTokens, ...(q.json ? { response_format: { type: "json_object" } } : {}) }),
        signal: AbortSignal.timeout(q.timeoutMs ?? 20_000),
      });
      if (!res.ok) {
        last = `${model}:${res.status}`;
        // Busy or down: the next model. A bad request won't get better elsewhere.
        if (res.status === 429 || res.status >= 500) continue;
        break;
      }
      const j = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      const message = j.choices?.[0]?.message;
      const answer = message ? take(message) : null;
      if (answer !== null) return { answer, model };
      last = `${model}:unusable`;
    } catch (e) {
      last = `${model}:${(e as Error).name}`;
    }
  }
  throw new Refusal(502, { error: "ai_unavailable", detail: last });
}

/** The JSON object in a model's reply, whatever it wrapped it in. */
export function jsonIn(message: { content?: string }): Record<string, unknown> | null {
  const s = message.content ?? "";
  const [start, end] = [s.indexOf("{"), s.lastIndexOf("}")];
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(s.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}
