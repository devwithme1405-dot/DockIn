"use client";

import { ExternalLink, RefreshCw, Send, XCircle } from "lucide-react";
import { Clashes } from "@/components/outpass/Clashes";
import type { PassDraft } from "@/lib/outpass";
import type { CamuPass } from "@/lib/v3/camuPass";
import { sendToCamu } from "@/lib/v3/passSend";

interface SendBarProps {
  blockers: CamuPass[] | null;
  busy: boolean;
  campus: boolean;
  checkClashes: (p?: PassDraft) => void;
  d: PassDraft;
  reasonOf: (r: string) => string;
  refusal: string | null;
  save: (toCamu: boolean) => Promise<void>;
  straight: boolean;
}

export function SendBar({ blockers, busy, campus, checkClashes, d, reasonOf, refusal, save, straight }: SendBarProps) {
  return (
    <div className={campus ? "cp-opbar" : "glass-bar fixed inset-x-0 bottom-0 z-10 mx-auto flex w-full max-w-md flex-wrap gap-2 px-4 pt-2.5 pb-[max(0.875rem,var(--sab))]"}>
    {refusal && (
      <div className="anim-pop mb-2 basis-full rounded-2xl border-[1.5px] border-danger/50 bg-danger-soft p-3" role="alert">
        <p className="flex items-center gap-1.5 text-[13.5px] font-extrabold text-danger">
          <XCircle size={16} /> MyCamu didn&apos;t take it
        </p>
        <p className="mt-1 text-[13px]">{refusal}</p>
        {!!blockers?.length && (
          <div className="mt-2">
            <Clashes blockers={blockers} onChange={() => checkClashes()} />
          </div>
        )}
        <button
          type="button"
          onClick={() => void sendToCamu({ ...d, reason: reasonOf(d.reason) })}
          className="btn-paper lip-sm mt-2 inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-[12.5px]"
        >
          <ExternalLink size={14} /> Open MyCamu
        </button>
      </div>
    )}
      <button type="button" disabled={busy} onClick={() => void save(false)} className="btn-paper h-12 flex-1 rounded-2xl text-[14.5px] font-bold">
        Save only
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={() => void save(true)}
        className="btn-leather inline-flex h-12 flex-[1.7] items-center justify-center gap-2 rounded-2xl text-[15px]"
      >
        {busy ? <RefreshCw size={17} className="animate-spin" /> : <Send size={17} />}{" "}
        {busy && straight ? "Sending to MyCamu…" : straight ? "Submit to MyCamu" : "Make the pass"}
      </button>
    </div>
  );
}
