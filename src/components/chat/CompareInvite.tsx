"use client";

import { BarChart3 } from "lucide-react";

export const OPEN_COMPARE = "dockin:open-compare";

/** "Compare with me?" — one tap opens Compare right on the sharing switches. */
export function CompareInvite({ mine, from }: { mine: boolean; from: string }) {
  return (
    <div className="flex items-start gap-3 py-0.5">
      <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl border-[1.5px] border-mess text-mess">
        <BarChart3 size={18} strokeWidth={2.4} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-extrabold tracking-wide text-mess uppercase">Compare invite</p>
        <p className="text-[15px] leading-tight font-extrabold">{mine ? "You asked to compare" : `${from.split(" ")[0]} wants to compare`}</p>
        <p className="mt-0.5 text-[12.5px] text-muted">Attendance, tasks and free time side by side — only what each of you shares.</p>
        <button
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            window.dispatchEvent(new CustomEvent(OPEN_COMPARE));
          }}
          className="mt-2 flex h-8 items-center gap-1.5 rounded-full border border-orange/50 px-3 text-[12.5px] font-bold text-mess"
        >
          <BarChart3 size={13} /> {mine ? "Open Compare" : "Turn on sharing"}
        </button>
      </div>
    </div>
  );
}
