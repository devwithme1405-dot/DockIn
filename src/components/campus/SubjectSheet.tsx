"use client";

import { useMemo, useState } from "react";
import { Check, X } from "lucide-react";
import { Sheet, cx } from "@/components/ui";
import type { Mark } from "@/lib/campus/semester";
import { fmtTime, WEEKDAYS_SHORT, weekdayOf } from "@/lib/dates";
import type { AttendanceState } from "@/lib/types";
import { Seg, pctText } from "./bits";
import { Ring } from "./Ring";

export interface SubjectView {
  name: string;
  code: string;
  present: number;
  total: number;
  marks: Mark[];
  state: AttendanceState;
  line: string;
  /** The semester. */
  where: string;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const TEXT: Record<AttendanceState, string> = { none: "text-muted", safe: "text-safe", warn: "text-warn", danger: "text-danger" };

/** One subject: where it stands, and every class of it, present and absent apart. */
export function SubjectSheet({ s, target, onClose }: { s: SubjectView; target: number; onClose: () => void }) {
  const [show, setShow] = useState<"all" | "present" | "absent">("all");
  const months = useMemo(() => {
    const list = s.marks.filter((m) => show === "all" || m.present === (show === "present")).sort((a, b) => b.date.localeCompare(a.date) || b.from.localeCompare(a.from));
    const out: { name: string; items: Mark[]; there: number }[] = [];
    for (const m of list) {
      const name = `${MONTHS[Number(m.date.slice(5, 7)) - 1]} ${m.date.slice(0, 4)}`;
      if (out[out.length - 1]?.name !== name) out.push({ name, items: [], there: 0 });
      const g = out[out.length - 1];
      g.items.push(m);
      if (m.present) g.there++;
    }
    return out;
  }, [s.marks, show]);
  const pct = s.total ? (s.present / s.total) * 100 : null;
  const missed = s.total - s.present;
  return (
    <Sheet open onClose={onClose} title={s.name}>
      <div className="flex items-center gap-4 rounded-3xl bg-card px-4 py-4">
        <Ring pct={pct} target={target} tone={s.state} size={84} width={9} label={`${pctText(pct, target)}, target ${target}%`}>
          <span className={cx("cp-num text-[21px]", TEXT[s.state])}>{pctText(pct, target)}</span>
        </Ring>
        <div className="min-w-0 flex-1">
          <p className={cx("text-[16.5px] leading-snug font-bold", TEXT[s.state])}>{s.line}</p>
          <p className="mt-1 text-[14.5px] text-muted tnum">
            {s.present} of {s.total} classes, {[s.code, s.where].filter(Boolean).join(", ")}
          </p>
        </div>
      </div>
      <Seg
        label="Which classes"
        value={show}
        onChange={setShow}
        options={[["all", `All ${s.total}`], ["present", `Present ${s.present}`], ["absent", `Absent ${missed}`]] as const}
        className="mt-3"
      />
      {s.marks.length === 0 ? (
        <p className="px-2 py-8 text-center text-[15px] text-muted">{s.total ? "MyCamu gives only the totals for this one, not each class." : "No class has been marked yet."}</p>
      ) : months.length === 0 ? (
        <p className="px-2 py-8 text-center text-[15px] text-muted">{show === "absent" ? "You did not miss a single one." : "None here."}</p>
      ) : (
        <div className="mt-4 space-y-5 pb-3">
          {months.map((g) => (
            <section key={g.name}>
              <h3 className="flex items-baseline justify-between px-1 text-[15px] font-bold">
                {g.name}
                <span className="text-[13.5px] font-semibold text-muted tnum">{show === "all" ? `${g.there} of ${g.items.length}` : g.items.length}</span>
              </h3>
              <ul className="mt-1.5">
                {g.items.map((m) => (
                  <li key={m.date + m.from} className="ruled-row flex items-center gap-3.5 px-1 py-2.5">
                    <span className="w-11 shrink-0 rounded-2xl bg-card py-1.5 text-center leading-none">
                      <b className="block text-[17px] tnum">{Number(m.date.slice(8))}</b>
                      <small className="mt-0.5 block text-[12px] font-semibold text-muted">{WEEKDAYS_SHORT[weekdayOf(m.date)]}</small>
                    </span>
                    <span className="flex-1 text-[15.5px] font-semibold">{m.from ? fmtTime(m.from) : "Class"}</span>
                    <span className={cx("inline-flex items-center gap-1.5 rounded-full py-1 pr-3 pl-2 text-[13.5px] font-bold", m.present ? "bg-safe-soft text-safe" : "bg-danger-soft text-danger")}>
                      {m.present ? <Check size={15} strokeWidth={3} /> : <X size={15} strokeWidth={3} />}
                      {m.present ? "Present" : "Absent"}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </Sheet>
  );
}
