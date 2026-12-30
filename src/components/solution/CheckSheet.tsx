"use client";

import { Check } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import { dueLabel } from "@/components/solution/shared";
import { cx } from "@/components/ui";
import type { CollegeState } from "@/lib/native";
import { pickableAssignments } from "@/lib/solution";
import type { Task } from "@/lib/types";

interface CheckSheetProps {
  all: Task[];
  setChosenId: Dispatch<SetStateAction<string | null>>;
  setPicking: Dispatch<SetStateAction<boolean>>;
  state: CollegeState;
  task: Task | null;
}

export function CheckSheet({ all, setChosenId, setPicking, state, task }: CheckSheetProps) {
  return (
    <div className="absolute inset-0 z-[2] flex flex-col bg-black/45 [animation:fade-in_140ms_ease-out]" onClick={() => setPicking(false)}>
      <div className="anim-sheet paper-page mt-auto max-h-[78dvh] overflow-y-auto rounded-t-3xl px-4 pt-3 pb-[max(1.25rem,var(--sab))]" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line" />
        <p className="mb-3 text-[18px] font-extrabold">Your LMS assignments</p>
        {pickableAssignments(all).length === 0 ? (
          <p className="rounded-2xl bg-surface-2 px-3.5 py-3 text-[13px] text-muted">
            {state.lms?.connected ? "No open assignments on your LMS right now." : "Connect your LMS (Profile → College accounts) to see your assignments."}
          </p>
        ) : (
          <ul className="space-y-1.5">
            {pickableAssignments(all).map((t) => (
              <li key={t.id}>
                <button
                  onClick={() => {
                    setChosenId(t.id);
                    setPicking(false);
                  }}
                  className={cx(
                    "flex w-full items-center gap-3 rounded-2xl border-[1.5px] px-3 py-2.5 text-left",
                    task?.id === t.id ? "border-[#e07a2c] bg-mess-soft" : "border-card-edge bg-card",
                  )}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14.5px] font-bold">{t.title}</span>
                    <span className="block truncate text-[12px] text-muted">{[t.notes, dueLabel(t)].filter(Boolean).join(" · ")}</span>
                  </span>
                  {t.done && <span className="shrink-0 rounded-full bg-safe/15 px-2 py-0.5 text-[11px] font-bold text-safe">Submitted</span>}
                  {task?.id === t.id && <Check size={18} className="shrink-0 text-mess" />}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
