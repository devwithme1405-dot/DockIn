"use client";

import { QrCode as QrIcon, ScanLine } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import { ShareForm } from "@/components/ShareParts";
import type { SheetName, Tab } from "@/components/circle/words";
import { Avatar, Button, ConfirmSheet, Field, Sheet, cx, inputCls } from "@/components/ui";
import { cleanCode, type CodePreview } from "@/lib/social";
import type { Friend, Group, Subject } from "@/lib/types";

interface AddFriendSheetProps {
  busy: boolean;
  code: string | null;
  lookUp: () => Promise<void>;
  setScanning: Dispatch<SetStateAction<boolean>>;
  setSheet: Dispatch<SetStateAction<SheetName>>;
  setTyped: Dispatch<SetStateAction<string>>;
  sheet: SheetName;
  typed: string;
}

export function AddFriendSheet({ busy, code, lookUp, setScanning, setSheet, setTyped, sheet, typed }: AddFriendSheetProps) {
  return (
    <Sheet open={sheet === "add"} onClose={() => setSheet(null)} title="Add a friend">
      <Field label="Their code">
        <input
          className={cx(inputCls, "font-mono tracking-[0.2em] uppercase")}
          value={typed}
          onChange={(e) => setTyped(cleanCode(e.target.value).slice(0, 8))}
          onKeyDown={(e) => e.key === "Enter" && void lookUp()}
          placeholder="ABCD1234"
          autoCapitalize="characters"
          autoComplete="off"
          autoFocus
        />
      </Field>
      <Button className="w-full" onClick={lookUp} disabled={typed.length < 8 || busy}>
        Look up
      </Button>
      <div className="mt-3 grid grid-cols-2 gap-2.5">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            setSheet(null);
            setScanning(true);
          }}
        >
          <ScanLine size={16} /> Scan their QR
        </Button>
        <Button variant="secondary" size="sm" onClick={() => setSheet("me")} disabled={!code}>
          <QrIcon size={16} /> Show my QR
        </Button>
      </div>
    </Sheet>
  );
}

interface ShareWorkSheetProps {
  accepted: Friend[];
  groups: Group[] | undefined;
  refresh: () => Promise<void>;
  setSheet: Dispatch<SetStateAction<SheetName>>;
  setTab: Dispatch<SetStateAction<Tab>>;
  sheet: SheetName;
  subjects: Subject[] | undefined;
}

export function ShareWorkSheet({ accepted, groups, refresh, setSheet, setTab, sheet, subjects }: ShareWorkSheetProps) {
  return (
    <Sheet open={sheet === "share"} onClose={() => setSheet(null)} title="Share an assignment">
      <ShareForm
        groups={groups ?? []}
        subjects={subjects ?? []}
        friends={accepted}
        onDone={() => {
          setSheet(null);
          setTab("work");
          void refresh();
        }}
      />
    </Sheet>
  );
}

interface ConfirmFriendSheetProps {
  busy: boolean;
  confirmAdd: () => Promise<void>;
  preview: CodePreview | null;
  setSheet: Dispatch<SetStateAction<SheetName>>;
  sheet: SheetName;
}

export function ConfirmFriendSheet({ busy, confirmAdd, preview, setSheet, sheet }: ConfirmFriendSheetProps) {
  return (
    <ConfirmSheet
      open={sheet === "confirm"}
      title="Add this person?"
      confirmLabel="Send request"
      tone="primary"
      onConfirm={confirmAdd}
      onClose={() => setSheet("me")}
      busy={busy}
    >
      {preview && (
        <div className="flex items-center gap-3 rounded-2xl bg-surface-2 p-3.5">
          <Avatar name={preview.name} avatar={preview.avatar} size={46} />
          <div className="min-w-0">
            <p className="truncate font-medium text-text">{preview.name}</p>
            <p className="truncate text-[12.5px]">
              {[preview.branch, preview.year ? `Year ${preview.year}` : null]
                .filter(Boolean)
                .join(" · ") || "Student"}
            </p>
          </div>
        </div>
      )}
      <p>They see your name, your picture and anything you choose to share.</p>
    </ConfirmSheet>
  );
}

interface JoinGroupSheetProps {
  busy: boolean;
  enterGroup: () => Promise<void>;
  setSheet: Dispatch<SetStateAction<SheetName>>;
  setTyped: Dispatch<SetStateAction<string>>;
  sheet: SheetName;
  typed: string;
}

export function JoinGroupSheet({ busy, enterGroup, setSheet, setTyped, sheet, typed }: JoinGroupSheetProps) {
  return (
    <Sheet open={sheet === "joinGroup"} onClose={() => setSheet(null)} title="Join a group">
      <Field label="Group code">
        <input
          className={cx(inputCls, "font-mono tracking-[0.2em] uppercase")}
          value={typed}
          onChange={(e) => setTyped(cleanCode(e.target.value).slice(0, 6))}
          onKeyDown={(e) => e.key === "Enter" && void enterGroup()}
          placeholder="AB12CD"
          autoCapitalize="characters"
          autoComplete="off"
          autoFocus
        />
      </Field>
      <Button className="w-full" onClick={enterGroup} disabled={typed.length < 6 || busy}>
        Join
      </Button>
    </Sheet>
  );
}
