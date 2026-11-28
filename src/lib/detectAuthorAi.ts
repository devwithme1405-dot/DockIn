"use client";

/**
 * The AI way to find whose name and enrollment to swap out of an assignment,
 * used to refine the rule-based reader (suggestNames / guessRolls) so the swap
 * touches ONLY the author's name and roll — not the "Name:" label, the subject,
 * or anything else near it.
 *
 * It asks DockIn's server (whatever AI is configured — a free Gemini key works)
 * for the author's name and roll EXACTLY as written, then clamps hard: the name
 * it returns must actually appear in the document, or it is thrown away. Returns
 * null on anything unexpected — AI off (503), down (502), slow, bad shape, or a
 * name that is not really in the text — so the caller quietly keeps the
 * rule-based guess and the screen still works.
 */

import { getSupabase } from "@/lib/supabase";

/** Same lenient match the PDF/Word rewrite uses (spacing- and case-insensitive). */
function appearsIn(text: string, find: string): boolean {
  const words = find.trim().split(/\s+/).filter(Boolean);
  if (find.trim().length < 2 || !words.length) return false;
  const re = new RegExp(words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s*"), "i");
  return re.test(text);
}

const clean = (v: unknown) => (typeof v === "string" ? v.trim().replace(/\s{2,}/g, " ") : "");

export async function detectAuthorAi(
  text: string,
  fileName = "",
  me: { name?: string; roll?: string } = {},
): Promise<{ name: string; roll: string } | null> {
  if (!text || text.trim().length < 4) return null;
  const sb = getSupabase();
  const jwt = sb ? (await sb.auth.getSession()).data.session?.access_token : null;
  if (!jwt) return null;

  let raw: Record<string, unknown>;
  try {
    const res = await fetch("/api/detect-author", {
      method: "POST",
      headers: { authorization: `Bearer ${jwt}`, "content-type": "application/json" },
      body: JSON.stringify({ text: text.slice(0, 4000), fileName }),
      signal: AbortSignal.timeout(22_000),
    });
    if (!res.ok) return null; // 503 off, 502 down, 429 limit — keep the rule-based guess
    const j = (await res.json()) as { draft?: Record<string, unknown> };
    if (!j.draft || typeof j.draft !== "object") return null;
    raw = j.draft;
  } catch {
    return null;
  }

  let name = clean(raw.name);
  let roll = clean(raw.roll);

  // Never swap my own name out, and never trust a name the document doesn't carry.
  const myName = (me.name ?? "").trim().toLowerCase();
  if (name.toLowerCase() === myName) name = "";
  if (name && !appearsIn(text, name)) name = "";
  // A roll must really be in the file too; it may legitimately be absent.
  const myRoll = (me.roll ?? "").trim().toLowerCase();
  if (roll && (roll.toLowerCase() === myRoll || !appearsIn(text, roll))) roll = "";

  if (!name && !roll) return null;
  return { name, roll };
}
