"use client";

import { useEffect, useState, type ReactNode } from "react";
import { BookOpen, Check, GraduationCap, Loader2, RefreshCw, Stamp, TriangleAlert } from "lucide-react";
import { connectCamu, connectLms, disconnect, syncCollege, useCollege } from "@/lib/college";
import { DockIn, isNativeApp } from "@/lib/native";
import type { CamuState, LmsState } from "@/lib/native";
import { forgetApprover, openApproverPage, signInApprover, useApproverState } from "@/lib/approver";
import { openWebCamu } from "@/lib/camu/sheet";
import { claimWithCamu, readCamuIdentity } from "@/lib/identity";
import { useFlags } from "@/lib/telemetry";
import { cx, inputCls, useToast } from "./ui";
import { isOffline } from "@/lib/net";

/** "just now", "5 min ago", "2 h ago", "3 days ago". */
export function timeAgo(ms: number | undefined, now = Date.now()): string {
  if (!ms) return "never";
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return `${d} day${d === 1 ? "" : "s"} ago`;
}

function useBusy() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  async function run(fn: () => Promise<void>, fail = "That did not work. Try again.") {
    if (isOffline()) {
      toast.show("You're offline — this needs internet. Everything else still works.");
      return;
    }
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      const msg = e instanceof Error && e.message ? e.message : fail;
      if (!/not connected|cancel/i.test(msg)) toast.show(msg);
    }
    setBusy(false);
  }
  return { busy, run };
}

// ---------------------------------------------------------------------------
// Camu

/**
 * The line under a Camu-driven screen: where the numbers come from and how
 * fresh they are, with a refresh. If Camu ended the session it becomes the one
 * thing on the screen asking for attention.
 */
export function CamuStatus({ camu, className }: { camu: CamuState; className?: string }) {
  const { busy, run } = useBusy();
  const [spinning, setSpinning] = useState(false);

  if (camu.expired) {
    return (
      <div className={cx("mx-5 flex items-center gap-3 rounded-2xl bg-warn-soft px-4 py-3", className)}>
        <TriangleAlert size={18} className="shrink-0 text-warn" />
        <p className="min-w-0 flex-1 text-[13.5px] leading-snug">
          <b className="font-semibold">Camu signed you out.</b>{" "}
          <span className="text-muted">Numbers are from {timeAgo(camu.syncedAt)}.{isNativeApp() ? " Add the parents login in Profile and this won't happen again." : ""}</span>
        </p>
        <button
          onClick={() => run(connectCamu)}
          disabled={busy}
          className="btn-connect inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-4 text-[13px] font-bold disabled:opacity-60"
        >
          {busy && <Loader2 size={13} className="animate-spin" />} Sign in
        </button>
      </div>
    );
  }

  return (
    <div className={cx("mx-5 flex items-center gap-2 text-[12.5px] text-muted", className)}>
      <span className="size-1.5 shrink-0 rounded-full bg-safe" aria-hidden />
      <span className="min-w-0 flex-1 truncate">
        From Camu · {camu.error ? camu.error : `updated ${timeAgo(camu.syncedAt)}`}
      </span>
      <button
        onClick={async () => {
          setSpinning(true);
          await syncCollege(true);
          setSpinning(false);
        }}
        aria-label="Update from Camu now"
        className="grid size-8 shrink-0 place-items-center rounded-full text-muted"
      >
        <RefreshCw size={15} className={cx(spinning && "animate-spin")} />
      </button>
    </div>
  );
}

/** "Connect Camu": one button, Camu's own sign-in opens inside the app. */
export function ConnectCamu({ compact = false, onDone }: { compact?: boolean; onDone?: () => void }) {
  const { state, native } = useCollege();
  const { busy, run } = useBusy();
  const toast = useToast();
  const camu = state.camu;
  const [who, setWho] = useState<{ name: string; enrollment: string }>({ name: "", enrollment: "" });
  const on = !!camu?.connected && !camu.expired;

  // Signs in to MyCamu again, then re-confirms the account with whoever is now
  // signed in — so a wrong account (name, enrollment, the email that is the
  // username) is fully corrected, not just the attendance.
  async function reverify() {
    await connectCamu();
    const id = await readCamuIdentity(false);
    if ("enrollment" in id) {
      setWho({ name: id.name, enrollment: id.enrollment });
      const r = await claimWithCamu(id);
      toast.show(r.ok ? `Verified as ${id.enrollment}` : r.message);
    }
    onDone?.();
  }

  useEffect(() => {
    if (!(isNativeApp() && on)) return;
    let live = true;
    DockIn.camuIdentity()
      .then((id) => live && setWho({ name: id.name || "", enrollment: id.enrollment || "" }))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [on, camu?.syncedAt]);

  return (
    <Row
      icon={<GraduationCap size={19} />}
      done={on}
      title={on ? "Camu connected" : "Connect Camu"}
      body={
        on
          ? !camu?.subjects?.length
            ? (camu?.error ?? (camu?.syncedAt ? "You're signed in. MyCamu has no subjects for you yet." : "You're signed in. Getting your details…"))
            : `${camu.subjects.length} subjects · updated ${timeAgo(camu.syncedAt)}`
          : native
            ? "Attendance, today's classes and rooms, straight from Camu. Sign in with Microsoft, like always."
            : "Attendance, classes, mess and outpasses, straight from MyCamu."
      }
      compact={compact}
      action={
        on ? (
          <button
            onClick={() => run(() => disconnect("camu"))}
            disabled={busy}
            className="btn-disconnect h-9 shrink-0 rounded-full px-3.5 text-[13px] font-bold disabled:opacity-60"
          >
            Disconnect
          </button>
        ) : (
          <Action busy={busy} onClick={() => run(async () => { await connectCamu(); onDone?.(); })}>
            {camu?.expired ? "Sign in" : "Connect"}
          </Action>
        )
      }
    >
      {on && native && (
        <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-line pt-2.5">
          <p className="min-w-0 truncate text-[12px] text-muted">
            {who.enrollment || who.name ? (
              <>
                Signed in as <b className="font-bold text-ink">{who.name || who.enrollment}</b>
                {who.name && who.enrollment ? ` · ${who.enrollment}` : ""}
              </>
            ) : (
              "Signed into MyCamu."
            )}
          </p>
          <button
            onClick={() => run(reverify)}
            disabled={busy}
            className="shrink-0 rounded-full px-2.5 py-1 text-[12.5px] font-bold text-accent active:bg-accent-soft disabled:opacity-60"
          >
            Not you? Re-verify
          </button>
        </div>
      )}
    </Row>
  );
}

// ---------------------------------------------------------------------------
// Self-approval

/**
 * "Self-approval": the college's second MyCamu login for approving your own
 * gate pass. Typed once, here; a pass is then approved with one tap. `asking`:
 * opened because a pass is waiting for it, so the form is already up.
 */
export function ConnectApprover({ compact = false, asking = false, onDone }: { compact?: boolean; asking?: boolean; onDone?: () => void }) {
  const { native } = useCollege();
  const flags = useFlags();
  const { busy, run } = useBusy();
  const st = useApproverState();
  const [editing, setOpen] = useState(asking);
  const [typed, setUser] = useState<string | null>(null);
  const [pass, setPass] = useState("");
  const [error, setError] = useState<string | null>(null);
  const user = typed ?? st.user;
  const on = st.saved;

  // On the web / iPhone the connected MyCamu login approves passes itself, so
  // there is no second login to set up.
  if (!native) {
    return (
      <Row
        icon={<Stamp size={19} />}
        done={on}
        title={on ? "Approvals ready" : "Connect MyCamu to approve"}
        body={on ? `Tap Approve on a pass and it's done. Your MyCamu login does it${st.user ? ` · ${st.user}` : ""}.` : "The login that connects MyCamu also approves your passes."}
        compact={compact}
        action={on ? undefined : <Action busy={false} onClick={() => openWebCamu(true)}>Connect</Action>}
      />
    );
  }

  if (!flags.self_approval) return null;

  async function save() {
    setError(null);
    await run(async () => {
      const wrong = await signInApprover(user.trim(), pass);
      if (wrong) return setError(wrong);
      setPass("");
      setOpen(false);
      onDone?.();
    });
  }

  return (
    <Row
      icon={<Stamp size={19} />}
      done={on}
      title={on ? "Parents approval login on" : "Parents approval login"}
      body={
        on
          ? `Approves your passes in one tap, and keeps MyCamu signed in${st.user ? ` · ${st.user}` : ""}.`
          : "The username and password your college gave for approving passes. Type it once: DockIn approves with one tap, and MyCamu never asks you to sign in again."
      }
      compact={compact}
      action={
        on ? (
          <button
            onClick={() => run(async () => { await forgetApprover(); setUser(""); })}
            disabled={busy}
            className="btn-disconnect h-9 shrink-0 rounded-full px-3.5 text-[13px] font-bold disabled:opacity-60"
          >
            Disconnect
          </button>
        ) : (
          !editing && (
            <Action busy={false} onClick={() => setOpen(true)}>
              Set up
            </Action>
          )
        )
      }
    >
      {on && !editing && (
        <button type="button" onClick={() => setOpen(true)} className="mt-2.5 text-[12.5px] font-bold text-accent active:opacity-70">
          Edit login
        </button>
      )}
      {editing && (
        <form
          className="mt-3 space-y-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <input
            className={inputCls}
            placeholder="Approval username"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            value={user}
            onChange={(e) => setUser(e.target.value)}
            aria-label="Approval username"
          />
          <input
            className={inputCls}
            type="password"
            placeholder="Approval password"
            autoComplete="current-password"
            value={pass}
            onChange={(e) => setPass(e.target.value)}
            aria-label="Approval password"
          />
          {error && (
            <div role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-[13px] text-danger">
              <p>{error}</p>
              <button type="button" onClick={() => void openApproverPage()} className="mt-1 font-bold underline">
                Sure it&apos;s right? Sign in on MyCamu&apos;s page
              </button>
            </div>
          )}
          <button
            type="submit"
            disabled={busy || !user.trim() || !pass}
            className="btn-connect flex h-11 w-full items-center justify-center gap-2 rounded-xl text-[14.5px] font-bold disabled:opacity-50"
          >
            {busy && <Loader2 size={15} className="animate-spin" />} {busy ? "Checking with MyCamu…" : "Save"}
          </button>
          <p className="text-[12px] text-muted">Kept encrypted on this phone only. It stays through logging out, and is wiped if someone else signs in here.</p>
        </form>
      )}
    </Row>
  );
}

// ---------------------------------------------------------------------------
// LMS

export function ConnectLms({ compact = false, onDone }: { compact?: boolean; onDone?: () => void }) {
  const { state } = useCollege();
  const { busy, run } = useBusy();
  const [open, setOpen] = useState(false);
  const [user, setUser] = useState("");
  const [pass, setPass] = useState("");
  const [error, setError] = useState<string | null>(null);
  const lms: LmsState | undefined = state.lms;
  // Works on Android (native plugin) and on iPhone/web (DockIn's server bridge).
  const on = !!lms?.connected;

  async function submit() {
    setError(null);
    await run(async () => {
      try {
        await connectLms(user.trim(), pass);
        setPass("");
        setOpen(false);
        onDone?.();
      } catch (e) {
        setError(e instanceof Error ? e.message : "The LMS did not accept that.");
      }
    });
  }

  return (
    <Row
      icon={<BookOpen size={19} />}
      done={on}
      title={on ? "LMS connected" : "Connect the LMS"}
      body={
        on
          ? lms?.error
            ? lms.error
            : `${lms?.items?.length ?? 0} things to do · updated ${timeAgo(lms?.syncedAt)}`
          : "New assignments show up in Tasks by themselves, and you get a notification."
      }
      compact={compact}
      action={
        on ? (
          <button
            onClick={() => run(() => disconnect("lms"))}
            disabled={busy}
            className="btn-disconnect h-9 shrink-0 rounded-full px-3.5 text-[13px] font-bold disabled:opacity-60"
          >
            Disconnect
          </button>
        ) : (
          !open && (
            <Action busy={false} onClick={() => setOpen(true)}>
              Connect
            </Action>
          )
        )
      }
    >
      {!on && open && (
        <form
          className="mt-3 space-y-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <input
            className={inputCls}
            placeholder="LMS username"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            value={user}
            onChange={(e) => setUser(e.target.value)}
            aria-label="LMS username"
          />
          <input
            className={inputCls}
            type="password"
            placeholder="LMS password"
            autoComplete="current-password"
            value={pass}
            onChange={(e) => setPass(e.target.value)}
            aria-label="LMS password"
          />
          {error && <p className="rounded-xl bg-danger-soft px-3 py-2 text-[13px] text-danger">{error}</p>}
          <button
            type="submit"
            disabled={busy || !user.trim() || !pass}
            className="btn-connect flex h-11 w-full items-center justify-center gap-2 rounded-xl text-[14.5px] font-bold disabled:opacity-50"
          >
            {busy && <Loader2 size={15} className="animate-spin" />} Sign in to the LMS
          </button>
          <p className="text-[12px] text-muted">
            Saved encrypted on this phone only and sent to lms.bennett.edu.in, nowhere else.
          </p>
        </form>
      )}
    </Row>
  );
}

// ---------------------------------------------------------------------------

function Row({
  icon,
  done,
  title,
  body,
  action,
  compact,
  children,
}: {
  icon: ReactNode;
  done: boolean;
  title: string;
  body: string;
  action?: ReactNode;
  compact?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className={cx("account-card rounded-3xl", compact ? "p-3.5" : "p-4")}>
      <div className="flex items-start gap-3">
        <span
          className={cx(
            "grid size-10 shrink-0 place-items-center rounded-2xl",
            done ? "bg-safe-soft text-safe" : "bg-accent-soft text-accent",
          )}
        >
          {done ? <Check size={19} strokeWidth={2.5} /> : icon}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-medium">{title}</p>
          <p className="mt-0.5 text-[12.5px] leading-snug text-muted">{body}</p>
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}

function Action({ busy, onClick, children }: { busy: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      onClick={onClick}
      disabled={busy}
      className="btn-connect inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-4 text-[13px] font-bold disabled:opacity-60"
    >
      {busy && <Loader2 size={13} className="animate-spin" />}
      {children}
    </button>
  );
}
