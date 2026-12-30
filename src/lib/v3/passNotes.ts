"use client";

import { DockIn, isNativeApp } from "@/lib/native";

// ------------------------------------------------------------ teaching DockIn

/** One request MyCamu's page sent while it was open inside DockIn. */
export interface CamuNote {
  at: number;
  page: string;
  method: string;
  url: string;
  body: string;
  status: number;
  answer: string;
}

function list(json: string | undefined): CamuNote[] {
  try {
    const v = JSON.parse(json || "[]");
    return Array.isArray(v) ? (v as CamuNote[]) : [];
  } catch {
    return [];
  }
}

export interface CamuNotes {
  /** What MyCamu *sent* on the pass pages (the submit, the upload) — the part that matters. */
  writes: CamuNote[];
  picked: CamuNote[];
  recent: CamuNote[];
}

/** What DockIn has noted so far; null outside the app (or on an APK without it). */
export async function camuNotes(): Promise<CamuNotes | null> {
  if (!isNativeApp()) return null;
  try {
    const r = await DockIn.camuCaptured();
    return { writes: list(r.writes), picked: list(r.picked), recent: list(r.items) };
  } catch {
    return null;
  }
}

/** The path of a URL, without the host or query — enough to tell requests apart. */
export function notePath(n: CamuNote): string {
  try {
    return new URL(n.url, "https://x").pathname;
  } catch {
    return n.url.slice(0, 60);
  }
}

const READS = /\/(get|list|fetch|search|count|view)[^/]*\/?$|getall|config|dashboard|summary/i;
/** Anything to do with files is shown whole, even when named like a read ("/camuattchment/getappfile"). */
const FILES = /att?ch|upload|file/i;
/** Hosts that only count visits — never part of making a pass. */
const ANALYTICS = /google-analytics|googletagmanager|doubleclick|facebook\.|clarity\.ms|hotjar|sentry|mixpanel|segment\.io/i;
/** Anything but analytics: MyCamu's server, and wherever it uploads files to. */
const isCamu = (n: CamuNote) => !!n.url && !ANALYTICS.test(n.url);
/** Was this MyCamu sending something (not just reading)? Also for APKs that don't keep `writes`. */
export const isWrite = (n: CamuNote) => isCamu(n) && (FILES.test(n.url) || !READS.test(n.url));

/** Every distinct send, newest first: the same request twice counts once. */
function distinctSends(n: CamuNotes, max = 10): CamuNote[] {
  const all = [...n.writes, ...n.picked, ...n.recent].filter(isWrite).sort((a, b) => b.at - a.at);
  const seen = new Set<string>();
  return all
    .filter((w) => {
      const k = `${w.url}|${w.body}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, max);
}

/**
 * What to send to the DockIn team, as messages small enough that nothing gets
 * cut on the way: each distinct MyCamu send whole (newest first), split over
 * as many parts as it takes; the reads as one counted line.
 */
export function notesParts(n: CamuNotes, limit = 2800): string[] {
  const sends = distinctSends(n);
  const counts = new Map<string, number>();
  const once = new Set<string>();
  for (const r of [...n.picked, ...n.recent].filter((x) => isCamu(x) && !isWrite(x))) {
    if (once.has(`${r.at}|${r.url}`)) continue;
    once.add(`${r.at}|${r.url}`);
    const k = `${r.method} ${notePath(r)} ${r.status}`;
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const blocks = sends.map((w) =>
    JSON.stringify({ at: new Date(w.at).toISOString(), page: w.page, m: w.method, url: w.url, st: w.status, body: w.body, ans: w.answer.slice(0, 800) }),
  );
  if (counts.size) blocks.push(`READ: ${[...counts].map(([k, c]) => (c > 1 ? `${k} ×${c}` : k)).join(" | ")}`);
  if (!blocks.length) blocks.push("Nothing sent to MyCamu yet.");
  // Long blocks are cut into pieces; pieces are packed into parts.
  const pieces: string[] = [];
  for (const b of blocks) for (let i = 0; i < b.length; i += limit - 120) pieces.push(b.slice(i, i + limit - 120));
  const parts: string[] = [];
  for (const p of pieces) {
    if (parts.length && parts[parts.length - 1].length + p.length + 1 <= limit - 80) parts[parts.length - 1] += `\n${p}`;
    else parts.push(p);
  }
  const at = new Date().toISOString();
  return parts.map((p, i) => `DockIn · MyCamu notes · ${at} · part ${i + 1}/${parts.length} · ${sends.length} sent\n${p}`);
}

export async function clearCamuNotes(): Promise<void> {
  if (!isNativeApp()) return;
  await DockIn.clearCamuCaptured().catch(() => {});
}

/** Opens MyCamu just to make a pass as usual, so DockIn can learn the form. */
export async function openCamuToTeach(): Promise<void> {
  if (!isNativeApp()) return;
  await DockIn.openCamu({ path: "/", note: "Make a pass as usual and submit it — DockIn is noting how MyCamu sends it." });
}
