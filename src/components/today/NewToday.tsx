"use client";

import Link from "next/link";
import type { Dispatch, SetStateAction } from "react";
import { CampusToday } from "@/components/campus/Today";
import type { Sem } from "@/components/campus/useSem";
import { ScheduleRow } from "@/components/today/rows";
import type { ViewSession } from "@/lib/college";
import type { AttendanceData } from "@/lib/college/store";
import { toMinutes } from "@/lib/dates";
import type { CamuState } from "@/lib/native";
import type { CalEvent, Profile, Slot, Subject, Task } from "@/lib/types";

interface NewTodayProps {
  camu: CamuState | null;
  classes: ViewSession[];
  data: AttendanceData;
  dayOff: CalEvent[];
  hm: string;
  native: boolean;
  profile: Profile;
  sem: Sem | null;
  setBell: Dispatch<SetStateAction<boolean>>;
  slots: Slot[] | undefined;
  subjectById: Map<string, Subject>;
  today: string;
  urgent: boolean;
  work: { soon: Task[]; dueToday: number; overdue: number; totalDue: number; exam: Task; pending: Task[]; };
}

export function NewToday({ camu, classes, data, dayOff, hm, native, profile, sem, setBell, slots, subjectById, today, urgent, work }: NewTodayProps) {
  return (
    <CampusToday
      profile={profile}
      data={data}
      camu={camu}
      native={native}
      today={today}
      classes={classes}
      subjects={subjectById}
      tasks={work.pending}
      exam={work.exam}
      holiday={dayOff[0]?.title ?? null}
      sem={sem}
      urgent={urgent}
      onBell={() => setBell(true)}
      hasSlots={(slots?.length ?? 0) > 0}
      manual={
        camu ? null : classes.length > 0 ? (
          <section aria-label="Mark today's classes" className="px-5">
            <h2 className="mb-3 text-[20px] font-bold tracking-[-0.02em]">Were you there?</h2>
            <ol className="ml-1.5">
              {classes.map((s) => (
                <ScheduleRow key={s.id} session={s} subject={subjectById.get(s.subjectId)} camu={false} live={toMinutes(s.start) <= toMinutes(hm) && toMinutes(hm) < toMinutes(s.end)} past={toMinutes(s.end) <= toMinutes(hm)} />
              ))}
            </ol>
          </section>
        ) : (slots?.length ?? 0) === 0 ? (
          <div className="px-5">
            <Link href="/attendance/timetable" className="btn-paper flex h-12 items-center justify-center rounded-full text-[15px]">
              Or set up your timetable by hand
            </Link>
          </div>
        ) : null
      }
    />
  );
}
