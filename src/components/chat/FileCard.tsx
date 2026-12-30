"use client";

import { useState } from "react";
import { Clock, Download, FileCheck } from "lucide-react";
import { handOver } from "@/components/AssignmentFile";
import { cx, useToast } from "@/components/ui";
import { type ChatFile, downloadChatFile, useFileCached } from "@/lib/chat";

const FILE_TINT: Record<string, string> = {
  pdf: "bg-[#c0392b]",
  doc: "bg-[#2b579a]",
  docx: "bg-[#2b579a]",
  ppt: "bg-[#c4532a]",
  pptx: "bg-[#c4532a]",
  xls: "bg-[#217346]",
  xlsx: "bg-[#217346]",
  txt: "bg-[#7a6a5a]",
};

export function FileCard({ f }: { f: ChatFile }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const saved = useFileCached(f.path);
  const ext = (f.name.split(".").pop() ?? "").toLowerCase();
  const kb = f.size < 1048576 ? `${Math.max(1, Math.round(f.size / 1024))} KB` : `${(f.size / 1048576).toFixed(1)} MB`;
  return (
    <button
      onClick={async (e) => {
        e.stopPropagation();
        setBusy(true);
        try {
          await handOver(await downloadChatFile(f), f.name);
        } catch (err) {
          toast.show(err instanceof Error ? err.message : "Could not open it.");
        }
        setBusy(false);
      }}
      className="my-0.5 flex w-[15.5rem] max-w-full items-center gap-3 rounded-2xl border border-card-edge bg-bg/60 p-2.5 text-left"
    >
      <span className={cx("grid h-11 w-10 shrink-0 place-items-center rounded-lg text-[10.5px] font-extrabold text-white uppercase", FILE_TINT[ext] ?? "bg-[#7a6a5a]")}>
        {ext || "file"}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-bold">{f.name}</span>
        <span className="block text-[12px] text-muted">
          {kb} · {ext.toUpperCase()}
          {saved && " · On phone"}
        </span>
      </span>
      {busy ? (
        <Clock size={19} className="shrink-0 animate-pulse text-muted" />
      ) : saved ? (
        <FileCheck size={19} className="shrink-0 text-safe" />
      ) : (
        <Download size={19} className="shrink-0 text-mess" />
      )}
    </button>
  );
}
