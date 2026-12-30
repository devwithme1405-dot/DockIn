"use client";

import { AlertTriangle, Check, Eye } from "lucide-react";
import { handOver } from "@/components/AssignmentFile";
import { marked, size } from "@/components/solution/shared";
import { cx } from "@/components/ui";
import { makeCopy } from "@/lib/solution";

export function Preview({
  copy,
  original,
  marks,
  leftover,
  swapped,
  scanned,
  theirName,
}: {
  copy: Awaited<ReturnType<typeof makeCopy>>;
  original: string;
  marks: string[];
  leftover: number;
  swapped: boolean;
  scanned: boolean;
  theirName: string;
}) {
  const ext = (copy.name.split(".").pop() ?? "").toUpperCase();
  const text = original.trim();
  return (
    <div className="anim-pop space-y-3">
      <div className="flex items-center gap-3 rounded-2xl border-[1.5px] border-card-edge bg-card px-3.5 py-3">
        <span className={cx("grid h-12 w-10 shrink-0 place-items-center rounded-lg text-[10px] font-extrabold text-white", ext === "PDF" ? "bg-[#d64545]" : ext === "DOCX" ? "bg-[#2b5797]" : "bg-[#7a6a5a]")}>
          {ext.slice(0, 4)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14.5px] font-bold">{copy.name}</p>
          <p className="text-[12px] text-muted">
            {size(copy.blob.size)}
            {copy.shrunk && " · compressed"}
          </p>
        </div>
        <button onClick={() => void handOver(copy.blob, copy.name)} className="btn-paper inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] font-bold">
          <Eye size={14} /> Open
        </button>
      </div>

      {swapped && copy.changed === 0 && (
        <p className="flex gap-2 rounded-2xl bg-danger/10 px-3.5 py-3 text-[13px] leading-snug text-danger">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <span>
            <b>Nothing was changed.</b> {theirName ? `"${theirName}" isn't written as text in this file` : "Their details aren't in this file"} — go Back and fix the
            top boxes to match the file.
          </span>
        </p>
      )}
      {swapped && copy.changed > 0 && (
        <div className="flex flex-wrap gap-1.5">
          <span className="flex items-center gap-1 rounded-full bg-safe/12 px-2.5 py-1 text-[12px] font-bold text-safe">
            <Check size={13} strokeWidth={3} /> {copy.changed} {copy.changed === 1 ? "place" : "places"} changed
          </span>
          {leftover === 0 ? (
            <span className="rounded-full bg-surface-2 px-2.5 py-1 text-[12px] font-bold text-muted">Their name is gone</span>
          ) : (
            <span className="rounded-full bg-orange/15 px-2.5 py-1 text-[12px] font-bold text-mess">Still there in {leftover} place{leftover === 1 ? "" : "s"}</span>
          )}
        </div>
      )}
      {leftover > 0 && (
        <p className="flex gap-2 rounded-2xl bg-orange/10 px-3.5 py-2.5 text-[12.5px] leading-snug">
          <AlertTriangle size={15} className="mt-0.5 shrink-0 text-mess" />
          Some of their name couldn&apos;t be changed (it may be split oddly or inside a picture). Open the file and check before submitting.
        </p>
      )}
      {scanned && <p className="rounded-2xl bg-surface-2 px-3.5 py-2.5 text-[12.5px] text-muted">Scanned PDF — it goes in exactly as it was sent.</p>}

      {text ? (
        <div className="max-h-[48dvh] overflow-y-auto rounded-2xl border-[1.5px] border-card-edge bg-white px-4 py-3.5 text-[13px] leading-relaxed whitespace-pre-wrap text-[#2a2420] shadow-sm">
          {marked(text.slice(0, 3500), marks).map((p, i) =>
            typeof p === "string" ? (
              <span key={i}>{p}</span>
            ) : (
              <mark key={i} className="rounded bg-[#ffd8a8] px-0.5 font-bold text-[#2a2420]">
                {p.m}
              </mark>
            ),
          )}
          {text.length > 3500 && <span className="text-[#2a2420]/50"> …</span>}
        </div>
      ) : (
        <p className="rounded-2xl bg-surface-2 px-3.5 py-3 text-[13px] text-muted">No text to preview — tap Open to look at the file.</p>
      )}
      <p className="px-1 text-center text-[11.5px] text-muted">Text only — tap Open to see the real file.</p>
    </div>
  );
}
