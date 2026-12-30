"use client";

import type { Dispatch, SetStateAction } from "react";
import { AttendanceLog } from "@/components/AttendanceViews";
import type { SubjectView } from "@/components/campus/SubjectSheet";
import { SubjectRow, stateOf } from "@/components/campus/attendance/rows";
import { H2 } from "@/components/campus/bits";
import type { Sem } from "@/components/campus/useSem";
import { readMark, type PastSemester } from "@/lib/campus/semester";
import type { AttendanceData } from "@/lib/college";

interface OldTermProps {
  data: AttendanceData;
  old: PastSemester;
  sem: Sem;
  setLook: Dispatch<SetStateAction<SubjectView | null>>;
  setTyping: Dispatch<SetStateAction<boolean>>;
  target: number;
}

export function OldTerm({ data, old, sem, setLook, setTyping, target }: OldTermProps) {
  return (
    <>
    <section>
      {old.subjects.length > 0 && <H2>{old.label} subjects</H2>}
      {old.typed && (
        <p className="px-5 text-[15px] text-muted">
          You typed these numbers.{" "}
          <button type="button" className="font-bold text-text underline underline-offset-4" onClick={() => setTyping(true)}>
            Change them
          </button>
        </p>
      )}
      <ul className="mt-1 px-5">
        {old.subjects.map((s, i) => {
          const st = stateOf(s.present, s.total, target, 1, true);
          return (
            <SubjectRow
              key={`${s.code}-${i}`}
              camu
              detail
              open={() => setLook({ ...s, marks: (s.marks ?? []).map(readMark), state: st, line: st === "none" ? "No classes marked" : st === "safe" ? "Finished above target" : `Finished below ${target}%`, where: old.label })}
              target={target}
              r={{ id: "", name: s.name, code: s.code, color: "", present: s.present, total: s.total, cancelled: 0, left: 0, state: st, line: st === "none" ? "No classes marked" : st === "safe" ? "Finished above target" : `Finished below ${target}%` }}
            />
          );
        })}
      </ul>
    </section>
    {sem.finished?.key === old.key && (
      <section>
        <H2>Every class</H2>
        <AttendanceLog sessions={data.sessions} subjects={data.stats.map((s) => s.subject)} />
      </section>
    )}
    </>
  );
}
