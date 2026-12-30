"use client";

import type { BackupCheck } from "@/components/settings/check";
import { Download } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import type { SheetName } from "@/components/settings/choices";
import { Button, ConfirmSheet, Sheet, cx } from "@/components/ui";

interface LogoutSheetProps {
  backup: BackupCheck;
  busy: boolean;
  close: () => void;
  download: () => Promise<void>;
  leave: () => Promise<void>;
  sheet: SheetName;
  signedIn: boolean;
}

export function LogoutSheet({ backup, busy, close, download, leave, sheet, signedIn }: LogoutSheetProps) {
  return (
    <ConfirmSheet
      open={sheet === "logout"}
      title="Log out of DockIn?"
      confirmLabel={backup === "failed" ? "Log out anyway" : signedIn ? "Log out" : "Log out and erase"}
      onConfirm={leave}
      onClose={close}
      busy={busy || backup === "checking"}
      extra={
        !signedIn && (
          <Button variant="secondary" className="w-full" onClick={download}>
            <Download size={17} /> Download backup first
          </Button>
        )
      }
    >
      {signedIn ? (
        <>
          <p>
            You will go back to the welcome screen. Your data stays safe in your account and returns when you sign
            in again.
          </p>
          <p
            className={cx(
              "rounded-xl px-3 py-2 text-[13.5px]",
              backup === "failed" ? "bg-danger-soft text-danger" : "bg-surface-2",
            )}
            aria-live="polite"
          >
            {backup === "checking" && "Backing up your latest changes…"}
            {backup === "ok" && "Everything is backed up."}
            {backup === "failed" && "Your latest changes could not be uploaded (no internet?). Logging out now will lose them."}
          </p>
        </>
      ) : (
        <p>
          You are not signed in, so your data lives only on this phone. Logging out erases it and returns you to the
          welcome screen. Download a backup first if you want to keep it.
        </p>
      )}
    </ConfirmSheet>
  );
}

interface DeleteSheetProps {
  busy: boolean;
  close: () => void;
  delErr: string | null;
  delPass: string;
  removeAccount: () => Promise<void>;
  setDelPass: Dispatch<SetStateAction<string>>;
  sheet: SheetName;
}

export function DeleteSheet({ busy, close, delErr, delPass, removeAccount, setDelPass, sheet }: DeleteSheetProps) {
  return (
    <Sheet open={sheet === "delete"} onClose={close} title="Delete account permanently">
      <p className="text-[14px] leading-relaxed text-muted">
        This erases your account and everything in it from the server — attendance, tasks and settings — and cannot
        be undone. Camu and the LMS are disconnected on this phone, and your username frees up to be used again.
      </p>
      <label className="mt-4 block text-[13px] font-semibold text-muted">Enter your password to confirm</label>
      <input
        type="password"
        value={delPass}
        onChange={(e) => setDelPass(e.target.value)}
        placeholder="Your password"
        autoComplete="current-password"
        className="mt-1.5 w-full rounded-2xl border-[1.5px] border-card-edge bg-card px-4 py-3 text-[15px] outline-none focus:border-danger"
      />
      {delErr && (
        <p className="mt-2 text-[13px] font-medium text-danger" aria-live="polite">
          {delErr}
        </p>
      )}
      <div className="mt-4 flex gap-2.5">
        <button onClick={close} disabled={busy} className="btn-paper h-12 flex-1 rounded-2xl text-[15px] font-bold">
          Cancel
        </button>
        <button
          onClick={removeAccount}
          disabled={busy || !delPass}
          className="h-12 flex-1 rounded-2xl bg-danger text-[15px] font-bold text-white disabled:opacity-50"
        >
          {busy ? "Deleting…" : "Delete forever"}
        </button>
      </div>
    </Sheet>
  );
}
