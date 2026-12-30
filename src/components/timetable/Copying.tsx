"use client";

import { X } from "lucide-react";
import type { Placed } from "@/components/timetable/sheets";
import { SubjectTile } from "@/components/ui";
import { fmtTime } from "@/lib/dates";
import { retireSlot } from "@/lib/repo";

export function Copying({ offGrid }: { offGrid: Placed[] }) {
  return (
    <section className="mt-5 px-5">
      <h2 className="mb-2 text-[13px] font-semibold tracking-wide text-muted uppercase">
        Outside the usual periods
      </h2>
      <ul className="divide-y divide-line overflow-hidden rounded-2xl lift">
        {offGrid.map((p) => (
          <li key={p.slot.id} className="flex items-center gap-3 px-3.5 py-3">
            <SubjectTile
              name={p.subject?.name ?? "?"}
              code={p.subject?.code ?? ""}
              color={p.subject?.color ?? "#888"}
              size={38}
            />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-medium">{p.subject?.name}</span>
              <span className="block text-[12.5px] text-muted">
                {fmtTime(p.slot.start)} – {fmtTime(p.slot.end)}
              </span>
            </span>
            <button
              onClick={() => void retireSlot(p.slot.id)}
              aria-label="Remove"
              className="grid size-9 place-items-center rounded-full text-muted"
            >
              <X size={16} />
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[12.5px] text-muted">
        These do not line up with your class timings. Fix the timings above, or remove and add them again.
      </p>
    </section>
  );
}
