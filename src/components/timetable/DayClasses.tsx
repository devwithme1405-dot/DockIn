"use client";

import { Plus } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import type { Placed } from "@/components/timetable/sheets";
import { SubjectTile } from "@/components/ui";
import { fmtTime } from "@/lib/dates";
import type { Period } from "@/lib/periods";
import type { Slot } from "@/lib/types";

interface DayClassesProps {
  occupied: Map<number, Placed>;
  periods: Period[];
  setEditing: Dispatch<SetStateAction<{ slot?: Slot | undefined; period: number; } | null>>;
  setSheet: Dispatch<SetStateAction<"class" | "grid" | "copy" | null>>;
}

export function DayClasses({ occupied, periods, setEditing, setSheet }: DayClassesProps) {
  return (
    <ul className="mt-2 divide-y divide-line overflow-hidden rounded-2xl lift mx-5">
      {periods.map((p) => {
        const here = occupied.get(p.n);
        const isStart = here && here.period === p.n;
        if (here && !isStart) return null;
        return (
          <li key={p.n}>
            <button
              onClick={() => {
                setEditing({ slot: here?.slot, period: p.n });
                setSheet("class");
              }}
              className="flex w-full items-center gap-3 px-3.5 py-3 text-left"
            >
              <span className="w-9 shrink-0 text-center">
                <span className="block text-[15px] font-semibold tabular-nums">
                  {here && here.span > 1 ? `${p.n}–${p.n + here.span - 1}` : p.n}
                </span>
              </span>
              {here ? (
                <>
                  <SubjectTile
                    name={here.subject?.name ?? "?"}
                    code={here.subject?.code ?? ""}
                    color={here.subject?.color ?? "#888"}
                    size={38}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-medium">
                      {here.subject?.name ?? "Deleted subject"}
                    </span>
                    <span className="block text-[12.5px] text-muted">
                      {here.slot.kind === "practical" ? "Lab" : "Lecture"} ·{" "}
                      {fmtTime(here.slot.start)} – {fmtTime(here.slot.end)}
                      {here.slot.room ? ` · ${here.slot.room}` : ""}
                    </span>
                  </span>
                </>
              ) : (
                <>
                  <span className="grid size-[38px] shrink-0 place-items-center rounded-xl bg-surface-2 text-muted">
                    <Plus size={18} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14.5px] text-muted">Free</span>
                    <span className="block text-[12.5px] text-muted/80">{p.label}</span>
                  </span>
                </>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
