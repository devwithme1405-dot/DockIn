"use client";

import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Bell, CalendarDays, DoorOpen, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { AnnouncementBar } from "@/components/AccountNotices";
import { CamuStatus, ConnectCamu } from "@/components/College";
import { OfflineCard } from "@/components/Offline";
import { StickyBar } from "@/components/PageHeader";
import { Cap3D, PaperIconButton } from "@/components/Paper";
import { TodaySkeleton } from "@/components/Skeleton";
import { WebNotify } from "@/components/WebNotify";
import { WhatsNew } from "@/components/WhatsNew";
import { useKeepSemester, useSem } from "@/components/campus/useSem";
import { openWebCamu } from "@/components/camu/WebCamu";
import { buildBellRows, Updates } from "@/components/today/Updates";
import { AttendanceCard, clock } from "@/components/today/cards";
import { Avatar, Sheet } from "@/components/ui";
import { OutpassEntry } from "@/components/v3/OutpassEntry";
import { weekChange } from "@/lib/attendance";
import { loadReadKeys, saveReadKeys } from "@/lib/bell";
import { eventsOn } from "@/lib/calendar";
import { useCampus } from "@/lib/campus/flag";
import { outlook, outlookLine } from "@/lib/campus/semester";
import { holidayLastDay, holidayOn, useAttendanceData, type ViewSession } from "@/lib/college";
import { addDays, fmtDay, greetingFor, nowHM, toDateStr } from "@/lib/dates";
import { useEvents, useSessionsOn, useSlots, useTasks } from "@/lib/hooks";
import { ensureSessionsSince, getProfile } from "@/lib/repo";
import { bucketOf, compareTasks, doneToday } from "@/lib/tasks";
import { useFlags } from "@/lib/telemetry";
import { usePreview } from "@/lib/v3/flags";
import { openOutpass } from "@/lib/v3/ui";
import { TodayActions, TodaySchedule, TodayStats } from "@/components/today/sections";
import { NewToday } from "@/components/today/NewToday";

function useNow(): { today: string; hm: string } {
  const [now, setNow] = useState(() => ({ today: toDateStr(), hm: nowHM() }));
  useEffect(() => {
    const id = setInterval(() => setNow({ today: toDateStr(), hm: nowHM() }), 30_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

export default function TodayPage() {
  const profile = useLiveQuery(() => getProfile(), []);
  const { today, hm } = useNow();
  const [bell, setBell] = useState(false);
  const preview = usePreview();
  const campus = useCampus();
  const flags = useFlags();
  const target = profile?.target ?? 75;

  const { data, camu, native } = useAttendanceData(target);
  // Only the campus look asks which semester it is (null otherwise).
  const sem = useSem(campus, profile ?? undefined, data, camu);
  useKeepSemester(sem, profile ?? undefined);
  const semDone = !!sem && sem.phase !== "live";
  const slots = useSlots();
  const tasks = useTasks();
  const events = useEvents();
  const localToday = useSessionsOn(today);
  const todaySessions: ViewSession[] | undefined = camu ? data?.sessions.filter((s) => s.date === today) : localToday;

  // Keep the record of past days complete, so missed days can be caught up on.
  const joined = profile ? toDateStr(new Date(profile.createdAt)) : null;
  useEffect(() => {
    if (!joined) return;
    const earliest = addDays(today, -30);
    ensureSessionsSince(joined > earliest ? joined : earliest, today);
  }, [joined, today, slots]);

  const subjectById = useMemo(() => new Map(data?.subjects.map((s) => [s.id, s]) ?? []), [data]);

  const dayOff = useMemo(() => {
    const h = camu ? holidayOn(camu, today) : null;
    if (h) return [{ id: `camu-${h.start}`, title: h.title, kind: "holiday" as const, date: h.start, endDate: holidayLastDay(h), note: "", createdAt: 0, updatedAt: 0 }];
    return eventsOn(events ?? [], today).holidays;
  }, [events, today, camu]);

  const work = useMemo(() => {
    const all = tasks ?? [];
    const pending = all.filter((t) => !t.done).sort(compareTasks);
    // The list keeps anything ticked off today, struck through where it sat, so
    // a tap does not make the task disappear from under you — it stays as proof.
    const soon = all
      .filter((t) => {
        if (doneToday(t, today)) return true;
        if (t.done) return false;
        const b = bucketOf(t, today);
        return b === "overdue" || b === "today" || b === "tomorrow";
      })
      .sort(compareTasks);
    const dueToday = pending.filter((t) => bucketOf(t, today) === "today").length;
    const overdue = pending.filter((t) => bucketOf(t, today) === "overdue").length;
    const totalDue = pending.filter((t) => t.dueDate).length;
    const exam = pending.filter((t) => t.kind === "exam" && t.dueDate && t.dueDate >= today)[0];
    return { soon, dueToday, overdue, totalDue, exam, pending };
  }, [tasks, today]);

  const attention = useMemo(
    () =>
      // A finished semester has nothing left to warn about.
      (semDone ? [] : (data?.stats ?? []))
        .filter((s) => s.summary.state === "danger" || s.summary.state === "warn")
        .sort((a, b) => (a.summary.pct ?? 0) - (b.summary.pct ?? 0)),
    [data, semDone],
  );

  const unmarkedPast = useMemo(() => {
    if (!data || camu) return { count: 0, latest: null as string | null };
    const live = new Set(data.subjects.map((s) => s.id));
    const list = data.sessions.filter((s) => s.date < today && s.status === "unmarked" && live.has(s.subjectId));
    const latest = list.reduce<string | null>((m, s) => (m === null || s.date > m ? s.date : m), null);
    return { count: list.length, latest };
  }, [data, camu, today]);

  // The bell's notifications and which of them have been marked read. The read
  // marks live on the phone (see lib/bell), so closing the sheet or the whole
  // app keeps them; a mark is pruned only once its alert has cleared.
  const bellRows = useMemo(
    () => buildBellRows({ attention, overdue: work.overdue, exam: work.exam, today, unmarked: unmarkedPast, say: sem ? (id, a) => outlookLine(outlook(a.attended, a.total, sem.left ? (sem.left.by.get(id) ?? 0) : null, target), target, sem.phase) : undefined }),
    [attention, work.overdue, work.exam, today, unmarkedPast, sem, target],
  );
  const [readKeys, setReadKeys] = useState<Set<string>>(() => loadReadKeys());
  const markRead = (keys: string[]) => {
    // Keep only marks whose alert is still showing, then add the new ones, so
    // the stored set never grows without bound. A content-aware key that is no
    // longer present can never match a row anyway, so dropping it is safe.
    const present = new Set(bellRows.map((r) => r.key));
    const next = new Set([...readKeys].filter((k) => present.has(k)));
    for (const k of keys) next.add(k);
    setReadKeys(next);
    saveReadKeys(next);
  };

  const trend = useMemo(() => (data ? weekChange(data.sessions, data.overall, today) : null), [data, today]);

  // Today's classes, for the "Today's Classes" card and the schedule.
  const classes = useMemo(
    () =>
      (todaySessions ?? [])
        .filter((s) => s.status !== "cancelled" && s.status !== "holiday")
        .sort((a, b) => a.start.localeCompare(b.start)),
    [todaySessions],
  );

  if (!profile || !data) return <TodaySkeleton />;

  const name = profile.name || "there";
  const urgent = bellRows.some((r) => !readKeys.has(r.key));
  const greeting = greetingFor().replace(/\b\w/g, (c) => c.toUpperCase());
  const range = classes.length ? `${clock(classes[0].start)} – ${clock(classes[classes.length - 1].end)}` : "No classes";

  if (campus)
    return (
      <>
        <NewToday camu={camu} classes={classes} data={data} dayOff={dayOff} hm={hm} native={native} profile={profile} sem={sem} setBell={setBell} slots={slots} subjectById={subjectById} today={today} urgent={urgent} work={work} />
        <Sheet open={bell} onClose={() => setBell(false)} title="Updates">
          <Updates rows={bellRows} read={readKeys} onMarkRead={markRead} onClose={() => setBell(false)} plain />
        </Sheet>
      </>
    );

  return (
    <div className="page-wash stagger">
      <WhatsNew />
      <StickyBar className="px-5 pb-2">
        <div className="flex h-12 items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Cap3D size={42} className="-ml-1" />
            <p className="font-display text-[24px] font-extrabold tracking-[-0.035em]">DockIn</p>
          </div>
          <div className="flex items-center gap-2.5">
            {preview && flags.outpass && (
              <PaperIconButton label="Outpass" onClick={() => openOutpass("new")}>
                <DoorOpen size={19} strokeWidth={2.3} />
              </PaperIconButton>
            )}
            <PaperIconButton label="Updates" onClick={() => setBell(true)} dot={urgent}>
              <Bell size={19} strokeWidth={2.3} />
            </PaperIconButton>
            <Link
              href="/settings"
              aria-label="Profile and settings"
              className="rounded-full bg-card p-[2.5px] shadow-[0_0_0_1.5px_var(--card-edge),0_3px_0_var(--pbtn-lip)] transition active:translate-y-[2px]"
            >
              <Avatar name={name} avatar={profile.avatar} size={38} />
            </Link>
          </div>
        </div>
      </StickyBar>

      <AnnouncementBar className="mx-5 mt-2" />

      <div className="flex items-end justify-between gap-3 px-5 pt-3">
        <div className="min-w-0">
          <p className="text-[15.5px] font-semibold text-muted">{greeting},</p>
          <h1 className="font-display truncate text-[31px] leading-[1.1] font-extrabold tracking-[-0.035em]">
            {name.split(" ")[0]} <span aria-hidden>👋</span>
          </h1>
        </div>
        <span className="btn-paper mb-1 inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] tnum">
          <CalendarDays size={15} className="text-accent" strokeWidth={2.4} />
          {fmtDay(today)}
        </span>
      </div>

      {/* On a wide screen the cards flow into columns; on a phone they stack in order. */}
      <div className="lg:columns-2 2xl:columns-3 lg:gap-5 lg:[&>*]:break-inside-avoid">
      <OfflineCard className="mt-4" />
      <AttendanceCard overall={data.overall} trend={trend} target={target} />
      {camu && <CamuStatus camu={camu} className="mt-3.5" />}
      {!camu && native && (
        <div className="mt-4 px-5">
          <ConnectCamu />
        </div>
      )}
      {!camu && !native && (
        <div className="mt-4 px-5">
          <button
            type="button"
            onClick={openWebCamu}
            className="flex w-full items-center gap-3 rounded-2xl border-[1.5px] border-dashed border-accent/40 bg-accent-soft px-4 py-3.5 text-left transition active:scale-[0.99]"
          >
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-white">
              <ShieldCheck size={19} />
            </span>
            <span className="min-w-0">
              <span className="block text-[14.5px] font-extrabold text-accent">Connect MyCamu</span>
              <span className="block text-[12.5px] text-muted">Sign in to see attendance, timetable, mess &amp; make outpasses.</span>
            </span>
          </button>
        </div>
      )}

      {/* Two by two: the day's facts, each a tap into its screen. */}
      <TodayStats classes={classes} range={range} today={today} work={work} />

      {/* The day, as a timeline. */}
      <TodaySchedule camu={camu} classes={classes} dayOff={dayOff} hm={hm} slots={slots} subjectById={subjectById} todaySessions={todaySessions} />

      {/* Tasks and the quick ways in, side by side like the desk. */}
      <TodayActions today={today} work={work} />

      {/* Web / iPhone: turn on notifications (hidden on the app) */}
      <WebNotify className="mt-8" />

      {/* DockIn 3 preview: the way into Outpass */}
      <OutpassEntry className="mt-8" />
      </div>

      <Sheet open={bell} onClose={() => setBell(false)} title="Updates">
        <Updates
          rows={bellRows}
          read={readKeys}
          onMarkRead={markRead}
          onClose={() => setBell(false)}
        />
      </Sheet>
    </div>
  );
}
