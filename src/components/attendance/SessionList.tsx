"use client";

import { ChevronRight } from "lucide-react";
import { cx } from "@/components/ui";
import { fmtDay, fmtTime } from "@/lib/dates";
import type { Session, SessionStatus } from "@/lib/types";

export const STATUS_LABEL: Record<SessionStatus, string> = {
  unmarked: "Not marked",
  present: "Present",
  absent: "Absent",
  cancelled: "Cancelled",
  holiday: "Holiday",
};
const STATUS_STYLE: Record<SessionStatus, string> = {
  unmarked: "bg-surface-2 text-muted",
  present: "bg-safe-soft text-safe",
  absent: "bg-danger-soft text-danger",
  cancelled: "bg-surface-2 text-muted",
  holiday: "bg-accent-soft text-accent",
};

export function SessionList({
  sessions,
  onPick,
}: {
  sessions: Session[];
  onPick: (s: Session) => void;
}) {
  if (sessions.length === 0) {
    return <p className="py-2 text-sm text-muted">Nothing here yet.</p>;
  }
  return (
    <ul className="divide-y divide-line">
      {sessions.map((s) => (
        <li key={s.id}>
          <button
            onClick={() => onPick(s)}
            className="flex w-full items-center justify-between gap-3 py-3 text-left"
          >
            <div>
              <p className="font-medium">{fmtDay(s.date)}</p>
              <p className="text-[13px] text-muted tabular-nums">
                {fmtTime(s.start)} · {s.kind === "practical" ? "Lab" : "Lecture"}
              </p>
            </div>
            <span className="flex items-center gap-1.5">
              <span className={cx("rounded-full px-2.5 py-1 text-xs font-medium", STATUS_STYLE[s.status])}>
                {STATUS_LABEL[s.status]}
              </span>
              <ChevronRight size={16} className="text-muted" />
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
