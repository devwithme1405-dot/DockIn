"use client";

import { useCallback, useMemo, type ReactNode } from "react";
import Link from "next/link";
import { Bell, CalendarDays, ClipboardList, DoorOpen, ListTodo, MessageCircle, QrCode, ShieldCheck } from "lucide-react";
import { AnnouncementBar } from "@/components/AccountNotices";
import { CamuStatus, ConnectCamu } from "@/components/College";
import { OfflineCard } from "@/components/Offline";
import { OutpassEntry } from "@/components/v3/OutpassEntry";
import { WebNotify } from "@/components/WebNotify";
import { WhatsNew } from "@/components/WhatsNew";
import { openWebCamu } from "@/components/camu/WebCamu";
import { Avatar, cx } from "@/components/ui";
import { classesOn, cleanName, type AttendanceData, type ViewSession } from "@/lib/college";
import { buildStops, moment, type DayClassInfo, type Go, type Stop } from "@/lib/campus/day";
import { addDays, fmtDay, fmtTime, toDateStr, toMinutes, weekdayOf } from "@/lib/dates";
import { MEALS, dayHasFood, menuForDay } from "@/lib/mess";
import { dishesOf, mealsOf, type MealNow } from "@/lib/meals";
import { freeNow } from "@/lib/freeNow";
import { useFriendStats } from "@/lib/friendStats";
import { useFriends } from "@/lib/hooks";
import { showMessPass } from "@/lib/messPass";
import { goTab } from "@/lib/tabs";
import { useFlags } from "@/lib/telemetry";
import { openOutpass } from "@/lib/v3/ui";
import type { CamuState } from "@/lib/native";
import type { Profile, Subject, Task } from "@/lib/types";
import { H_CAMPUS, campusArt, lookFrom } from "./art";
import { DayMap } from "./DayMap";
import { Art, SceneBar, skyVars, useMinute } from "./Scene";
import { WeekStickers } from "./Stickers";
import type { Sem } from "./useSem";

/** The mess day: Camu's own timings, else the week the student typed. */
export function useMeals(camu: CamuState | null, profile: Profile | undefined): MealNow[] {
  const meals = camu?.cafeteria?.meals;
  const wd = weekdayOf(toDateStr());
  return useMemo(() => {
    const real = mealsOf(meals);
    if (real.length) return real;
    const day = menuForDay(profile?.messMenu, wd);
    if (!dayHasFood(day)) return [];
    const till: Record<string, number> = { breakfast: 570, lunch: 870, snacks: 1080, dinner: 1290 };
    return MEALS.filter((m) => day[m.key]).map((m) => ({ name: m.label, from: toMinutes(m.from), to: till[m.key], dishes: dishesOf([day[m.key] as string]) }));
  }, [meals, profile?.messMenu, wd]);
}

const ICON: Record<Go, typeof Bell> = { timetable: CalendarDays, mess: QrCode, friends: MessageCircle, outpass: DoorOpen, tasks: ListTodo, attendance: ClipboardList, connect: ShieldCheck };

export function CampusToday({
  profile,
  data,
  camu,
  native,
  today,
  classes,
  subjects,
  tasks,
  exam,
  holiday,
  sem,
  urgent,
  onBell,
  manual,
  hasSlots,
}: {
  profile: Profile;
  data: AttendanceData;
  camu: CamuState | null;
  native: boolean;
  today: string;
  /** Today's classes in order, cancelled ones left out. */
  classes: ViewSession[];
  subjects: Map<string, Subject>;
  /** Not done yet, soonest first. */
  tasks: Task[];
  exam: Task | undefined;
  holiday: string | null;
  sem: Sem | null;
  urgent: boolean;
  onBell: () => void;
  /** Marking by hand, for a phone without Camu. */
  manual: ReactNode;
  hasSlots: boolean;
}) {
  const t = useMinute();
  const flags = useFlags();
  const meals = useMeals(camu, profile);
  const look = useMemo(() => lookFrom(profile.look), [profile.look]);
  const friends = useFriends();
  const stats = useFriendStats();

  const day = useMemo<DayClassInfo[]>(
    () =>
      classes.map((c) => {
        const s = subjects.get(c.subjectId);
        const from = toMinutes(c.start);
        return {
          from,
          to: Math.max(from + 5, toMinutes(c.end || c.start)),
          room: c.room?.trim() ?? "",
          name: s?.name ?? "Class",
          short: s?.code || (s?.name ?? "Class"),
          status: c.status === "present" || c.status === "absent" ? c.status : null,
        };
      }),
    [classes, subjects],
  );
  const stops = useMemo(() => buildStops({ classes: day, meals, gate: flags.outpass }), [day, meals, flags.outpass]);

  // Who shares their day and has no class this minute.
  const free = useMemo(() => {
    if (!stats || !friends) return [];
    const people = friends.filter((f) => f.status === "accepted").map((f) => ({ name: f.name.split(" ")[0], s: stats.get(f.id) ?? null }));
    if (!people.some((p) => p.s)) return [];
    return freeNow(people, today, t).rows.filter((r) => r.slots?.length && !r.current).map((r) => r.p.name);
  }, [stats, friends, today, t]);

  const tomorrow = useMemo(() => {
    const d = addDays(today, 1);
    const c = camu ? classesOn(camu, d)[0] : undefined;
    return c ? { from: toMinutes(c.from), room: c.room, name: cleanName(c.name) } : null;
  }, [camu, today]);

  const due = tasks.find((x) => x.dueDate === today);
  const name = profile.name.trim().split(/\s+/)[0] || "there";
  const examDays = exam?.dueDate ? Math.round((new Date(`${exam.dueDate}T00:00`).getTime() - new Date(`${today}T00:00`).getTime()) / 86400000) : null;
  const m = moment({
    t,
    name,
    classes: day,
    meals,
    free,
    holiday,
    semOver: sem?.phase === "over",
    nextSem: sem ? fmtDay(sem.next.start) : null,
    semNew: sem?.stale && sem.phase === "fresh" ? sem.name : null,
    hasTimetable: !!camu || hasSlots,
    dueToday: due ? { title: due.title, time: due.dueTime ? toMinutes(due.dueTime) : null } : null,
    exam: exam && examDays !== null ? { title: exam.title, days: examDays, when: `${fmtDay(exam.dueDate!)}${exam.dueTime ? `, ${fmtTime(exam.dueTime)}` : ""}${exam.room ? `, ${exam.room}` : ""}` } : null,
    tomorrow,
    outpass: flags.outpass,
  });

  const go = useCallback(
    (to: Go) => {
      if (to === "mess") showMessPass();
      else if (to === "outpass") openOutpass("new");
      else if (to === "timetable") goTab("/timetable");
      else if (to === "friends") goTab("/circle");
      else if (to === "tasks") goTab("/tasks");
      else if (to === "attendance") goTab("/attendance");
      else if (native) goTab("/settings");
      else openWebCamu();
    },
    [native],
  );
  const onStop = useCallback(
    (s: Stop) => go(s.kind === "block" ? "timetable" : s.kind === "gate" ? "outpass" : s.kind === "hostel" ? "tasks" : "mess"),
    [go],
  );

  const Icon = m.action ? ICON[m.action.go] : null;
  const long = m.title.length > 15;
  const buttons = (
    <>
      {flags.outpass && (
        <button type="button" className="cp-round" onClick={() => openOutpass("new")} aria-label="Outpass">
          <DoorOpen size={20} strokeWidth={2.2} />
        </button>
      )}
      <button type="button" className="cp-round" onClick={onBell} aria-label="Updates">
        <Bell size={20} strokeWidth={2.2} />
        {urgent && <span className="cp-dot" aria-hidden />}
      </button>
      <Link href="/settings" aria-label="Profile and settings" className="rounded-full bg-white p-[2px]">
        <Avatar name={profile.name || "You"} avatar={profile.avatar} size={40} />
      </Link>
    </>
  );
  const overdue = tasks.filter((x) => x.dueDate && x.dueDate < today).length;
  const dueN = tasks.filter((x) => x.dueDate === today).length;

  return (
    <div className="cp-today">
      <WhatsNew />
      <SceneBar path="/" title={name} right={buttons} sky={t} after={300} />
      <header className="cp-scene" style={{ ...skyVars(t), minHeight: "calc(var(--sat) + 408px)" }}>
        <Art html={campusArt(t)} h={H_CAMPUS} />
        <div className="relative px-5 pt-[calc(var(--sat)+0.6rem)] pb-[170px]">
          <div className="flex items-center gap-2">
            <p className="min-w-0 flex-1 truncate text-[16px] font-semibold">{fmtDay(today)}</p>
            {buttons}
          </div>
          <p className="mt-3 text-[16px] font-semibold">{m.over}</p>
          <h1 className={cx("mt-1 line-clamp-2 font-bold tracking-[-0.045em] [overflow-wrap:anywhere]", long ? "text-[34px] leading-[1.02]" : "text-[46px] leading-[0.98]")}>{m.title}</h1>
          <p className="mt-2 line-clamp-2 max-w-[19rem] text-[16px] leading-snug font-medium">{m.line}</p>
          {m.progress !== undefined && (
            <div className="mt-3.5 h-2 w-[13rem] overflow-hidden rounded-full bg-black/20" role="progressbar" aria-valuenow={Math.round(m.progress * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Class progress">
              <div className="h-full origin-left rounded-full bg-current" style={{ transform: `scaleX(${m.progress})` }} />
            </div>
          )}
          {m.action && Icon && (
            <button type="button" className="cp-btn mt-3.5" onClick={() => go(m.action!.go)}>
              <Icon size={19} strokeWidth={2.2} /> {m.action.label}
            </button>
          )}
        </div>
      </header>

      <DayMap stops={stops} t={t} look={look} onStop={onStop} />

      <div className="cp-sheet space-y-6 pb-4">
        <AnnouncementBar className="mx-5" />
        <OfflineCard />
        {!camu && native && (
          <div className="px-5">
            <ConnectCamu />
          </div>
        )}
        {!camu && !native && (
          <div className="px-5">
            <button type="button" onClick={openWebCamu} className="lift flex w-full items-center gap-3 rounded-3xl px-4 py-3.5 text-left">
              <ShieldCheck size={22} className="shrink-0 text-safe" />
              <span className="min-w-0">
                <span className="block text-[16px] font-bold">Connect MyCamu</span>
                <span className="block text-[14px] text-muted">Your classes, attendance, mess and outpasses.</span>
              </span>
            </button>
          </div>
        )}
        {(overdue > 0 || dueN > 0) && (
          <Link href="/tasks" className="mx-5 flex items-center gap-3 rounded-3xl bg-danger-soft px-4 py-3 text-danger">
            <ListTodo size={21} className="shrink-0" />
            <span className="min-w-0 flex-1 text-[15.5px] font-bold">
              {[overdue && `${overdue} overdue`, dueN && `${dueN} due today`].filter(Boolean).join(", ")}
            </span>
            <span className="text-[14.5px] font-semibold">Open</span>
          </Link>
        )}
        {manual}
        <WeekStickers sessions={data.sessions} today={today} />
        <OutpassEntry liveOnly />
        <WebNotify />
        {camu && <CamuStatus camu={camu} />}
      </div>
    </div>
  );
}
