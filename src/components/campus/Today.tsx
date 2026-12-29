"use client";

import { useCallback, useMemo, type ReactNode } from "react";
import Link from "next/link";
import { Bell, CalendarDays, Check, ChevronRight, ClipboardList, DoorOpen, GraduationCap, ListTodo, MessageCircle, QrCode, ShieldCheck, TriangleAlert, Utensils, X } from "lucide-react";
import { AnnouncementBar } from "@/components/AccountNotices";
import { CamuStatus, ConnectCamu } from "@/components/College";
import { OfflineCard } from "@/components/Offline";
import { OutpassEntry } from "@/components/v3/OutpassEntry";
import { WebNotify } from "@/components/WebNotify";
import { WhatsNew } from "@/components/WhatsNew";
import { openWebCamu } from "@/components/camu/WebCamu";
import { Avatar, cx } from "@/components/ui";
import { classesOn, cleanName, type AttendanceData, type ViewSession } from "@/lib/college";
import { clock, dayItems, moment, type DayClassInfo, type Go } from "@/lib/campus/day";
import { outlook, outlookLine } from "@/lib/campus/semester";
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
import { H2, pctText } from "./bits";
import { DayRuler, WeekBars } from "./Day";
import { H_SKYLINE, skylineArt } from "./art";
import { Art, SceneBar, skyVars, useMinute } from "./Scene";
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
  const items = useMemo(() => dayItems(day, meals), [day, meals]);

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
    semOver: sem?.phase === "over" || !!sem?.soon,
    nextSem: sem ? (sem.soon ? fmtDay(sem.soon) : fmtDay(sem.next.start)) : null,
    semNew: sem?.stale && !sem.soon && sem.phase === "fresh" ? sem.name : null,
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
  const Icon = m.action ? ICON[m.action.go] : null;
  const buttons = (
    <>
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

  const target = profile.target ?? 75;
  const zero = !!sem?.stale;
  const running = !zero && sem?.phase === "live";
  const low = running ? data.stats.filter((x) => x.summary.total > 0 && (x.summary.attended / x.summary.total) * 100 + 1e-9 < target) : [];
  const o = outlook(zero ? 0 : data.overall.attended, zero ? 0 : data.overall.total, sem?.left ? sem.left.total : null, target);
  const pct = o.pct;
  const line = pct === null ? (sem?.soon ? `Starts ${fmtDay(sem.soon)}, counting from zero` : "Counts from your first marked class") : outlookLine(o, target, sem?.phase);

  const nClass = items.filter((x) => x.kind === "class").length;
  const ends = items.reduce((x, i) => (i.kind === "class" ? Math.max(x, i.to) : x), 0);
  // What is on and what is still to come; the rest of the day is one tap away.
  const ahead = items.filter((x) => x.to > t);
  const rows = (ahead.length ? ahead : items).slice(0, 5);
  const needs: { key: string; icon: typeof Bell; tone: string; title: string; sub: string; href: string }[] = [];
  if (exam && examDays !== null && examDays <= 14)
    needs.push({ key: "exam", icon: GraduationCap, tone: "text-run bg-run-soft", title: exam.title, sub: `Exam ${examDays === 0 ? "today" : examDays === 1 ? "tomorrow" : `in ${examDays} days`}${exam.room ? `, ${exam.room}` : ""}`, href: "/tasks" });
  if (overdue || dueN)
    needs.push({ key: "due", icon: ListTodo, tone: "text-danger bg-danger-soft", title: [overdue && `${overdue} overdue`, dueN && `${dueN} due today`].filter(Boolean).join(", "), sub: (tasks.find((x) => x.dueDate && x.dueDate <= today)?.title ?? "Tasks"), href: "/tasks" });
  if (low.length)
    needs.push({ key: "low", icon: TriangleAlert, tone: "text-warn bg-warn-soft", title: low.length === 1 ? `${low[0].subject.name} is below ${target}%` : `${low.length} subjects below ${target}%`, sub: low.length === 1 ? pctText((low[0].summary.attended / low[0].summary.total) * 100, target) : low.map((x) => x.subject.code || x.subject.name).slice(0, 3).join(", "), href: "/attendance" });

  return (
    <div>
      <WhatsNew />
      <SceneBar path="/" title="Today" right={buttons} sky={t} after={200} />
      <header className="cp-scene" style={skyVars(t)}>
        <Art html={skylineArt(Math.floor(t / 5) * 5)} h={H_SKYLINE} />
        <div className="relative px-5 pt-[calc(var(--sat)+0.6rem)] pb-[92px]">
          <div className="flex items-center gap-2">
            <p className="min-w-0 flex-1 truncate text-[16px] font-semibold">{fmtDay(today)}</p>
            {buttons}
          </div>
          <p className="mt-6 text-[15.5px] font-semibold">{m.over}</p>
          <h1 className="mt-1 line-clamp-2 text-[34px] leading-[1.06] font-bold tracking-[-0.035em] [overflow-wrap:anywhere]">{m.title}</h1>
          <p className="mt-1.5 line-clamp-2 max-w-[24rem] text-[16px] leading-snug font-medium">{m.line}</p>
          {m.progress !== undefined && (
            <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-black/20" role="progressbar" aria-valuenow={Math.round(m.progress * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Class progress">
              <div className="h-full origin-left rounded-full bg-current" style={{ transform: `scaleX(${m.progress})` }} />
            </div>
          )}
          {m.action && Icon && (
            <button type="button" className="cp-btn mt-4" onClick={() => go(m.action!.go)}>
              <Icon size={19} strokeWidth={2.2} /> {m.action.label}
            </button>
          )}
        </div>
      </header>

      <div className="cp-sheet space-y-7 pb-4">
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

        <OutpassEntry liveOnly />

        {items.length > 0 && (
          <section aria-label="Your day">
            <H2
              right={
                <Link href="/timetable" className="shrink-0 py-1 text-[14.5px] font-semibold text-muted">
                  Full day
                </Link>
              }
            >
              {nClass ? `${nClass} ${nClass === 1 ? "class" : "classes"}, done by ${clock(ends)}` : "No classes today"}
            </H2>
            <DayRuler items={items} t={t} />
            <ul className="mt-2 px-5">
              {rows.map((i) => {
                const now = t >= i.from && t < i.to;
                return (
                  <li key={i.id} className="ruled-row">
                    <button type="button" onClick={() => go(i.kind === "meal" ? "mess" : "timetable")} className="flex w-full items-center gap-3.5 py-3 text-left">
                      <span className="w-[62px] shrink-0">
                        <span className="block text-[16px] font-bold tnum">{clock(i.from)}</span>
                        <span className="block text-[13px] text-muted tnum">{clock(i.to)}</span>
                      </span>
                      <span className={cx("w-1 shrink-0 self-stretch rounded-full", now ? "bg-orange" : i.kind === "meal" ? "bg-[var(--mess-soft)]" : "bg-surface-2")} aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 text-[16px] leading-tight font-bold">{i.title}</span>
                        {i.sub && <span className="mt-0.5 block truncate text-[14px] text-muted">{i.sub}</span>}
                      </span>
                      {i.kind === "meal" ? (
                        <Utensils size={18} className="shrink-0 text-mess" aria-hidden />
                      ) : i.status === "present" ? (
                        <Check size={20} strokeWidth={2.8} className="shrink-0 text-safe" aria-label="Present" />
                      ) : i.status === "absent" ? (
                        <X size={20} strokeWidth={2.8} className="shrink-0 text-danger" aria-label="Absent" />
                      ) : now ? (
                        <span className="shrink-0 text-[14px] font-bold text-accent">Now</span>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        {manual}

        {needs.length > 0 && (
          <section aria-label="Needs you">
            <H2>Needs you</H2>
            <ul className="mt-1 px-5">
              {needs.map(({ key, icon: I, tone, title, sub, href }) => (
                <li key={key} className="ruled-row">
                  <Link href={href} className="flex items-center gap-3.5 py-3">
                    <span className={cx("grid size-11 shrink-0 place-items-center rounded-2xl", tone)}>
                      <I size={20} strokeWidth={2.2} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[16px] font-bold">{title}</span>
                      <span className="block truncate text-[14px] text-muted">{sub}</span>
                    </span>
                    <ChevronRight size={18} className="shrink-0 text-muted" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-label="Attendance" className="px-5">
          <Link href="/attendance" className="block rounded-3xl bg-card px-5 py-4">
            <span className="flex items-center gap-4">
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-bold">Attendance{sem ? `, ${sem.name}` : ""}</span>
                <span className="mt-0.5 block text-[14.5px] text-muted">{line}</span>
              </span>
              <span className={cx("cp-num shrink-0 text-[32px]", pct !== null && (pct + 1e-9 < target ? "text-danger" : "text-safe"))}>{pct === null ? "0%" : pctText(pct, target)}</span>
            </span>
            {!zero && <WeekBars sessions={data.sessions} today={today} />}
          </Link>
        </section>
        <WebNotify />
        {camu && <CamuStatus camu={camu} />}
      </div>
    </div>
  );
}
