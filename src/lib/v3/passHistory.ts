"use client";

import { useSyncExternalStore } from "react";
import { camuWeb, CamuWebError } from "@/lib/camu/web";
import { fmtTime, fromDateStr, toDateStr } from "@/lib/dates";
import { DockIn, isNativeApp } from "@/lib/native";
import type { PassDraft } from "@/lib/outpass";
import type { CamuPass } from "@/lib/v3/camuPass";
import { statusOf } from "@/lib/v3/passStatus";
import { type PassStatus, v3db } from "@/lib/v3/store";

/** Brings the statuses of passes DockIn sent up to date from MyCamu's list. Returns how many changed. */
export async function refreshFromCamu(
  passes: (Partial<Pick<PassDraft, "kind" | "fromDate" | "fromTime" | "toTime" | "reason">> & { id: string; camuId?: string; status: PassStatus })[],
): Promise<number> {
  if (!passes.length) return 0;
  let raw: Record<string, unknown>[];
  if (isNativeApp()) {
    const r = await DockIn.camuPasses();
    raw = JSON.parse(r.items || "[]") as Record<string, unknown>[];
  } else {
    try {
      const w = await camuWeb.passes();
      raw = Array.isArray(w) ? (w as Record<string, unknown>[]) : [];
    } catch {
      return 0;
    }
  }
  const byId = new Map(raw.filter((x) => typeof x._id === "string").map((x) => [x._id as string, x]));
  const parsed = camuHistory(raw);
  let changed = 0;
  for (const p of passes) {
    let rec = p.camuId ? byId.get(p.camuId) : undefined;
    let camuId = p.camuId;
    // Made in DockIn (no camuId yet): find it in MyCamu by what it is — cancelled
    // records included — and adopt that record, so its status just follows MyCamu
    // from now on with nothing to mark by hand.
    if (!rec && p.kind && p.fromDate) {
      const m = findInHistory(p, parsed);
      if (m) {
        rec = byId.get(m.id);
        camuId = m.id;
      }
    }
    if (!rec) continue;
    const st = statusOf(rec);
    if (st !== p.status || camuId !== p.camuId) {
      await v3db.passes.update(p.id, { status: st, camuId, updatedAt: Date.now() });
      changed++;
    }
  }
  return changed;
}

const up = (x: unknown) => String(x ?? "").toUpperCase();
/** MyCamu writes pass times as Indian wall-clock with a "Z": read them as written. */
const wallDate = (x: unknown) => String(x ?? "").slice(0, 10);
const wallTime = (x: unknown) => String(x ?? "").slice(11, 16);

export function camuPassOf(r: Record<string, unknown>): CamuPass | null {
  if (typeof r._id !== "string") return null;
  const gate = typeof r.frdt === "string";
  const code = up(r.passTyCode);
  const name = String(r.passTyNme ?? r.LvTy ?? "Pass");
  const parentRaw = up(r.prntAp);
  const parent: CamuPass["parent"] = parentRaw.includes("REJ") ? "rejected" : parentRaw === "APPRVD" ? "approved" : "pending";
  const all = [up(r.status), up(r.stfAp), parentRaw, up(r.Stus)].join(" ");
  let state: CamuPass["state"] = "applied";
  if (all.includes("REJ")) state = "rejected";
  else if (all.includes("CANC") || all.includes("CNCL")) state = "cancelled";
  else if (r.isCIn === true || up(r.status) === "CMPT") state = "back";
  else if (r.isCOut === true) state = "out";
  else if (parent === "approved" || up(r.Stus).includes("APPROV")) state = "approved";
  const att = Array.isArray(r.atcmnt) ? r.atcmnt.length : Array.isArray(r.Attachments) ? r.Attachments.length : 0;
  return {
    id: r._id,
    kind: code === "DOP" ? "dayout" : code.includes("LEAVE") || /leave/i.test(name) ? "leave" : "other",
    type: name,
    fromDate: gate ? wallDate(r.frdt) : wallDate(r.start),
    fromTime: gate ? wallTime(r.frdt) : "",
    toDate: gate ? wallDate(r.todt) : wallDate(r.end),
    toTime: gate ? wallTime(r.todt) : "",
    reason: String(r.rson ?? r.Rson ?? "").trim(),
    state,
    parent,
    parentName: typeof r.prntName === "string" && r.prntName ? r.prntName : undefined,
    appliedAt: typeof r.CrAt === "string" ? r.CrAt : undefined,
    parentAt: typeof r.prntApAt === "string" ? r.prntApAt : undefined,
    outAt: typeof r.cOutDt === "string" ? r.cOutDt : undefined,
    inAt: typeof r.cInDt === "string" ? r.cInDt : undefined,
    files: att,
  };
}

/**
 * MyCamu's list made readable: each gate pass once (its twin attendance-leave
 * entry dropped), newest first.
 */
export function camuHistory(list: Record<string, unknown>[]): CamuPass[] {
  const gateIds = new Set(list.filter((r) => typeof r.frdt === "string").map((r) => String(r.lvId ?? "")));
  return list
    .filter((r) => typeof r.frdt === "string" || !gateIds.has(String(r.refId ?? "")))
    .map(camuPassOf)
    .filter((p): p is CamuPass => !!p && !!p.fromDate)
    .sort((a, b) => (b.fromDate + b.fromTime).localeCompare(a.fromDate + a.fromTime));
}

const CACHE = "dockin-camu-passes";

/** The last list read from MyCamu (works offline). */
export function cachedHistory(): { at: number; items: CamuPass[] } | null {
  try {
    const v = JSON.parse(localStorage.getItem(CACHE) || "null");
    return v && Array.isArray(v.items) ? v : null;
  } catch {
    return null;
  }
}

/**
 * Passes just cancelled from DockIn. MyCamu's own list lags a few seconds behind
 * its cancel, so until the list catches up these stay cancelled in the view
 * instead of flickering back to active on the next read.
 */
const pendingCancel = new Set<string>();

function withPending(items: CamuPass[]): CamuPass[] {
  if (!pendingCancel.size) return items;
  return items.map((p) => {
    if (!pendingCancel.has(p.id)) return p;
    if (p.state === "cancelled" || p.state === "rejected") {
      pendingCancel.delete(p.id); // MyCamu now agrees
      return p;
    }
    return { ...p, state: "cancelled" };
  });
}

/** Reads MyCamu's list now (and keeps it for offline). Throws when MyCamu can't be reached. */
export async function fetchHistory(): Promise<CamuPass[]> {
  let rawArr: Record<string, unknown>[];
  if (isNativeApp()) {
    const r = await DockIn.camuPasses();
    rawArr = JSON.parse(r.items || "[]") as Record<string, unknown>[];
  } else {
    const w = await camuWeb.passes();
    rawArr = Array.isArray(w) ? (w as Record<string, unknown>[]) : [];
  }
  const items = withPending(camuHistory(rawArr));
  try {
    localStorage.setItem(CACHE, JSON.stringify({ at: Date.now(), items }));
  } catch {
    /* private mode: fine */
  }
  historyListeners.forEach((f) => f());
  return items;
}

/**
 * Show a pass as cancelled right now, before MyCamu's list catches up. The next
 * few reads keep it cancelled (see {@link fetchHistory}).
 */
export function markCancelledLocally(camuId: string): void {
  pendingCancel.add(camuId);
  const cur = cachedHistory();
  if (cur) {
    const items = cur.items.map((p) => (p.id === camuId ? { ...p, state: "cancelled" as const } : p));
    try {
      localStorage.setItem(CACHE, JSON.stringify({ at: cur.at, items }));
    } catch {
      /* private mode */
    }
  }
  historyListeners.forEach((f) => f());
}

const historyListeners = new Set<() => void>();
let lastRaw: string | null = null;
let lastParsed: { at: number; items: CamuPass[] } | null = null;

/** Run fn whenever DockIn's cached MyCamu list changes (an optimistic cancel, or a fresh read). */
export function onHistoryChange(fn: () => void): () => void {
  historyListeners.add(fn);
  return () => historyListeners.delete(fn);
}

/** MyCamu's list as last read, live (updates whenever DockIn reads it again). */
export function useCamuHistory(): { at: number; items: CamuPass[] } | null {
  return useSyncExternalStore(
    (f) => {
      historyListeners.add(f);
      return () => historyListeners.delete(f);
    },
    () => {
      let raw: string | null = null;
      try {
        raw = localStorage.getItem(CACHE);
      } catch {
        /* private mode */
      }
      if (raw !== lastRaw) {
        lastRaw = raw;
        lastParsed = cachedHistory();
      }
      return lastParsed;
    },
    () => null,
  );
}

/** Passes that count right now or later (submitted, approved, out). */
export const liveCamu = (items: CamuPass[], today: string) =>
  items.filter((c) => (c.state === "applied" || c.state === "approved" || c.state === "out") && c.toDate >= today && c.kind !== "other");

// ------------------------------------------------------------ clashes & cancelling

/** Still counts in MyCamu (not cancelled, rejected or finished). */
const live = (c: CamuPass) => c.state === "applied" || c.state === "approved" || c.state === "out";
const startOf = (c: { fromDate: string; fromTime: string }) => `${c.fromDate}T${c.fromTime || "00:00"}`;
const endOf = (c: { toDate: string; toTime: string }) => `${c.toDate}T${c.toTime || "23:59"}`;

/**
 * The MyCamu passes that stop this one: any live pass whose time overlaps it
 * (a leave 27 Nov–3 Dec blocks a day out on 1 Dec; a day out 3–7 pm blocks a
 * leave from 5 pm). MyCamu refuses the new one until those are cancelled.
 */
export function clashes(p: PassDraft, list: CamuPass[], now: Date = new Date()): CamuPass[] {
  const s = startOf(p);
  const e = endOf(p);
  const nowWall = `${toDateStr(now)}T${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  return list.filter((c) => live(c) && c.kind !== "other" && endOf(c) > nowWall && startOf(c) < e && s < endOf(c));
}

/** Can DockIn cancel this MyCamu pass (still ahead, not used at the gate)? */
export function cancellable(c: CamuPass, now: Date = new Date()): boolean {
  return (c.state === "applied" || c.state === "approved") && !c.outAt && c.toDate >= toDateStr(now) && c.kind !== "other";
}

/**
 * Cancels a pass in MyCamu the way MyCamu's button does, and checks MyCamu
 * shows it cancelled. "open" means this phone can't (older app): cancel in MyCamu.
 */
export async function cancelInCamu(id: string): Promise<{ ok: true } | { ok: false; message: string; open?: boolean }> {
  if (!isNativeApp()) {
    try {
      await camuWeb.cancel(id);
      return { ok: true };
    } catch (e) {
      const err = e as CamuWebError;
      if (err?.kind === "network") return { ok: false, message: "Couldn't reach MyCamu. Try again in a moment." };
      if (err?.needsLink) return { ok: false, message: "Connect MyCamu first on the Today screen.", open: true };
      return { ok: false, message: err?.message || "Couldn't cancel — try again." };
    }
  }
  try {
    const r = await DockIn.camuCancel({ id });
    if (r.cancelled || r.code === "CNCL") return { ok: true };
    return { ok: false, message: `MyCamu didn't cancel it${r.code ? ` (${r.code.toLowerCase()})` : ""}. Try in MyCamu.`, open: true };
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === "invalid") return { ok: false, message: (e as Error).message };
    if (code === "expired") return { ok: false, message: "MyCamu sign-in has ended — open MyCamu to sign in.", open: true };
    if (code === "network") return { ok: false, message: "Couldn't reach MyCamu. Try again in a moment." };
    return { ok: false, message: "This app can't cancel yet — cancel it in MyCamu.", open: true };
  }
}

// ------------------------------------------------------------ verification

/** One line of "what you asked for" against "what MyCamu has". */
export interface Check {
  label: string;
  want: string;
  got: string;
  ok: boolean;
}

const dateWords = (s: string) => (s ? fromDateStr(s).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" }) : "—");

/**
 * Field by field, the pass as asked against the pass as MyCamu holds it — so a
 * glance at the gate says it is right.
 */
export function verifyPass(p: PassDraft, c: CamuPass | null): Check[] {
  const got = c ?? { kind: "other", fromDate: "", fromTime: "", toDate: "", toTime: "", reason: "" };
  const norm = (x: string) => x.trim().toLowerCase().replace(/\s+/g, " ");
  return [
    { label: "Pass", want: p.kind === "dayout" ? "Day Out" : "Leave Out", got: c ? (c.kind === "dayout" ? "Day Out" : c.kind === "leave" ? "Leave Out" : c.type) : "—", ok: !!c && c.kind === p.kind },
    { label: "Date", want: dateWords(p.fromDate) + (p.toDate !== p.fromDate ? ` → ${dateWords(p.toDate)}` : ""), got: c ? dateWords(got.fromDate) + (got.toDate !== got.fromDate ? ` → ${dateWords(got.toDate)}` : "") : "—", ok: got.fromDate === p.fromDate && got.toDate === p.toDate },
    { label: "Out", want: fmtTime(p.fromTime), got: got.fromTime ? fmtTime(got.fromTime) : "—", ok: got.fromTime === p.fromTime },
    { label: "Back by", want: fmtTime(p.toTime), got: got.toTime ? fmtTime(got.toTime) : "—", ok: got.toTime === p.toTime },
    { label: "Reason", want: p.reason, got: got.reason || "—", ok: norm(got.reason) === norm(p.reason) },
  ];
}

/** Finds this pass in MyCamu's list (by id, else by type, day and times). */
export function findInHistory(p: Partial<Pick<PassDraft, "kind" | "fromDate" | "fromTime" | "toTime">> & { camuId?: string }, list: CamuPass[]): CamuPass | null {
  if (p.camuId) {
    const byId = list.find((c) => c.id === p.camuId);
    if (byId) return byId;
  }
  const same = (c: CamuPass) => c.kind === p.kind && c.fromDate === p.fromDate && c.fromTime === p.fromTime && c.toTime === p.toTime;
  // An active pass wins, but a cancelled or rejected one still counts — so a pass
  // made in DockIn that was later cancelled in MyCamu shows as cancelled on its
  // own, instead of being stuck on "not applied yet" asking to be marked by hand.
  return list.find((c) => same(c) && c.state !== "cancelled" && c.state !== "rejected") ?? list.find(same) ?? null;
}
