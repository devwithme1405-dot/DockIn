"use client";

import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Check, Minus, X } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { BackHeader } from "@/components/PageHeader";
import { ListSkeleton } from "@/components/Skeleton";
import { WhatIf } from "@/components/WhatIf";
import { SessionList, STATUS_LABEL } from "@/components/attendance/SessionList";
import { TrendChart } from "@/components/attendance/TrendChart";
import { BaseSheet, BigAction, Schedule, Stat } from "@/components/attendance/subject";
import { Button, Chip, cx, ProgressBar, Ring, Sheet, STATE_TEXT, SubjectTile, useToast } from "@/components/ui";
import { describe, fmtPct, summarize, weeklyTrend, withBase } from "@/lib/attendance";
import { fmtDay, fmtTime, toDateStr } from "@/lib/dates";
import { db } from "@/lib/db";
import { getProfile, setSessionStatus, setSubjectBase } from "@/lib/repo";
import type { Session, SessionStatus } from "@/lib/types";

export default function SubjectPage() {
  const { id } = useParams<{ id: string }>();
  const profile = useLiveQuery(() => getProfile(), []);
  const subject = useLiveQuery(() => db.subjects.get(id), [id]);
  const slots = useLiveQuery(
    () => db.slots.where("subjectId").equals(id).filter((s) => !s.deletedAt).toArray(),
    [id],
  );
  const sessions = useLiveQuery(
    async () =>
      (await db.sessions.where("subjectId").equals(id).toArray())
        .filter((s) => !s.deletedAt)
        .sort((a, b) => (a.date + a.start < b.date + b.start ? 1 : -1)),
    [id],
  );
  const [tab, setTab] = useState<"overview" | "history">("overview");
  const [editing, setEditing] = useState<Session | null>(null);
  const [baseOpen, setBaseOpen] = useState(false);
  const toast = useToast();

  const target = profile?.target ?? 75;
  const summary = useMemo(
    () => summarize(withBase(sessions ?? [], subject ?? undefined), target),
    [sessions, subject, target],
  );
  const trend = useMemo(
    () => weeklyTrend(sessions ?? [], subject ?? undefined),
    [sessions, subject],
  );

  if (!profile || subject === undefined || sessions === undefined || slots === undefined)
    return (
      <>
        <BackHeader href="/attendance" backLabel="Attendance" title="Subject" hideLargeTitle />
        <ListSkeleton />
      </>
    );
  if (!subject || subject.deletedAt) {
    return (
      <div className="p-5">
        <Link href="/attendance" className="text-accent">
          Back to attendance
        </Link>
        <p className="mt-6 text-muted">This subject no longer exists.</p>
      </div>
    );
  }

  const today = toDateStr();
  const todays = sessions.filter((s) => s.date === today).sort((a, b) => a.start.localeCompare(b.start));
  const cancelled = sessions.filter((s) => s.status === "cancelled").length;
  const absent = summary.total - summary.attended;

  async function change(s: Session, status: SessionStatus) {
    const prev = s.status;
    const next = prev === status ? "unmarked" : status;
    await setSessionStatus(s.id, next);
    setEditing(null);
    toast.show(next === "unmarked" ? "Cleared" : "Updated", () => setSessionStatus(s.id, prev));
  }

  const headline =
    summary.state === "none"
      ? "Mark classes to start tracking"
      : summary.state === "danger"
        ? Number.isFinite(summary.mustAttend)
          ? `You need ${summary.mustAttend} more ${summary.mustAttend === 1 ? "class" : "classes"} to reach ${target}%`
          : `Below ${target}%`
        : describe(summary);

  return (
    <>
      <BackHeader href="/attendance" backLabel="Attendance" title={subject.name} hideLargeTitle />

      <div className="flex items-center gap-3 px-5 pt-1 pb-4">
        <SubjectTile name={subject.name} code={subject.code} color={subject.color} size={52} />
        <div className="min-w-0">
          <p className="text-[13px] text-muted">{subject.code || "Subject"}</p>
          <h1 className="text-[21px] font-semibold leading-tight tracking-tight">{subject.name}</h1>
        </div>
      </div>

      <div className="mx-5 grid grid-cols-2 gap-1 rounded-xl bg-surface-2 p-1" role="tablist">
        {(["overview", "history"] as const).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={cx(
              "h-9 rounded-lg text-sm font-medium capitalize transition",
              tab === t ? "bg-surface text-text shadow-sm" : "text-muted",
            )}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === "overview" ? (
        <div className="mt-4 space-y-3 px-5">
          <section className="lift rounded-3xl bg-surface p-4">
            <div className="flex items-center gap-4">
              <Ring pct={summary.pct} state={summary.state} size={116} stroke={10} target={target}>
                <p className={cx("text-[22px] font-semibold tabular-nums", STATE_TEXT[summary.state])}>
                  {fmtPct(summary.pct)}
                </p>
              </Ring>
              <div className="min-w-0">
                <p className="text-[13px] text-muted">Attendance</p>
                <p className={cx("mt-0.5 text-[16px] font-semibold leading-snug", STATE_TEXT[summary.state])}>
                  {headline}
                </p>
              </div>
            </div>
            <div className="mt-4">
              <ProgressBar pct={summary.pct} target={target} state={summary.state} />
            </div>
            <dl className="mt-4 grid grid-cols-4 divide-x divide-line border-t border-line pt-3 text-center">
              <Stat label="Present" value={summary.attended} tone="text-safe" />
              <Stat label="Absent" value={absent} tone="text-danger" />
              <Stat label="Cancelled" value={cancelled} tone="text-muted" />
              <Stat label="Total" value={summary.total} tone="text-text" />
            </dl>
            <WhatIf className="mt-3" attended={summary.attended} total={summary.total} target={target} />
          </section>

          <section className="lift rounded-3xl bg-surface p-4">
            <h2 className="mb-3 text-[15px] font-semibold">Mark today&apos;s class</h2>
            {todays.length === 0 ? (
              <p className="text-sm text-muted">No {subject.code || "class"} today.</p>
            ) : (
              <div className="space-y-4">
                {todays.map((s) => (
                  <div key={s.id}>
                    <p className="mb-2 text-[13px] text-muted tabular-nums">
                      {fmtTime(s.start)} to {fmtTime(s.end)} · {s.kind === "practical" ? "Lab" : "Lecture"}
                    </p>
                    <div className="grid grid-cols-3 gap-2.5">
                      <BigAction label="Present" icon={Check} on="bg-safe text-white" selected={s.status === "present"} onClick={() => change(s, "present")} />
                      <BigAction label="Absent" icon={X} on="bg-danger text-white" selected={s.status === "absent"} onClick={() => change(s, "absent")} />
                      <BigAction label="Cancelled" icon={Minus} on="bg-text text-bg" selected={s.status === "cancelled"} onClick={() => change(s, "cancelled")} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="lift rounded-3xl bg-surface p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[15px] font-semibold">Weekly schedule</h2>
              <Link href="/attendance/timetable" className="text-sm font-medium text-accent">
                Edit
              </Link>
            </div>
            <Schedule slots={slots} />
          </section>

          <section className="lift rounded-3xl bg-surface p-4">
            <h2 className="text-[15px] font-semibold">Attendance trend</h2>
            <p className="mb-2 text-[13px] text-muted">Running percentage at the end of each week</p>
            <TrendChart points={trend} target={target} />
          </section>

          <section className="flex items-center justify-between lift rounded-3xl bg-surface p-4">
            <div>
              <p className="text-[15px] font-semibold">Before DockIn</p>
              <p className="text-[13px] text-muted tabular-nums">
                {subject.baseTotal
                  ? `${subject.baseAttended ?? 0} of ${subject.baseTotal} classes`
                  : "Add classes you already attended this semester"}
              </p>
            </div>
            <Button variant="secondary" size="sm" onClick={() => setBaseOpen(true)}>
              {subject.baseTotal ? "Edit" : "Add"}
            </Button>
          </section>

          <section className="lift rounded-3xl bg-surface p-4">
            <div className="mb-1 flex items-center justify-between">
              <h2 className="text-[15px] font-semibold">Recent classes</h2>
              <button onClick={() => setTab("history")} className="text-sm font-medium text-accent">
                View all
              </button>
            </div>
            <SessionList sessions={sessions.slice(0, 5)} onPick={setEditing} />
          </section>
        </div>
      ) : (
        <div className="mt-4 px-5">
          {sessions.length === 0 ? (
            <p className="text-sm text-muted">
              Classes appear here once their day has been opened on the Today screen.
            </p>
          ) : (
            <div className="lift rounded-3xl bg-surface px-4 py-1">
              <SessionList sessions={sessions} onPick={setEditing} />
            </div>
          )}
        </div>
      )}

      <BaseSheet
        key={`${subject.id}:${subject.baseAttended ?? 0}:${subject.baseTotal ?? 0}`}
        open={baseOpen}
        onClose={() => setBaseOpen(false)}
        initialAttended={subject.baseAttended ?? 0}
        initialTotal={subject.baseTotal ?? 0}
        onSave={(a, t) => setSubjectBase(subject.id, a, t)}
      />

      <Sheet
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing ? `${fmtDay(editing.date)} · ${fmtTime(editing.start)}` : ""}
      >
        <div className="flex flex-wrap gap-2 pb-2">
          {(["present", "absent", "cancelled", "holiday", "unmarked"] as SessionStatus[]).map((st) => (
            <Chip key={st} active={editing?.status === st} onClick={() => editing && change(editing, st)}>
              {STATUS_LABEL[st]}
            </Chip>
          ))}
        </div>
      </Sheet>
    </>
  );
}
