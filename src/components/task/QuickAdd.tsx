"use client";

import { ArrowUp } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import { cx } from "@/components/ui";
import { fmtDay } from "@/lib/dates";
import { KIND_BY_ID, type QuickParse } from "@/lib/tasks";
import type { Subject } from "@/lib/types";

interface QuickAddProps {
  preview: QuickParse | null;
  quick: string;
  setQuick: Dispatch<SetStateAction<string>>;
  subjectById: Map<string, Subject>;
  submitQuick: () => Promise<void>;
}

export function QuickAdd({ preview, quick, setQuick, subjectById, submitQuick }: QuickAddProps) {
  return (
    <div className="mt-4 px-5">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitQuick();
        }}
        className="flex items-center gap-2 rounded-2xl bg-surface px-3 shadow-[0_0_0_1px_var(--line)] focus-within:shadow-[0_0_0_2px_var(--accent)]"
      >
        <input
          value={quick}
          onChange={(e) => setQuick(e.target.value)}
          placeholder="Quick add: DSA quiz monday"
          aria-label="Quick add a task"
          enterKeyHint="done"
          className="h-12 min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted"
        />
        <button
          type="submit"
          aria-label="Add the task you typed"
          disabled={!preview?.title}
          className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent text-on-accent transition disabled:opacity-35"
        >
          <ArrowUp size={18} />
        </button>
      </form>
      {preview && preview.title && (
        <div className="mt-2 flex flex-wrap gap-1.5 text-[12px]" aria-live="polite">
          <span className={cx("rounded-full px-2.5 py-1 font-medium", KIND_BY_ID[preview.kind].tint, KIND_BY_ID[preview.kind].ink)}>
            {KIND_BY_ID[preview.kind].label}
          </span>
          {preview.subjectId && (
            <span className="rounded-full bg-surface-2 px-2.5 py-1 font-medium">
              {subjectById.get(preview.subjectId)?.code}
            </span>
          )}
          <span className="rounded-full bg-surface-2 px-2.5 py-1 font-medium">
            {preview.dueDate ? fmtDay(preview.dueDate) : "No date"}
          </span>
          {preview.priority === "high" && (
            <span className="rounded-full bg-danger-soft px-2.5 py-1 font-medium text-danger">High priority</span>
          )}
        </div>
      )}
    </div>
  );
}
