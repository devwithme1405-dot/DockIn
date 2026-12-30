"use client";

import type { ToastApi } from "@/components/ui";
import { Download, Target } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import { Ring } from "@/components/campus/Ring";
import { WhatIf } from "@/components/campus/attendance/Planner";
import { TEXT } from "@/components/campus/attendance/rows";
import { Seg, pctText } from "@/components/campus/bits";
import type { Sem } from "@/components/campus/useSem";
import { cx } from "@/components/ui";
import type { PastSemester, Term } from "@/lib/campus/semester";
import { DockIn, isNativeApp } from "@/lib/native";
import type { AttendanceState } from "@/lib/types";

interface OverallProps {
  fromCamu: boolean;
  headline: { pct: number | null; line: string; };
  left: number | null;
  missing: { term: Term; label: string; } | null;
  old: PastSemester | null;
  onTarget: () => void;
  over: boolean;
  picked: string;
  sem: Sem;
  setPicked: Dispatch<SetStateAction<string>>;
  setTyping: Dispatch<SetStateAction<boolean>>;
  shownN: { present: number; total: number; };
  tabs: [string, string][];
  target: number;
  toast: ToastApi;
  tone: AttendanceState;
  totals: { present: number; total: number; };
}

export function Overall({ fromCamu: camu, headline, left, missing, old, onTarget, over, picked, sem, setPicked, setTyping, shownN, tabs, target, toast, tone, totals }: OverallProps) {
  // Only the Android app can open MyCamu's own page and read an old semester off it.
  const fromCamu = camu && isNativeApp();
  return (
    <header className="px-5 pt-[calc(var(--sat)+0.7rem)] pb-12" style={{ background: tone === "danger" ? "var(--hall-low)" : tone === "warn" ? "var(--hall-line)" : "var(--hallbg)" }}>
      <div className="flex min-h-11 items-center gap-3">
        <h1 className="cp-say min-w-0 flex-1">Attendance</h1>
        <button type="button" onClick={onTarget} className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-bg px-4 text-[14.5px] font-bold" aria-label={`Target ${target}%. Change`}>
          <Target size={17} /> {target}%
        </button>
      </div>
      {tabs.length > 0 && (
        <Seg label="Semester" value={old || missing ? picked : "now"} onChange={setPicked} options={[["now", sem.name] as [string, string], ...tabs]} className="cp-seg-on mt-3" />
      )}
      {!missing && (
        <div className="mt-5">
          <div className="flex items-center gap-5">
            <Ring pct={headline.pct} target={target} tone={tone} size={148} width={16} label={headline.pct === null ? "Nothing marked yet" : `${pctText(headline.pct, target)}, target ${target}%`}>
              <span className={cx("cp-num text-[40px]", TEXT[tone] === "text-muted" ? "" : TEXT[tone])}>{headline.pct === null ? "0%" : pctText(headline.pct, target)}</span>
            </Ring>
            <div className="min-w-0 flex-1">
              <p className="text-[21px] leading-[1.15] font-bold tracking-[-0.02em]">{headline.line}</p>
              <p className="mt-1.5 text-[15.5px] text-muted">
                {shownN.total ? (
                  <>
                    <b className="text-text tnum">{shownN.present}</b> of <b className="text-text tnum">{shownN.total}</b> classes attended
                  </>
                ) : (
                  `Target ${target}%`
                )}
              </p>
            </div>
          </div>
        </div>
      )}
      {missing && (
        <div className="mt-5">
          <p className="text-[19px] font-bold">{headline.line}</p>
          <p className="mt-1 text-[15px] leading-snug text-muted">
            {fromCamu ? `MyCamu still has it. Open its attendance page here, choose ${missing.label}, and DockIn saves what it shows.` : "Type the final numbers once and they stay here."}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {fromCamu && (
              <button
                type="button"
                onClick={() => {
                  const n = Number(missing.label.slice(4));
                  void DockIn.openCamu({ path: "/", sem: n, note: `Open Attendance and choose Semester ${n}. DockIn saves it by itself.` }).catch((e: Error) => toast.show(e.message || "Could not open MyCamu"));
                }}
                className="btn-leather inline-flex h-12 items-center gap-2 rounded-full px-5 text-[15.5px]"
              >
                <Download size={18} /> Get it from MyCamu
              </button>
            )}
            <button type="button" onClick={() => setTyping(true)} className={cx("inline-flex h-12 items-center gap-2 rounded-full px-5 text-[15.5px] font-bold", fromCamu ? "bg-bg" : "btn-leather")}>
              {fromCamu ? "Type it" : `Add ${missing.label}`}
            </button>
          </div>
        </div>
      )}
      {!missing && !old && !over && <WhatIf key={sem.now.key} present={totals.present} total={totals.total} left={left} target={target} />}
    </header>
  );
}
