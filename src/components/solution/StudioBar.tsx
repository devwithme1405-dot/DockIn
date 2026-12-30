"use client";

import { ArrowLeft, Check, Download, ExternalLink, Eye, RotateCcw, Send, Sparkles, Users } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import { handOver } from "@/components/AssignmentFile";
import { LMS_HOME } from "@/components/solution/shared";
import type { Phase } from "@/components/solution/phase";
import type { CollegeState } from "@/lib/native";
import type { MyCopy } from "@/lib/solution";
import type { Task } from "@/lib/types";

interface StudioBarProps {
  canSubmit: boolean;
  copy: MyCopy | null;
  fail: { msg: string; webOnly?: boolean | undefined; draft?: boolean | undefined; at: "load" | "make" | "submit"; } | null;
  make: () => Promise<void>;
  needName: boolean;
  needRoll: boolean;
  onClose: () => void;
  own: boolean;
  phase: "setup" | "preview" | "done" | "failed";
  setPhase: Dispatch<SetStateAction<Phase>>;
  setSharing: Dispatch<SetStateAction<boolean>>;
  sharedTo: number;
  state: CollegeState;
  submit: () => Promise<void>;
  swapping: boolean;
  task: Task | null;
  theirHits: number;
}

export function StudioBar({ canSubmit, copy, fail, make, needName, needRoll, onClose, own, phase, setPhase, setSharing, sharedTo, state, submit, swapping, task, theirHits }: StudioBarProps) {
  return (
    <footer className="solid-bar absolute inset-x-0 bottom-0 rounded-none border-x-0 border-b-0 px-4 pt-3 pb-[max(1rem,var(--sab))]">
      {phase === "setup" && (
        <button
          onClick={() => void make()}
          disabled={needName || needRoll}
          className="btn-leather flex h-13 w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-[16px] disabled:opacity-50"
        >
          <Sparkles size={18} /> {swapping ? (theirHits ? "Make my copy" : "Use it unchanged") : own ? "Get it ready" : "Use this file"}
        </button>
      )}
      {phase === "preview" && copy && (
        <div className="space-y-2">
          {canSubmit ? (
            <>
              <button onClick={() => void submit()} className="btn-leather flex h-13 w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-[16px]">
                <Send size={18} /> Submit to LMS
              </button>
            </>
          ) : (
            <p className="rounded-2xl bg-surface-2 px-3.5 py-2.5 text-[12.5px] leading-snug text-muted">
              {!state.lms?.connected
                ? "Connect your LMS (Profile → College accounts) to submit from here."
                : "Pick the assignment (go back) to submit from here."}
            </p>
          )}
          <div className="flex gap-2">
            <button onClick={() => setPhase("setup")} className="btn-paper flex h-11 flex-1 items-center justify-center gap-1.5 rounded-2xl text-[13.5px] font-bold">
              <ArrowLeft size={15} /> Back
            </button>
            <button onClick={() => void handOver(copy.blob, copy.name)} className="btn-paper flex h-11 flex-[1.3] items-center justify-center gap-1.5 rounded-2xl text-[13.5px] font-bold">
              <Eye size={15} /> Open / save
            </button>
          </div>
        </div>
      )}
      {phase === "done" && (
        <div className="space-y-2">
          {copy && task && (
            <button
              onClick={() => setSharing(true)}
              className="btn-paper flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-[14.5px] font-bold"
            >
              <Users size={17} /> {sharedTo ? `Shared with ${sharedTo} — share with more` : "Share this assignment with friends"}
            </button>
          )}
          <button onClick={onClose} className="btn-leather flex h-13 w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-[16px]">
            <Check size={18} /> Done
          </button>
        </div>
      )}
      {phase === "failed" && (
        <div className="space-y-2">
          {fail?.at === "submit" && !fail.webOnly && (
            <button onClick={() => void submit()} className="btn-leather flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-[15px]">
              <RotateCcw size={17} /> Try again
            </button>
          )}
          <div className="flex gap-2">
            {copy && (
              <button onClick={() => void handOver(copy.blob, copy.name)} className="btn-paper flex h-11 flex-1 items-center justify-center gap-1.5 rounded-2xl text-[13.5px] font-bold">
                <Download size={15} /> Save file
              </button>
            )}
            {fail?.at === "submit" ? (
              <a href={task?.url || LMS_HOME} target="_blank" rel="noreferrer" className="btn-paper flex h-11 flex-1 items-center justify-center gap-1.5 rounded-2xl text-[13.5px] font-bold">
                Open LMS <ExternalLink size={14} />
              </a>
            ) : (
              <button onClick={onClose} className="btn-paper flex h-11 flex-1 items-center justify-center rounded-2xl text-[13.5px] font-bold">
                Close
              </button>
            )}
          </div>
        </div>
      )}
    </footer>
  );
}
