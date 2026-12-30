"use client";

import type { SubjectStat } from "@/lib/hooks";
import type { Filter } from "@/components/attendance/filter";
import type { ReactNode } from "react";
import { Search } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import { BookTile, InkBar } from "@/components/Paper";
import { SubjectLink, TONE } from "@/components/attendance/overall";
import { Chip, cx } from "@/components/ui";
import { describe, fmtPct } from "@/lib/attendance";
import type { CamuState } from "@/lib/native";

interface SubjectsViewProps {
  camu: CamuState | null;
  counts: { all: number; danger: number; warn: number; safe: number; };
  filter: Filter;
  query: string;
  setFilter: Dispatch<SetStateAction<Filter>>;
  setOpen: Dispatch<SetStateAction<string | null>>;
  setQuery: Dispatch<SetStateAction<string>>;
  subjectList: ReactNode;
  target: number;
  visible: SubjectStat[];
}

export function SubjectsView({ camu, counts, filter, query, setFilter, setOpen, setQuery, subjectList, target, visible }: SubjectsViewProps) {
  return (
    <>
      <div className="mt-5 px-5">
        <label className="flex h-12 items-center gap-2.5 rounded-2xl border-[1.5px] border-card-edge bg-card px-4 shadow-[inset_0_1px_3px_rgb(var(--shadow-ink)/0.14)] focus-within:border-accent">
          <Search size={18} className="shrink-0 text-muted" />
          <input
            className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted"
            placeholder="Search subject"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search subject"
          />
        </label>
        <div className="-mx-5 mt-3 flex gap-2 overflow-x-auto px-5 pt-0.5 pb-1.5 [scrollbar-width:none]">
          <Chip active={filter === "all"} onClick={() => setFilter("all")}>All {counts.all}</Chip>
          <Chip active={filter === "danger"} onClick={() => setFilter("danger")}>In danger {counts.danger}</Chip>
          <Chip active={filter === "warn"} onClick={() => setFilter("warn")}>On the line {counts.warn}</Chip>
          <Chip active={filter === "safe"} onClick={() => setFilter("safe")}>Safe {counts.safe}</Chip>
        </div>
      </div>

      <div className="mt-4">
        {subjectList ??
          (visible.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-muted">No subjects match.</p>
          ) : (
            <ul className="space-y-4 px-5">
              {visible.map(({ subject, summary, counts: c }) => (
                <li key={subject.id}>
                  <SubjectLink
                    id={subject.id}
                    camu={!!camu}
                    onOpen={setOpen}
                    className={cx(
                      "lift block w-full rounded-2xl p-4 text-left transition active:scale-[0.99]",
                      summary.state === "danger" && "bg-danger-soft!",
                    )}
                  >
                    <span className="flex items-center gap-3">
                      <BookTile size={44} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[12px] font-semibold text-muted">{subject.code || "Subject"}</span>
                        <span className="line-clamp-2 block leading-snug font-bold [overflow-wrap:anywhere]">{subject.name}</span>
                      </span>
                      <span className={cx("text-[18px] font-extrabold tnum", TONE[summary.state])}>{fmtPct(summary.pct)}</span>
                    </span>
                    <InkBar pct={summary.pct} target={target} state={summary.state} className="mt-3.5" />
                    <span className="mt-3.5 grid grid-cols-3 gap-2 text-center tnum">
                      {(camu
                        ? ([["Present", c.present], ["Absent", c.absent], ["Classes", c.present + c.absent]] as const)
                        : ([["Present", c.present], ["Absent", c.absent], ["Cancelled", c.cancelled]] as const)
                      ).map(([l, v]) => (
                        <span key={l} className="groove block rounded-xl py-1.5">
                          <span className="block text-[15px] font-extrabold">{v}</span>
                          <span className="block text-[11px] font-semibold text-muted">{l}</span>
                        </span>
                      ))}
                    </span>
                    <span className={cx("mt-3 block text-[13px] leading-snug font-bold", summary.state === "safe" ? "text-safe" : TONE[summary.state])}>
                      {describe(summary)}
                    </span>
                  </SubjectLink>
                </li>
              ))}
            </ul>
          ))}
      </div>
    </>
  );
}
