"use client";

import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import Link from "next/link";
import { AttendanceLog } from "@/components/AttendanceViews";
import { CamuHistorySheet } from "@/components/CamuHistory";
import { CamuStatus, ConnectCamu } from "@/components/College";
import { Notebook, Segmented } from "@/components/Paper";
import { AttendanceSkeleton } from "@/components/Skeleton";
import { OverallView } from "@/components/attendance/OverallView";
import { SubjectsView } from "@/components/attendance/SubjectsView";
import type { Filter } from "@/components/attendance/filter";
import { CustomTarget, Header, spanDays } from "@/components/attendance/overall";
import { CampusAttendance } from "@/components/campus/Attendance";
import { useCamuSemesters, useKeepSemester, useSem } from "@/components/campus/useSem";
import { Chip, Sheet } from "@/components/ui";
import { countable, ifYouMiss, weekChange } from "@/lib/attendance";
import { dayClosure, eventsOn, nextHoliday } from "@/lib/calendar";
import { useCampus } from "@/lib/campus/flag";
import { outlook, outlookLine } from "@/lib/campus/semester";
import { classesOn, holidayLastDay, holidayOn, subjectIdOf, useAttendanceData } from "@/lib/college";
import { addDays, fmtDay, toDateStr } from "@/lib/dates";
import { useEvents, useSessionsOn } from "@/lib/hooks";
import { getProfile, saveProfile } from "@/lib/repo";
import { usePreview } from "@/lib/v3/flags";

type View = "overview" | "subjects" | "history";

const VIEWS = [
  ["overview", "Overview"],
  ["subjects", "Subjects"],
  ["history", "History"],
] as const;

export default function AttendancePage() {
  const profile = useLiveQuery(() => getProfile(), []);
  const target = profile?.target ?? 75;
  const { data, camu, native } = useAttendanceData(target);
  const [open, setOpen] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [view, setView] = useState<View>("overview");
  const [targetOpen, setTargetOpen] = useState(false);
  const v3 = usePreview();
  const campus = useCampus();
  const sem = useSem(campus, profile ?? undefined, data, camu);
  useCamuSemesters(campus, sem, profile ?? undefined);
  useKeepSemester(sem, profile ?? undefined);
  const events = useEvents();
  const today = toDateStr();
  // Attendance already ignores holidays; this is the screen saying so.
  const onHoliday = useMemo(() => {
    const h = camu ? holidayOn(camu, today) : null;
    if (h) return { title: h.title, date: h.start, endDate: holidayLastDay(h) };
    return eventsOn(events ?? [], today).holidays[0] ?? null;
  }, [events, today, camu]);
  const coming = useMemo(() => {
    const next = (camu?.holidays ?? []).filter((h) => h.start > today).sort((a, b) => a.start.localeCompare(b.start))[0];
    if (next) return { title: next.title, date: next.start, endDate: holidayLastDay(next) };
    return nextHoliday(events ?? [], today);
  }, [events, today, camu]);
  // The question the record cannot answer: what happens if I skip tomorrow.
  const tomorrow = addDays(today, 1);
  const tomorrowSessions = useSessionsOn(tomorrow);
  // Nothing counts on a holiday, whatever MyCamu has posted for it.
  const shut = useMemo(() => {
    const c = dayClosure(events ?? [], tomorrow);
    return !!c && c.kind !== "weekend";
  }, [events, tomorrow]);
  const tomorrowClasses = useMemo(() => (camu && !shut ? classesOn(camu, tomorrow) : []), [camu, shut, tomorrow]);
  const tomorrowCount = camu ? tomorrowClasses.length : countable(tomorrowSessions ?? []);

  const counts = useMemo(() => {
    const c = { all: 0, danger: 0, warn: 0, safe: 0 };
    for (const s of data?.stats ?? []) {
      c.all += 1;
      if (s.summary.state === "danger") c.danger += 1;
      else if (s.summary.state === "warn") c.warn += 1;
      else if (s.summary.state === "safe") c.safe += 1;
    }
    return c;
  }, [data]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.stats ?? [])
      .filter((s) => filter === "all" || s.summary.state === filter)
      .filter((s) => !q || s.subject.name.toLowerCase().includes(q) || s.subject.code.toLowerCase().includes(q));
  }, [data, query, filter]);

  const trend = useMemo(() => (data ? weekChange(data.sessions, data.overall, today) : null), [data, today]);
  // This month's attendance, from the same sessions — works on Camu too.
  const monthly = useMemo(() => {
    const mk = today.slice(0, 7);
    let present = 0;
    let total = 0;
    for (const sn of data?.sessions ?? []) {
      if (sn.date.slice(0, 7) !== mk) continue;
      if (sn.status === "present") {
        present += 1;
        total += 1;
      } else if (sn.status === "absent") total += 1;
    }
    return total ? { pct: (present / total) * 100, present, total } : null;
  }, [data, today]);

  const tomorrowBy = useMemo(() => {
    const m = new Map<string, number>();
    const ids = camu
      ? tomorrowClasses.map((p) => subjectIdOf(p, camu.subjects ?? []))
      : (tomorrowSessions ?? []).filter((s) => s.status !== "cancelled" && s.status !== "holiday").map((s) => s.subjectId);
    for (const id of ids) m.set(id, (m.get(id) ?? 0) + 1);
    return m;
  }, [camu, tomorrowClasses, tomorrowSessions]);

  if (!profile || !data)
    return (
      <>
        <Header />
        <div className="h-4" />
        <AttendanceSkeleton />
      </>
    );

  const { stats, overall, overallCounts } = data;
  const bunk = tomorrowCount > 0 && overall.state !== "none" ? ifYouMiss(overall.attended, overall.total, tomorrowCount) : null;
  const bunkOrNeed =
    overall.state === "danger"
      ? { label: "To recover", value: Number.isFinite(overall.mustAttend) ? String(overall.mustAttend) : "All", up: true }
      : {
          label: "Can still miss",
          value: overall.state === "none" ? "--" : Number.isFinite(overall.canMiss) ? String(overall.canMiss) : "Any",
          up: false,
        };

  const subjectList =
    stats.length === 0 ? (
      <Notebook rings={false} className="mx-5 px-5 py-7 text-center">
        <p className="font-bold">{camu ? "MyCamu shows no subjects yet" : "No subjects yet"}</p>
        <p className="mt-1 text-[13.5px] text-muted">
          {camu ? "They appear here by themselves once your semester is up on MyCamu." : "Add your subjects and weekly classes in the timetable."}
        </p>
        {!camu && (
          <Link href="/attendance/timetable" className="btn-leather mt-4 inline-flex h-11 items-center rounded-2xl px-5 text-[14px]">
            Open timetable
          </Link>
        )}
      </Notebook>
    ) : null;

  const opened = stats.find((x) => x.subject.id === open);
  const sheets = (
    <>
      {camu && (
        <CamuHistorySheet
          camu={camu}
          stat={stats.find((x) => x.subject.id === open) ?? null}
          target={target}
          onClose={() => setOpen(null)}
          line={
            opened && sem
              ? outlookLine(outlook(opened.summary.attended, opened.summary.total, sem.stale ? 0 : sem.left ? (sem.left.by.get(opened.subject.id) ?? 0) : null, target), target, sem.stale ? "over" : sem.phase)
              : undefined
          }
        />
      )}

      <Sheet open={targetOpen} onClose={() => setTargetOpen(false)} title="Target attendance">
        <p className="mb-4 text-sm text-muted">DockIn compares every subject against this number.</p>
        <div className="flex flex-wrap gap-2.5 pb-2">
          {(v3 ? [50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100] : [60, 65, 70, 75, 80, 85, 90]).map((t) => (
            <Chip
              key={t}
              active={target === t}
              onClick={async () => {
                await saveProfile({ target: t });
                setTargetOpen(false);
              }}
            >
              {t}%
            </Chip>
          ))}
        </div>
        {v3 && <CustomTarget current={target} onSave={async (t) => {
          await saveProfile({ target: t });
          setTargetOpen(false);
        }} />}
      </Sheet>
    </>
  );

  if (campus && sem)
    return (
      <>
        <CampusAttendance
          profile={profile}
          data={data}
          camu={camu}
          native={native}
          today={today}
          sem={sem}
          monthly={monthly}
          trend={trend}
          tomorrow={tomorrowBy}
          holiday={
            onHoliday
              ? { title: onHoliday.title, line: `Holiday today${spanDays(onHoliday) > 1 ? `, till ${fmtDay(onHoliday.endDate)}` : ""}. Nothing counts` }
              : coming
                ? { title: coming.title, line: `Next holiday, ${fmtDay(coming.date)}${spanDays(coming) > 1 ? `, ${spanDays(coming)} days` : ""}` }
                : null
          }
          onTarget={() => setTargetOpen(true)}
          onOpen={setOpen}
        />
        {sheets}
      </>
    );

  return (
    <div className="page-wash stagger">
      <Header />

      <Segmented value={view} onChange={setView} options={VIEWS} label="Attendance view" className="mx-5 mt-2" />

      {camu ? (
        <CamuStatus camu={camu} className="mt-3" />
      ) : native ? (
        <div className="mx-5 mt-4">
          <ConnectCamu />
        </div>
      ) : null}

      {view === "overview" && <OverallView bunk={bunk} bunkOrNeed={bunkOrNeed} camu={camu} coming={coming} monthly={monthly} onHoliday={onHoliday} overall={overall} overallCounts={overallCounts} setOpen={setOpen} setTargetOpen={setTargetOpen} stats={stats} subjectList={subjectList} target={target} tomorrowCount={tomorrowCount} trend={trend} />}

      {view === "subjects" && <SubjectsView camu={camu} counts={counts} filter={filter} query={query} setFilter={setFilter} setOpen={setOpen} setQuery={setQuery} subjectList={subjectList} target={target} visible={visible} />}

      {view === "history" && (
        <div className="mt-2">
          <AttendanceLog sessions={data.sessions} subjects={stats.map((s) => s.subject)} />
        </div>
      )}

      {sheets}
    </div>
  );
}
