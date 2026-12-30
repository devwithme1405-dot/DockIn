"use client";

import { useState } from "react";
import { Eye, EyeOff, Loader2, ShieldCheck } from "lucide-react";

/**
 * MyCamu's email and password, typed into DockIn: the way in for iPhone and the
 * browser, where MyCamu's own page cannot be opened inside the app. `onLogin`
 * answers with what went wrong, or null.
 */
export function CamuLoginForm({ action, busyLabel, onLogin }: { action: string; busyLabel: string; onLogin: (email: string, password: string) => Promise<string | null> }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (busy || !email.trim() || !password) return;
        (document.activeElement as HTMLElement | null)?.blur(); // the keyboard goes, so the answer can be seen
        setBusy(true);
        setError(null);
        void onLogin(email.trim(), password)
          .then(setError)
          .finally(() => setBusy(false));
      }}
    >
      <label className="block text-left">
        <span className="mb-1 block text-[12.5px] font-semibold text-muted">MyCamu email or username</span>
        <input value={email} onChange={(e) => setEmail(e.target.value)} type="text" autoCapitalize="none" autoCorrect="off" autoComplete="username" inputMode="email" enterKeyHint="next" className="field h-12 w-full px-3.5 text-[16px]" />
      </label>
      <label className="mt-3 block text-left">
        <span className="mb-1 block text-[12.5px] font-semibold text-muted">MyCamu password</span>
        <span className="relative block">
          <input value={password} onChange={(e) => setPassword(e.target.value)} type={show ? "text" : "password"} autoCapitalize="none" autoCorrect="off" autoComplete="current-password" enterKeyHint="go" className="field h-12 w-full pr-12 pl-3.5 text-[16px]" />
          <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"} className="absolute inset-y-0 right-0 grid w-12 place-items-center text-muted">
            {show ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </span>
      </label>
      {error && (
        <p role="alert" className="mt-3 rounded-xl bg-danger-soft px-3 py-2 text-left text-[13px] font-semibold text-danger">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy || !email.trim() || !password} className="btn-leather mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-[15px] disabled:opacity-50">
        {busy ? <Loader2 size={17} className="animate-spin" /> : <ShieldCheck size={17} />} {busy ? busyLabel : action}
      </button>
      <p className="mt-3 flex items-start gap-1.5 text-left text-[11.5px] leading-relaxed text-muted">
        <ShieldCheck size={13} className="mt-0.5 shrink-0" />
        Kept encrypted on DockIn&apos;s server, used only to talk to MyCamu for you. Disconnect any time in Profile.
      </p>
    </form>
  );
}

/** Which of the two MyCamu logins this is, said the same way everywhere. */
export const WHICH_LOGIN = (
  <>
    Use the MyCamu login that has an <b>email and a password</b> (the one parents approve passes with), not &ldquo;Sign in with Microsoft&rdquo;.
  </>
);
