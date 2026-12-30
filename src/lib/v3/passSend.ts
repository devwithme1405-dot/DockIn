"use client";

import { camuWeb, type CamuWebError, linkNow, type MadePass, refreshLink } from "@/lib/camu/web";
import { DockIn, isNativeApp } from "@/lib/native";
import { needsProof, type PassDraft, passSummary } from "@/lib/outpass";
import type { CamuPass } from "@/lib/v3/camuPass";
import { camuPassOf } from "@/lib/v3/passHistory";
import { statusOf } from "@/lib/v3/passStatus";

/**
 * Outpass, the parts that leave DockIn: MyCamu (with the mail screenshot ready
 * for its upload button), the parents (a ready message), and — once — the
 * DockIn team (how MyCamu's form is sent, so a later version can submit it).
 */

/** Camu takes a screenshot, not a 6 MB photo: shrink big images to a sharp JPEG. */
async function shrinkImage(b: Blob, max = 1800, quality = 0.86): Promise<Blob> {
  if (!b.type.startsWith("image/") || b.type === "image/gif") return b;
  if (b.type === "image/jpeg" && b.size < 900_000) return b;
  try {
    const bmp = await createImageBitmap(b);
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    if (!ctx) return b;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    const out = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", quality));
    return out && out.size < b.size ? out : b;
  } catch {
    return b;
  }
}

function toBase64(b: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).replace(/^data:[^,]*,/, ""));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(b);
  });
}

const extOf = (type: string) => (type === "image/png" ? "png" : type === "image/webp" ? "webp" : type === "application/pdf" ? "pdf" : "jpg");

/**
 * MyCamu, signed in, with the pass pinned on top (and copied). For a leave the
 * mail screenshot goes along: when MyCamu's form asks for a file, DockIn offers
 * this exact image first.
 */
export async function sendToCamu(p: PassDraft, proof?: Blob): Promise<"opened" | "copied"> {
  const note = passSummary(p);
  // The web can only open MyCamu's site beside it, and only straight from a tap.
  if (!isNativeApp()) window.open("https://student.bennetterp.camu.in/v2/", "_blank", "noopener");
  try {
    await navigator.clipboard?.writeText(note);
  } catch {
    /* the pinned bar carries it anyway */
  }
  if (!isNativeApp()) return "copied";
  const opts: { path: string; note: string; proofData?: string; proofName?: string } = { path: "/", note };
  if (proof && needsProof(p)) {
    const small = await shrinkImage(proof);
    opts.proofData = await toBase64(small);
    opts.proofName = `mail-screenshot.${extOf(small.type)}`;
  }
  await DockIn.openCamu(opts);
  return "opened";
}

/** The phone's share sheet; WhatsApp on the web (or on an APK from before it). */
export async function shareText(text: string, title = "Share"): Promise<void> {
  if (isNativeApp()) {
    try {
      await DockIn.shareText({ text, title });
      return;
    } catch {
      /* older APK: fall through to WhatsApp */
    }
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
}

// ------------------------------------------------------------ straight to MyCamu

/** What happened when DockIn sent a Day Out to MyCamu itself. */
export type SendResult =
  | { kind: "made"; camuId?: string; status: "applied" | "approved"; record: CamuPass | null; already: boolean }
  /** MyCamu said no, in its own words: show it, don't save. */
  | { kind: "refused"; message: string }
  /** DockIn can't send it itself (old APK, not taught, signed out, offline): open MyCamu instead. */
  | { kind: "open"; why: string };

/** MyCamu's answer codes, in plain words. */
const CODES: Record<string, string> = {
  DUP_GATEPASS_EXISTS: "MyCamu has another pass or leave that overlaps this time. Cancel that one in MyCamu first, or pick another time.",
  LEAVE_MISSING_ON_WORKING_DAY: "MyCamu says this is a working day and wants a leave for it before a day out.",
};

function codeWords(code: string, message?: string): string {
  if (code === "ERRORS" && message) {
    return /^\d{1,2}-[A-Za-z]{3}-\d{4}$/.test(message.trim())
      ? `MyCamu flagged ${message.trim()} — usually there's already a leave or pass on that day. Cancel it in MyCamu, or start another day.`
      : `MyCamu said: ${message.trim()}`;
  }
  return CODES[code] ?? `MyCamu didn't take it (${code.replace(/_/g, " ").toLowerCase()}).`;
}

/** Why a day out can (or can't yet) go straight into MyCamu from this phone. */
export type DirectState = "ready" | "web" | "old-app" | "signed-out" | "not-taught";

export async function directState(): Promise<DirectState> {
  if (!isNativeApp()) {
    // On the web / iPhone the server bridge makes the pass itself — ready the
    // moment MyCamu is linked, so the same screen flow runs as on Android.
    if (!linkNow()?.linked) await refreshLink();
    return linkNow()?.linked ? "ready" : "web";
  }
  try {
    const r = await DockIn.camuCanMakePass();
    if (r.ok) return "ready";
    if (r.connected === false) return "signed-out";
    return "not-taught";
  } catch {
    return "old-app";
  }
}

/** Can this phone send a pass to MyCamu without opening it? */
async function canSendDirect(): Promise<boolean> {
  return (await directState()) === "ready";
}

/** One line on what's missing, for the student. */
export const DIRECT_WHY: Record<Exclude<DirectState, "ready">, string> = {
  web: "Connect MyCamu on the Today screen to make a day out here.",
  "old-app": "Update to the newest DockIn test app to send day outs straight to MyCamu.",
  "signed-out": "Connect Camu in Profile to send day outs straight to MyCamu.",
  "not-taught": "Connecting to MyCamu — open MyCamu once from Profile if a day out doesn't send straight away.",
};

/** Can this pass (with this file) go straight into MyCamu from DockIn? */
export function sendable(p: PassDraft, proof?: Blob | null): boolean {
  if (p.kind === "dayout") return true;
  // Only plain leaves with an image were captured from MyCamu's form.
  return p.leaveType === "Leave" && !!proof && proof.type.startsWith("image/");
}

/**
 * The web / iPhone path: DockIn's server sends it, the same careful way the
 * Android app does, and answers with what MyCamu's own list then says.
 */
async function sendPassWeb(p: PassDraft, proof?: Blob | null): Promise<SendResult> {
  try {
    let r: MadePass;
    if (p.kind === "dayout") r = await camuWeb.dayOut(p.fromDate, p.fromTime, p.toTime, p.reason);
    else {
      const small = await shrinkImage(proof!);
      if (!/^image\/(jpeg|png|webp)$/.test(small.type) || small.size > 2_800_000) return { kind: "refused", message: "That picture can't be sent. Take a screenshot of the mail and attach that." };
      r = await camuWeb.leave({ fromDay: p.fromDate, from: p.fromTime, toDay: p.toDate, to: p.toTime, reason: p.reason, fileName: `mail-screenshot.${extOf(small.type)}`, fileType: small.type, file: await toBase64(small) });
    }
    if (r.made) return { kind: "made", camuId: String(r.record._id ?? "") || undefined, status: statusOf(r.record) === "approved" ? "approved" : "applied", record: camuPassOf(r.record), already: r.already };
    if (r.code === "NOT_IN_LIST") return { kind: "open", why: "unsure" };
    return { kind: "refused", message: codeWords(r.code, r.message) };
  } catch (e) {
    const err = e as CamuWebError;
    if (err?.needsLink) return { kind: "refused", message: "Connect MyCamu first on the Today screen, then try again." };
    return { kind: "refused", message: err?.message || "MyCamu didn't take it." };
  }
}

/**
 * A pass straight into MyCamu, the way MyCamu's own form sends it (for a
 * leave: the mail screenshot uploaded, then the leave), then checked against
 * MyCamu's list. Anything DockIn can't do itself falls back to opening MyCamu.
 */
export async function sendPass(p: PassDraft, proof?: Blob | null): Promise<SendResult> {
  if (!sendable(p, proof)) return { kind: "open", why: "not-sendable" };
  if (!isNativeApp()) return sendPassWeb(p, proof);
  if (!(await canSendDirect())) return { kind: "open", why: "not-ready" };
  try {
    let r;
    if (p.kind === "dayout") {
      r = await DockIn.camuDayOut({ date: p.fromDate, from: p.fromTime, to: p.toTime, reason: p.reason });
    } else {
      const small = await shrinkImage(proof!);
      r = await DockIn.camuLeaveOut({
        fromDate: p.fromDate,
        fromTime: p.fromTime,
        toDate: p.toDate,
        toTime: p.toTime,
        reason: p.reason,
        proofData: await toBase64(small),
        proofName: `mail-screenshot.${extOf(small.type)}`,
        proofType: small.type || "image/jpeg",
      });
    }
    if (r.made) {
      let raw: Record<string, unknown> = {};
      try {
        raw = JSON.parse(r.record ?? "{}");
      } catch {
        /* the pass is there either way */
      }
      const st = statusOf(raw);
      return {
        kind: "made",
        camuId: typeof raw._id === "string" ? raw._id : undefined,
        status: st === "approved" ? "approved" : "applied",
        record: camuPassOf(raw),
        already: !!r.already,
      };
    }
    if (r.code === "NOT_IN_LIST") return { kind: "open", why: "unsure" };
    return { kind: "refused", message: codeWords(r.code ?? "UNKNOWN", r.message) };
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === "invalid") return { kind: "refused", message: (e as Error).message };
    return { kind: "open", why: code ?? "error" };
  }
}
