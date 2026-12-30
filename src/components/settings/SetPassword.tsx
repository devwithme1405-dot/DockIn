"use client";

import { useState } from "react";
import { Check, Eye, EyeOff, KeyRound } from "lucide-react";
import { Button, cx, inputCls } from "@/components/ui";
import { updatePassword } from "@/lib/auth";
import { longEnough, PASSWORD_HINT } from "@/lib/password";

/**
 * Set a password without leaving the app — the easy path for an account that
 * only ever signed in with a code before. He is already signed in here, so this
 * just writes the new password onto the same account; nothing by email.
 */
export function SetPassword({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function save() {
    setBusy(true);
    setError(null);
    const err = await updatePassword(password);
    setBusy(false);
    if (err) {
      setError(err);
      return;
    }
    setDone(true);
    setTimeout(onDone, 1100);
  }

  if (done) {
    return (
      <p className="flex items-center gap-2 rounded-xl bg-safe-soft px-3.5 py-3 text-[14px] font-medium text-safe">
        <Check size={18} strokeWidth={3} /> Password saved. Use it to sign in next time.
      </p>
    );
  }

  return (
    <div>
      <p className="mb-3 text-[13.5px] text-muted">
        Set a password so you can sign in with just your email and password — no code to wait for.
      </p>
      <div className="relative">
        <input
          className={cx(inputCls, "pr-11")}
          type={show ? "text" : "password"}
          autoComplete="new-password"
          placeholder={PASSWORD_HINT}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && password.length >= 6 && void save()}
          autoFocus
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? "Hide password" : "Show password"}
          className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted"
        >
          {show ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
      <Button className="mt-4 w-full" onClick={save} disabled={busy || !longEnough(password)}>
        <KeyRound size={17} /> Save password
      </Button>
      {error && (
        <p role="alert" className="mt-3 rounded-xl bg-danger-soft px-3.5 py-2.5 text-[13.5px] text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
