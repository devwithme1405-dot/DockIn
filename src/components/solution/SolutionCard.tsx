"use client";

import { useEffect, useState } from "react";
import { Download, GraduationCap, Loader2, PenLine } from "lucide-react";
import { handOver } from "@/components/AssignmentFile";
import { CopyStudio } from "@/components/SolutionStudio";
import { dueLabel, first, size, useMyTask } from "@/components/solution/shared";
import { cx, useToast } from "@/components/ui";
import { type ChatFile, downloadChatFile, useFileCached } from "@/lib/chat";
import { readTextOnce, warmPdfEngine } from "@/lib/solution";

/**
 * A file sent as the answer to an LMS assignment. Everyone but the sender sees
 * whether they have submitted it yet, and two choices: download it as it is, or
 * put their own name on it and submit.
 */
export function SolutionCard({ f, mine, from, sentAt }: { f: ChatFile; mine: boolean; from: string; sentAt?: number }) {
  const sol = f.solution!;
  const toast = useToast();
  const { task } = useMyTask(sol);
  const [busy, setBusy] = useState(false);
  const [studio, setStudio] = useState(false);
  const saved = useFileCached(f.path);
  const done = !!task?.done;
  const ext = (f.name.split(".").pop() ?? "").toUpperCase();
  // Still to hand in: fetch the file and read it in the background, so
  // "Edit & submit" opens straight away. Only for recent solutions, once.
  useEffect(() => {
    if (done || !task || !sentAt || Date.now() - sentAt > 7 * 86_400_000) return;
    const t = window.setTimeout(() => {
      warmPdfEngine();
      void downloadChatFile(f)
        .then((blob) => readTextOnce(f.path, blob, f.name))
        .catch(() => {});
    }, 900);
    return () => window.clearTimeout(t);
  }, [done, task, sentAt, f]);

  async function download() {
    setBusy(true);
    try {
      await handOver(await downloadChatFile(f), f.name);
    } catch (e) {
      toast.show(e instanceof Error ? e.message : "Could not download it.");
    }
    setBusy(false);
  }

  return (
    <div className="my-0.5 w-[16.5rem] max-w-full overflow-hidden rounded-2xl border border-card-edge bg-bg/70">
      <div className="relative bg-gradient-to-br from-[#fff3e4] to-[#ffe2c2] px-3 pt-2.5 pb-2 dark:from-[#3b2a1b] dark:to-[#2c1f15]">
        <p className="flex items-center gap-1.5 text-[11px] font-extrabold tracking-wide text-[#b45f1e] uppercase dark:text-[#f0a25a]">
          <GraduationCap size={13} /> Assignment solution
        </p>
        <p className="mt-0.5 line-clamp-2 text-[14.5px] leading-snug font-extrabold">{sol.title}</p>
        <p className="mt-0.5 truncate text-[12px] text-muted">
          {[sol.course, sol.dueDate ? `Due ${dueLabel(sol)}` : null].filter(Boolean).join(" · ")}
        </p>
      </div>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          void download();
        }}
        className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left active:bg-black/[0.04]"
      >
        <span className={cx("grid h-10 w-9 shrink-0 place-items-center rounded-lg text-[10px] font-extrabold text-white", ext === "PDF" ? "bg-[#d64545]" : "bg-[#2b5797]")}>
          {ext || "FILE"}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13.5px] font-bold">{f.name}</span>
          <span className="block text-[11.5px] text-muted">
            {size(f.size)} · by {mine ? "you" : first(from)}
            {saved && " · on phone"}
          </span>
        </span>
      </button>

      {/* Everyone sees only their own status — the sender too. */}
      {(
        <div className="border-t border-card-edge px-2.5 pt-2 pb-2.5">
          <p className={cx("mb-2 flex items-center gap-1.5 px-0.5 text-[12px] font-bold", done ? "text-safe" : task ? "text-[#c2621d] dark:text-[#f0a25a]" : "text-muted")}>
            <span className={cx("size-2 shrink-0 rounded-full", done ? "bg-safe" : task ? "animate-pulse bg-[#e07a2c]" : "bg-muted/50")} />
            {done ? "You've already submitted this on LMS" : task ? "You haven't submitted this on LMS yet" : "Not on your LMS list"}
          </p>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void download();
              }}
              disabled={busy}
              className="btn-paper flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl text-[13px] font-bold disabled:opacity-60"
            >
              {busy ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />} Download
            </button>
            <button
              type="button"
              onPointerDown={() => warmPdfEngine()}
              onClick={(e) => {
                e.stopPropagation();
                setStudio(true);
              }}
              className="btn-leather flex h-10 flex-[1.45] items-center justify-center gap-1.5 rounded-xl text-[13px]"
            >
              <PenLine size={15} /> {done ? "Edit & resubmit" : "Edit & submit"}
            </button>
          </div>
        </div>
      )}
      {studio && (
        <CopyStudio
          fileName={f.name}
          fileSize={f.size}
          load={() => downloadChatFile(f)}
          cacheKey={f.path}
          solution={sol}
          from={mine ? "You" : from}
          onClose={() => setStudio(false)}
        />
      )}
    </div>
  );
}
