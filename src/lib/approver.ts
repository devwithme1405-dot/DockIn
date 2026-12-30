/**
 * Self-approval: the second MyCamu login (the parents' one) that approves a
 * student's own gate pass, from inside DockIn.
 *
 * How MyCamu signs that login in and how it approves are the same for everybody,
 * and DockIn knows both. So the student types the username and password once, in
 * DockIn, and that is all: no MyCamu page, no picking the institution, no pass
 * approved by hand first. It stays for their DockIn account through logging out
 * and in again; a different student on the same phone never gets it.
 *
 * On Android the login lives on the phone (Approver.java, encrypted). On the web
 * and iPhone the connected MyCamu login is itself the approver.
 */
"use client";

import { useEffect, useState } from "react";
import { DockIn, isNativeApp, onPhone } from "./native";
import { camuWeb, type CamuWebError, linkNow, refreshLink } from "./camu/web";

export interface ApproverState {
  /** DockIn has a login it can approve with. */
  saved: boolean;
  /** Its name in MyCamu, or the username that was typed. */
  user: string;
}

const OFF: ApproverState = { saved: false, user: "" };
const CHANGED = "dockin:approver";
const changed = () => window.dispatchEvent(new Event(CHANGED));

export async function approverState(): Promise<ApproverState> {
  if (!isNativeApp()) {
    if (!linkNow()?.linked) await refreshLink();
    const s = linkNow();
    return s?.linked ? { saved: true, user: s.name ?? "" } : OFF;
  }
  try {
    const s = await DockIn.approverState();
    // A saved password is enough: the phone signs in with it when it approves.
    return { saved: s.hasCreds || (s.saved && s.taught), user: s.user };
  } catch {
    return OFF;
  }
}

/** Live self-approval state for a screen: on mount, when it changes, and when the app resumes. */
export function useApproverState(): ApproverState {
  const [st, setSt] = useState<ApproverState>(OFF);
  useEffect(() => {
    let live = true;
    const load = () => void approverState().then((s) => live && setSt(s));
    load();
    window.addEventListener(CHANGED, load);
    const off = onPhone("resume", load);
    return () => {
      live = false;
      window.removeEventListener(CHANGED, load);
      off();
    };
  }, []);
  return st;
}

/** Checks the login with MyCamu and keeps it. Answers with what went wrong, or null. */
export async function signInApprover(user: string, pass: string): Promise<string | null> {
  try {
    await DockIn.signInApprover({ user, pass });
  } catch (e) {
    // An app from before this can only keep it; the first approval then checks it.
    if (!unimplemented(e)) return codeOf(e) === "wrong" ? "MyCamu didn't accept that username or password." : "Couldn't reach MyCamu. Try again in a moment.";
    await DockIn.forgetApprover(); // or it would go on using the session of the login before
    await DockIn.saveApproverCreds({ user, pass });
  }
  remember(owner);
  changed();
  return null;
}

/**
 * MyCamu's own page, for the day it changes its sign-in and DockIn's stops
 * working: signing in there teaches the phone the new one.
 */
export async function openApproverPage(): Promise<void> {
  await DockIn.openApprover({ path: "/v2/#/leave", note: "Sign in with the approval login. DockIn does the rest from here." }).catch(() => {});
  changed();
}

export async function forgetApprover(): Promise<void> {
  if (!isNativeApp()) return;
  await DockIn.forgetApprover().catch(() => {});
  changed();
}

// ---- whose login it is -------------------------------------------------------

const FOR = "dockin-approver-for";
let owner: string | null = null;
const remember = (userId: string | null) => {
  try {
    if (userId) localStorage.setItem(FOR, userId);
  } catch {
    /* private mode */
  }
};

/**
 * Called with whoever is signed in. The approval login stays through a logout, so
 * the same student never types it again; when somebody else signs in on this
 * phone, it is wiped first.
 */
export async function approverIsFor(userId: string): Promise<void> {
  if (!isNativeApp()) return;
  owner = userId;
  let was: string | null = null;
  try {
    was = localStorage.getItem(FOR);
  } catch {
    /* private mode */
  }
  if (was && was !== userId) await forgetApprover();
  remember(userId);
}

// ---- approving ---------------------------------------------------------------

export type ApproveOutcome =
  /** Done — MyCamu approved it. */
  | { ok: true; status?: string }
  /** No approval login here yet, or MyCamu no longer takes it: ask for it, in DockIn. */
  | { ok: false; why: "setup" | "login" }
  /** It could not be done just now; `message` says why. */
  | { ok: false; why: "failed"; message: string };

/** Approves one pass. */
export async function approvePass(id: string): Promise<ApproveOutcome> {
  if (!isNativeApp()) {
    try {
      const r = await camuWeb.approve(id);
      return { ok: true, status: r.code };
    } catch (e) {
      const err = e as CamuWebError;
      if (err?.needsLink) return { ok: false, why: "setup" };
      return { ok: false, why: "failed", message: err?.message || "Couldn't approve it. Try again." };
    }
  }
  if (!(await approverState()).saved) return { ok: false, why: "setup" };
  try {
    const r = await DockIn.approveSelf({ id });
    return { ok: true, status: r.status };
  } catch (e) {
    const code = codeOf(e);
    // The phone has already tried to sign in again by itself.
    if (code === "expired" || code === "teach") return { ok: false, why: "login" };
    return { ok: false, why: "failed", message: "Couldn't reach MyCamu. Try again in a moment." };
  }
}

function codeOf(e: unknown): string {
  if (e && typeof e === "object" && "code" in e) return String((e as { code?: unknown }).code ?? "");
  return "";
}

/** Capacitor's rejection when the installed app doesn't carry a native method. */
function unimplemented(e: unknown): boolean {
  const o = e && typeof e === "object" ? (e as { message?: unknown; code?: unknown }) : { message: e };
  return /not implemented|unimplemented/i.test(`${String(o.message ?? "")} ${String(o.code ?? "")}`);
}
