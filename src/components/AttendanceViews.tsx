"use client";

import { useMemo, useState } from "react";
import type { ViewSession } from "@/lib/college";
import type { Subject } from "@/lib/types";
import { fmtDay, fmtTime } from "@/lib/dates";
import { cx } from "./ui";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** present | absent only — the two things a class in the log can be. */
type Marked = ViewSession & { status: "present" | "absent" };

function marked(sessions: ViewSession[]): Marked[] {
  return sessions.filter((s): s is Marked => s.status === "present" || s.status === "absent");
}

/**
 * Camu's own "Log", rebuilt: every class across every subject, filtered by
 * what the teacher marked. This is where a lab or a morning class a teacher
 * submits late finally shows up — the timetable does not, the log does.
 */
export function AttendanceLog({
  sessions,
  subjects,
}: {
  sessions: ViewSession[];
  subjects: Subject[];
}) {
  const [show, setShow] = useState<"absent" | "present" | "both">("both");
  const [subId, setSubId] = useState<string>("all");
  const names = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const rows = useMemo(() => {
    const list = marked(sessions)
      .filter((s) => show === "both" || s.status === show)
      .filter((s) => subId === "all" || s.subjectId === subId)
      .sort((a, b) => (a.date === b.date ? b.start.localeCompare(a.start) : b.date.localeCompare(a.date)));
    const out: { month: string; items: Marked[] }[] = [];
    for (const s of list) {
      const [y, m] = s.date.split("-").map(Number);
      const month = `${MONTHS[m - 1]} ${y}`;
      const last = out[out.length - 1];
      if (last && last.month === month) last.items.push(s);
      else out.push({ month, items: [s] });
    }
    return out;
  }, [sessions, show, subId]);

  const total = rows.reduce((n, g) => n + g.items.length, 0);

  return (
    <div className="mt-4 px-5 pb-4">
      <div className="grid grid-cols-3 gap-2" role="tablist" aria-label="Show">
        {(["absent", "present", "both"] as const).map((v) => (
          <button
            key={v}
            role="tab"
            aria-selected={show === v}
            onClick={() => setShow(v)}
            className={cx(
              "lip-sm h-9 rounded-full text-[13px] capitalize",
              show === v
                ? v === "absent"
                  ? "border-[1.5px] border-danger bg-danger font-bold text-white shadow-[0_2px_0_#8a2418]"
                  : v === "present"
                    ? "border-[1.5px] border-safe bg-safe font-bold text-white shadow-[0_2px_0_#1d5c2f]"
                    : "btn-leather"
                : "btn-paper",
            )}
          >
            {v}
          </button>
        ))}
      </div>

      <select
        value={subId}
        onChange={(e) => setSubId(e.target.value)}
        aria-label="Subject"
        className="mt-3 h-11 w-full rounded-xl border-[1.5px] border-card-edge bg-card px-3 text-[14.5px] font-semibold text-text outline-none focus:border-accent"
      >
        <option value="all">All subjects</option>
        {subjects.map((s) => (
          <option key={s.id} value={s.id}>
            {s.code ? `${s.code} — ${s.name}` : s.name}
          </option>
        ))}
      </select>

      {total === 0 ? (
        <p className="py-10 text-center text-[13.5px] text-muted">
          {marked(sessions).length === 0
            ? "Camu has not sent your class list yet. Pull to refresh in a moment."
            : `No ${show === "both" ? "" : show} classes to show.`}
        </p>
      ) : (
        <div className="mt-4 space-y-4">
          {rows.map((g) => (
            <section key={g.month}>
              <h3 className="mb-2 text-[12px] font-extrabold tracking-[0.08em] text-muted uppercase">{g.month}</h3>
              <ul className="lift overflow-hidden rounded-2xl">
                {g.items.map((s) => {
                  const sub = names.get(s.subjectId);
                  return (
                    <li key={s.id} className="ruled-row flex items-center gap-3 px-4 py-3">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px] font-bold [overflow-wrap:anywhere]">
                          {sub?.name ?? "Class"}
                        </span>
                        <span className="block text-[12.5px] text-muted">
                          {fmtDay(s.date)}
                          {s.start ? ` · ${fmtTime(s.start)}` : ""}
                        </span>
                      </span>
                      <span className={cx("stamp shrink-0", s.status === "present" ? "text-safe" : "text-danger")}>
                        {s.status === "present" ? "Present" : "Absent"}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
