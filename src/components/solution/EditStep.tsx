"use client";

import type { FileText as DocText } from "@/lib/solution";
import type { ToastApi } from "@/components/ui";
import { AlertTriangle, ChevronRight, FileText, GraduationCap, PenLine, ScanLine, Sparkles } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import { FormatTile, Section, SwapRow } from "@/components/solution/SwapRow";
import { dueLabel, first, size } from "@/components/solution/shared";
import { cx } from "@/components/ui";
import { SOLUTION_MAX, canMakePdf, type OutFormat } from "@/lib/solution";
import type { Task } from "@/lib/types";

interface EditStepProps {
  fail: { msg: string; webOnly?: boolean | undefined; draft?: boolean | undefined; at: "load" | "make" | "submit"; } | null;
  fileName: string;
  fileSize: number;
  format: OutFormat;
  from: string | undefined;
  info: DocText | null;
  me: { name: string; roll: string; };
  nameHits: number;
  nameIdeas: string[];
  needName: boolean;
  needRoll: boolean;
  own: boolean;
  ownOther: { name: string; roll: string; };
  readable: boolean;
  rollHits: number;
  rollIdeas: string[];
  setFormat: Dispatch<SetStateAction<OutFormat>>;
  setMine: Dispatch<SetStateAction<{ name: string; roll: string; } | null>>;
  setPicking: Dispatch<SetStateAction<boolean>>;
  setTheirEdit: Dispatch<SetStateAction<{ name: string; roll: string; } | null>>;
  src: { blob: Blob; info: DocText | null; };
  swapping: boolean;
  task: Task | null;
  their: { name: string; roll: string; };
  theirHits: number;
  toast: ToastApi;
}

export function EditStep({ fail, fileName, fileSize, format, from, info, me, nameHits, nameIdeas, needName, needRoll, own, ownOther, readable, rollHits, rollIdeas, setFormat, setMine, setPicking, setTheirEdit, src, swapping, task, their, theirHits, toast }: EditStepProps) {
  return (
    <div className="anim-pop space-y-4">
      {!own && (
        <p className="flex items-center gap-2.5 rounded-2xl bg-surface-2 px-3.5 py-2.5 text-[13px]">
          <Sparkles size={16} className="shrink-0 text-mess" />
          <span>
            <b>{first(from ?? "A friend")}</b> sent this. DockIn swaps in your name and enrollment — nothing else changes.
          </span>
        </p>
      )}

      <Section label="Submitting to">
        <button onClick={() => setPicking(true)} className="flex w-full items-center gap-3 rounded-2xl border-[1.5px] border-card-edge bg-card px-3.5 py-3 text-left active:scale-[0.99]">
          <span className={cx("grid size-10 shrink-0 place-items-center rounded-xl", task ? "bg-[#e07a2c] text-white" : "bg-surface-2 text-muted")}>
            <GraduationCap size={19} />
          </span>
          <span className="min-w-0 flex-1">
            {task ? (
              <>
                <span className="block truncate text-[14.5px] font-bold">{task.title}</span>
                <span className="block truncate text-[12px] text-muted">{[task.notes, dueLabel(task)].filter(Boolean).join(" · ")}</span>
              </>
            ) : (
              <>
                <span className="block text-[14.5px] font-bold">Pick the assignment</span>
                <span className="block text-[12px] text-muted">{own ? "Your LMS assignment for this file" : "Couldn't match it on your LMS"}</span>
              </>
            )}
          </span>
          <span className="shrink-0 text-[12.5px] font-bold text-mess">{task ? "Change" : "Pick"}</span>
        </button>
        {task?.done && <p className="mt-1.5 px-1 text-[12px] text-muted">Already submitted — submitting again replaces your file on the LMS.</p>}
      </Section>

      {!own && info?.scanned && (
        <p className="flex gap-2.5 rounded-2xl bg-orange/10 px-3.5 py-3 text-[13px] leading-snug">
          <ScanLine size={17} className="mt-0.5 shrink-0 text-mess" />
          <span>
            This PDF is a scan (photos of pages), so the name inside can&apos;t be changed. You can still submit it exactly as it is.
          </span>
        </p>
      )}

      {swapping && (
        <Section label={own ? "Someone else's name is in this file — put yours in?" : "Names in the file"}>
          <div className="rounded-2xl border-[1.5px] border-card-edge bg-card p-3">
            <SwapRow
              label="Name"
              theirs={their.name}
              onTheirs={(v) => setTheirEdit({ ...their, name: v })}
              ideas={nameIdeas}
              found={nameHits}
              value={me.name}
              onChange={(v) => setMine({ ...me, name: v })}
              placeholder="Your full name"
              need={needName}
            />
            <div className="my-3 h-px bg-line" />
            <SwapRow
              label="Enrollment"
              theirs={their.roll}
              onTheirs={(v) => setTheirEdit({ ...their, roll: v.toUpperCase() })}
              ideas={rollIdeas}
              found={rollHits}
              value={me.roll}
              onChange={(v) => setMine({ ...me, roll: v.toUpperCase() })}
              placeholder="Your enrollment no."
              need={needRoll}
              mono
            />
          </div>
          {theirHits === 0 ? (
            <p className="mt-2 flex gap-2 rounded-2xl bg-orange/10 px-3.5 py-2.5 text-[12.5px] leading-snug">
              <AlertTriangle size={15} className="mt-0.5 shrink-0 text-mess" />
              <span>
                Neither is written in this file, so nothing would change. Type their name and enrollment <b>exactly as the file shows them</b> in the top boxes
                {nameIdeas.length || rollIdeas.length ? " — or tap one the file has" : ""}.
              </span>
            </p>
          ) : (
            <p className="mt-1.5 px-1 text-[12px] text-muted">Your details are saved for next time — edit them here whenever you need.</p>
          )}
        </Section>
      )}

      {own && readable && !swapping && (
        // My own file with no other name found: I can still change one in it.
        <button
          type="button"
          onClick={() => setTheirEdit({ name: ownOther.name, roll: ownOther.roll })}
          className="flex w-full items-center gap-2.5 rounded-2xl border-[1.5px] border-dashed border-card-edge px-3.5 py-2.5 text-left text-[13px] active:scale-[0.99]"
        >
          <PenLine size={16} className="shrink-0 text-mess" />
          <span className="min-w-0 flex-1">
            <b>Change a name in it</b>
            <span className="block text-[12px] text-muted">Put your name and enrollment in place of what the file has</span>
          </span>
          <ChevronRight size={16} className="shrink-0 text-muted" />
        </button>
      )}

      {info?.kind === "docx" && (
        <Section label="Hand in as">
          <div className="grid grid-cols-2 gap-2">
            <FormatTile on={format === "keep"} onClick={() => setFormat("keep")} badge="DOCX" tint="bg-[#2b5797]" title="Word file" sub="Keep it as it is" />
            <FormatTile
              on={format === "pdf"}
              onClick={() => (canMakePdf() ? setFormat("pdf") : toast.show("Turning Word into PDF works in the DockIn app."))}
              badge="PDF"
              tint="bg-[#d64545]"
              title="PDF"
              sub={canMakePdf() ? "Converted on your phone" : "In the app"}
              dim={!canMakePdf()}
            />
          </div>
        </Section>
      )}

      <p className="flex items-center gap-2 px-1 text-[12px] text-muted">
        <FileText size={14} className="shrink-0" /> {fileName} · {size(src.blob.size || fileSize)}
        {(src.blob.size || fileSize) > SOLUTION_MAX && info ? " · will be compressed to 5 MB" : ""}
      </p>
      {fail?.at === "make" && <p className="rounded-2xl bg-danger/10 px-3.5 py-2.5 text-[13px] text-danger">{fail.msg}</p>}
    </div>
  );
}
