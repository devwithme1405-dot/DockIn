"use client";

import { CalendarCheck, CalendarDays, Clock, Layers, PartyPopper, SquareCheckBig } from "lucide-react";
import Link from "next/link";
import { Notebook, SectionTitle } from "@/components/Paper";
import { QuickAction, StatCard } from "@/components/today/cards";
import { ScheduleRow, TaskLine } from "@/components/today/rows";
import { holidayLength } from "@/lib/calendar";
import type { ViewSession } from "@/lib/college";
import { fmtDay, toMinutes } from "@/lib/dates";
import type { CamuState } from "@/lib/native";
import { countdownText, daysBetween } from "@/lib/tasks";
import type { CalEvent, Slot, Subject, Task } from "@/lib/types";

interface TodayStatsProps {
  classes: ViewSession[];
  range: string;
  today: string;
  work: { soon: Task[]; dueToday: number; overdue: number; totalDue: number; exam: Task; pending: Task[]; };
}

export function TodayStats({ classes, range, today, work }: TodayStatsProps) {
  return (
    <div className="mt-6 grid grid-cols-2 gap-3 px-5">
      <StatCard
        href="/timetable"
        tint="bg-accent-soft"
        icon={<CalendarCheck size={20} className="text-accent" strokeWidth={2.3} />}
        label="Today's Classes"
        value={`${classes.length} ${classes.length === 1 ? "Class" : "Classes"}`}
        foot={
          <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-muted tnum">
            <Clock size={12} /> {range}
          </span>
        }
      />
      <StatCard
        href="/tasks"
        icon={<Layers size={20} className="text-accent" strokeWidth={2.3} />}
        label="Next Exam"
        value={work.exam ? work.exam.title : "None"}
        valueSmall
        foot={
          work.exam?.dueDate ? (
            <span className="text-[12px] font-semibold text-muted tnum">
              {fmtDay(work.exam.dueDate)}{" "}
              <span className="font-extrabold text-accent">({countdownText(daysBetween(today, work.exam.dueDate))})</span>
            </span>
          ) : (
            <span className="text-[12px] font-semibold text-muted">Nothing scheduled</span>
          )
        }
      />
    </div>
  );
}

interface TodayScheduleProps {
  camu: CamuState | null;
  classes: ViewSession[];
  dayOff: CalEvent[];
  hm: string;
  slots: Slot[] | undefined;
  subjectById: Map<string, Subject>;
  todaySessions: ViewSession[] | undefined;
}

export function TodaySchedule({ camu, classes, dayOff, hm, slots, subjectById, todaySessions }: TodayScheduleProps) {
  return (
    <section className="mt-8" aria-label="Today's schedule">
      <SectionTitle href="/timetable" link="View Timetable">
        Today&apos;s Schedule
      </SectionTitle>

      {dayOff.length > 0 && (
        <div className="mx-5 mb-3 flex items-center gap-3 rounded-2xl border-[1.5px] border-dashed border-violet/40 bg-violet-soft px-4 py-3">
          <PartyPopper size={19} className="shrink-0 text-violet" />
          <div className="min-w-0">
            <p className="truncate text-[14.5px] font-bold text-violet">{dayOff[0].title}</p>
            <p className="text-[12.5px] text-muted">
              Holiday{holidayLength(dayOff[0]) > 1 ? ` · ${holidayLength(dayOff[0])} days` : ""} · nothing counts against you
            </p>
          </div>
        </div>
      )}

      {todaySessions === undefined ? null : classes.length === 0 ? (
        <Notebook rings={false} className="mx-5 px-5 py-6 text-center">
          <p className="font-bold">{camu || (slots?.length ?? 0) > 0 ? "No classes today" : "No timetable yet"}</p>
          <p className="mt-1 text-[13.5px] text-muted">
            {camu
              ? dayOff.length
                ? "It is a holiday."
                : "Nothing on Camu's timetable."
              : (slots?.length ?? 0) > 0
                ? "Enjoy the free time."
                : "Add your subjects and weekly classes to see them here."}
          </p>
          {!camu && (slots?.length ?? 0) === 0 && (
            <Link href="/attendance/timetable" className="btn-leather mt-4 inline-flex h-11 items-center rounded-2xl px-5 text-[14px]">
              Set up timetable
            </Link>
          )}
        </Notebook>
      ) : (
        <div className="mx-5">
          <ol className="relative ml-1.5 border-l-2 border-dashed border-card-edge pl-5">
            {classes.map((s) => (
              <ScheduleRow
                key={s.id}
                session={s}
                subject={subjectById.get(s.subjectId)}
                camu={!!camu}
                live={toMinutes(s.start) <= toMinutes(hm) && toMinutes(hm) < toMinutes(s.end)}
                past={toMinutes(s.end) <= toMinutes(hm)}
              />
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}

export function TodayActions({ today, work }: { today: string; work: { soon: Task[]; dueToday: number; overdue: number; totalDue: number; exam: Task; pending: Task[]; } }) {
  return (
    <section className="mt-8 grid grid-cols-2 gap-3 px-5" aria-label="Tasks and actions">
      <div>
        <h2 className="font-display mb-2.5 text-[16px] font-extrabold tracking-[-0.02em]">
          Today&apos;s Tasks {work.soon.length > 0 && <span className="text-muted">({work.soon.length})</span>}
        </h2>
        <Notebook rings={false} className="overflow-hidden">
          {work.soon.length === 0 ? (
            <div className="px-3.5 py-5 text-center">
              <p className="text-[13.5px] font-bold">Nothing due</p>
              <Link href="/tasks?new=1" className="btn-leather mt-3 inline-flex h-9 items-center rounded-xl px-3.5 text-[12.5px]">
                Add a task
              </Link>
            </div>
          ) : (
            <ul>
              {work.soon.slice(0, 3).map((t) => (
                <TaskLine key={t.id} task={t} today={today} />
              ))}
            </ul>
          )}
        </Notebook>
      </div>

      <div>
        <h2 className="font-display mb-2.5 text-[16px] font-extrabold tracking-[-0.02em]">Quick Actions</h2>
        <div className="grid grid-cols-2 gap-2.5">
          <QuickAction href="/tasks?new=1" icon={<SquareCheckBig size={18} strokeWidth={2.5} />} label="Add Task" />
          <QuickAction href="/timetable" icon={<CalendarDays size={18} strokeWidth={2.5} />} label="Timetable" />
        </div>
      </div>
    </section>
  );
}
