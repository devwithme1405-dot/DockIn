"use client";

import { Check, Copy, ScanLine, Share2 } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import { QrCode } from "@/components/QrCode";
import type { SheetName } from "@/components/circle/words";
import { Avatar, Button, Sheet, cx, inputCls } from "@/components/ui";
import { cleanCode } from "@/lib/social";
import type { Profile } from "@/lib/types";

interface MyQrSheetProps {
  busy: boolean;
  code: string | null;
  copied: boolean;
  copyCode: () => Promise<void>;
  link: string;
  lookUp: () => Promise<void>;
  myProfile: Profile | null | undefined;
  setScanning: Dispatch<SetStateAction<boolean>>;
  setSheet: Dispatch<SetStateAction<SheetName>>;
  setTyped: Dispatch<SetStateAction<string>>;
  shareLink: () => Promise<void>;
  sheet: SheetName;
  typed: string;
}

export function MyQrSheet({ busy, code, copied, copyCode, link, lookUp, myProfile, setScanning, setSheet, setTyped, shareLink, sheet, typed }: MyQrSheetProps) {
  return (
    <Sheet open={sheet === "me"} onClose={() => setSheet(null)} title="My QR">
      {/* A pass, not a form: your face, a QR with light running round it, your code. */}
      <div className="sunset relative overflow-hidden rounded-[28px] px-5 pt-5 pb-5 text-center">
        <span className="blob anim-float -top-10 -left-8 size-32" aria-hidden />
        <span className="blob anim-float -right-10 bottom-16 size-28 opacity-70" style={{ "--d": "-2s" } as React.CSSProperties} aria-hidden />
        <div className="relative flex items-center justify-center gap-2.5">
          <span className="rounded-full ring-2 ring-surface">
            <Avatar name={myProfile?.name || "You"} avatar={myProfile?.avatar} size={40} />
          </span>
          <span className="min-w-0 text-left">
            <span className="block truncate text-[16px] leading-tight font-extrabold">{myProfile?.name || "You"}</span>
            <span className="block text-[12px] font-medium text-muted">on DockIn</span>
          </span>
        </div>

        <div className="relative mx-auto mt-4 grid w-fit place-items-center">
          <span className="anim-halo absolute -inset-5 rounded-[40px] bg-[#f3c58f]/30 blur-2xl" aria-hidden />
          <div className="ring-spin relative rounded-[26px] p-[3px] shadow-[0_18px_34px_-14px_rgba(60,20,0,0.75)]">
            <div className="grid min-h-[196px] min-w-[196px] place-items-center rounded-[23px] bg-white">
              {code ? <QrCode value={link} size={180} /> : <span className="size-[180px] animate-pulse rounded-2xl bg-black/5" />}
            </div>
          </div>
        </div>

        <button
          onClick={copyCode}
          disabled={!code}
          className="relative mt-4 inline-flex items-center gap-2 rounded-full bg-surface px-4 py-1.5 ring-1 ring-card-edge active:scale-95"
          aria-label="Copy my code"
        >
          <span className="font-mono text-[22px] font-bold tracking-[0.22em] tabular-nums">{code ?? "········"}</span>
          {copied ? <Check size={17} /> : <Copy size={16} className="opacity-80" />}
        </button>
        <p className="relative mt-2 text-[12.5px] text-muted">Friends scan this or type the code. Nobody finds you any other way.</p>
      </div>

      <div className="mt-3.5 flex gap-2.5">
        <Button variant="secondary" className="flex-1" onClick={() => { setSheet(null); setScanning(true); }}>
          <ScanLine size={17} /> Scan a QR
        </Button>
        <Button className="flex-1" onClick={shareLink} disabled={!code}>
          <Share2 size={17} /> Share link
        </Button>
      </div>

      <p className="mt-5 mb-1.5 text-[13px] font-medium text-muted">Or add someone by their code</p>
      <div className="flex gap-2.5">
        <input
          className={cx(inputCls, "font-mono tracking-[0.2em] uppercase")}
          value={typed}
          onChange={(e) => setTyped(cleanCode(e.target.value).slice(0, 8))}
          onKeyDown={(e) => e.key === "Enter" && void lookUp()}
          placeholder="ABCD1234"
          autoCapitalize="characters"
          autoComplete="off"
        />
        <Button onClick={lookUp} disabled={typed.length < 8 || busy}>
          Find
        </Button>
      </div>
    </Sheet>
  );
}
