"use client";

import type { SyncStatus } from "@/lib/sync";
import { Cloud, Download, KeyRound } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import type { SheetName } from "@/components/settings/choices";
import { Button, Sheet, cx } from "@/components/ui";
import { accountName } from "@/lib/auth";
import type { Session } from "@supabase/supabase-js";

interface BackupSheetProps {
  close: () => void;
  download: () => Promise<void>;
  session: Session | null;
  setSheet: Dispatch<SetStateAction<SheetName>>;
  sheet: SheetName;
  signedIn: boolean;
  sync: SyncStatus;
  syncLine: string;
}

export function BackupSheet({ close, download, session, setSheet, sheet, signedIn, sync, syncLine }: BackupSheetProps) {
  return (
    <Sheet open={sheet === "backup"} onClose={close} title="Backup & Sync">
      {signedIn ? (
        <>
          <p className="flex items-center gap-2.5 text-[14px]" aria-live="polite">
            <Cloud size={17} className={sync.state === "error" ? "text-danger" : "text-accent"} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{accountName(session?.user.email)}</span>
              <span className={cx("block text-[12.5px]", sync.state === "error" ? "text-danger" : "text-muted")}>
                {syncLine}
              </span>
            </span>
          </p>
          <button
            onClick={() => setSheet("password")}
            className="mt-3 flex w-full items-center gap-2.5 border-t border-line pt-3 text-[14px] text-accent"
          >
            <KeyRound size={16} /> Set or change password
          </button>
        </>
      ) : (
        <>
          <p className="text-[14px] text-muted">Sign in to back your data up and use DockIn on more than one phone.</p>
          <Button className="mt-3" size="sm" onClick={() => setSheet("signin")}>
            Sign in
          </Button>
        </>
      )}
      <Button variant="secondary" className="mt-4 mb-2 w-full" onClick={download}>
        <Download size={17} /> Download a copy of my data
      </Button>
    </Sheet>
  );
}
