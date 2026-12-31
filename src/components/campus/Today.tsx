"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Bell, CalendarDays, Check, ClipboardList, DoorOpen, ListTodo, MessageCircle, Plus, QrCode, ShieldCheck, X } from "lucide-react";
import { AnnouncementBar } from "@/components/AccountNotices";
import { CamuStatus, ConnectCamu } from "@/components/College";
import { OfflineCard } from "@/components/Offline";
import { OutpassEntry } from "@/components/v3/OutpassEntry";
import { WebNotify } from "@/components/WebNotify";
import { openWebCamu } from "@/lib/camu/sheet";
import { Avatar, cx, useToast } from "@/components/ui";
import { classesOn, cleanName, type AttendanceData, type ViewSession } from "@/lib/college";
import { clock, joinLabs, moment, type DayClassInfo, type Go } from "@/lib/campus/day";
import { dayOff } from "@/lib/campus/dayoff";
import { newYearLine } from "@/lib/campus/season";
import { outlook, outlookLine } from "@/lib/campus/semester";
import { dayClosure } from "@/lib/calendar";
import { addDays, fmtDay, fmtTime, toMinutes } from "@/lib/dates";
import { freeNow } from "@/lib/freeNow";
import { useFriendStats } from "@/lib/friendStats";
import { useEvents, useFriends } from "@/lib/hooks";
import { showMessPass } from "@/lib/messPass";
import { addTask, setTaskDone } from "@/lib/repo";
import { dueLabel, parseQuick } from "@/lib/tasks";
import { goTab } from "@/lib/tabs";
import { useFlags } from "@/lib/telemetry";
import { openOutpass } from "@/lib/v3/ui";
import type { CamuState } from "@/lib/native";
import type { Profile, Subject, Task } from "@/lib/types";
import { H2, pctText } from "./bits";
import { WeekBars } from "./Day";
import { DayOffCard } from "./DayOff";
import { PassSheet, usePassSvg } from "./MessPass";
import { SceneBar, skyVars, useMinute } from "./Scene";
import { fireworks, useSeason } from "./Season";
import { Shortcuts } from "./Shortcuts";
import { breakOf, type Sem } from "./useSem";
import { CampusView, Pic3D } from "./View";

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
  const toast = useToast();
  const friends = useFriends();
  const events = useEvents();
  const season = useSeason();
  const sky = useRef<HTMLElement>(null);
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
  const list = useMemo(() => joinLabs(day), [day]);

  // Who shares their day and has no class this minute.
  const free = useMemo(() => {
    if (!stats || !friends) return [];
    const people = friends.filter((f) => f.status === "accepted").map((f) => ({ name: f.name.split(" ")[0], s: stats.get(f.id) ?? null }));
    if (!people.some((p) => p.s)) return [];
    return freeNow(people, today, t).rows.filter((r) => r.slots?.length && !r.current).map((r) => r.p.name);
  }, [stats, friends, today, t]);

  const tomorrow = useMemo(() => {
    const d = addDays(today, 1);
    const shut = dayClosure(events ?? [], d);
    // MyCamu may post a class on a holiday; on a Saturday it means it.
    const c = camu && (!shut || shut.kind === "weekend") ? classesOn(camu, d)[0] : undefined;
    return c ? { from: toMinutes(c.from), room: c.room, name: cleanName(c.name) } : null;
  }, [camu, today, events]);

  const off = useMemo(() => {
    const c = holiday ? { name: holiday, kind: "custom" } : dayClosure(events ?? [], today);
    return dayOff({ date: today, closure: c, brk: breakOf(sem, profile.semEnds) });
  }, [holiday, events, today, sem, profile.semEnds]);
  const due = tasks.find((x) => x.dueDate === today);
  const name = profile.name.trim().split(/\s+/)[0] || "there";
  const examDays = exam?.dueDate ? Math.round((new Date(`${exam.dueDate}T00:00`).getTime() - new Date(`${today}T00:00`).getTime()) / 86400000) : null;
  const m = moment({
    t,
    name,
    classes: day,
    meals: [],
    free,
    holiday,
    semOver: sem?.phase === "over" || !!sem?.soon,
    nextSem: sem ? (sem.soon ? fmtDay(sem.soon) : fmtDay(sem.next.start)) : null,
    semNew: camu && sem && !sem.left && !sem.soon && sem.phase === "fresh" ? sem.name : null,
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
  const target = profile.target ?? 75;
  const zero = !!sem?.stale;
  const running = !zero && sem?.phase === "live";
  const low = running ? data.stats.filter((x) => x.summary.total > 0 && (x.summary.attended / x.summary.total) * 100 + 1e-9 < target) : [];
  const o = outlook(zero ? 0 : data.overall.attended, zero ? 0 : data.overall.total, sem?.left ? sem.left.total : null, target);
  const pct = o.pct;
  const line = pct === null ? (sem?.soon ? `Starts ${fmtDay(sem.soon)}, counting from zero` : "Counts from your first marked class") : outlookLine(o, target, sem?.phase);

  const year = season === "newyear" ? newYearLine(today, t) : null;
  // The night it turns, and the day after: a few fireworks each time Today is opened afresh.
  const party = !!year?.day && (today.endsWith("01-01") || t >= 1080);
  useEffect(() => {
    if (!party) return;
    const id = window.setTimeout(() => sky.current && fireworks(sky.current, 6), 900);
    return () => window.clearTimeout(id);
  }, [party]);

  const ends = list.reduce((x, c) => Math.max(x, c.to), 0);
  const [pass, setPass] = useState(false);
  const svg = usePassSvg((camu?.cafeteria?.qr || profile.messQr || "").trim());
  const [quick, setQuick] = useState("");
  const allSubjects = useMemo(() => [...subjects.values()], [subjects]);
  async function add() {
    const draft = quick.trim() ? parseQuick(quick, allSubjects, today) : null;
    if (!draft?.title) return;
    setQuick("");
    await addTask(draft);
    toast.show(`Added: ${draft.title}`);
  }

  return (
    <div className="cd-page cd-today">
      <SceneBar path="/" title="Today" right={buttons} sky={t} after={200} />
      <header ref={sky} className="cp-scene cp-hero" style={skyVars(t)}>
        <CampusView t={t} />
        <div className="cp-herotext">
          <div className="flex items-center gap-2">
            <p className="min-w-0 flex-1 truncate text-[16px] font-semibold">{fmtDay(today)}</p>
            {buttons}
          </div>
          <p className="mt-4 text-[15.5px] font-semibold">{m.over}</p>
          <h1 className="mt-1 line-clamp-2 text-[36px] leading-[1.04] font-bold tracking-[-0.035em] [overflow-wrap:anywhere]">{m.title}</h1>
          <p className="mt-1.5 line-clamp-2 max-w-[24rem] text-[16px] leading-snug font-medium">{m.line}</p>
          {m.progress !== undefined && (
            <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-black/20" role="progressbar" aria-valuenow={Math.round(m.progress * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Class progress">
              <div className="h-full origin-left rounded-full bg-current" style={{ transform: `scaleX(${m.progress})` }} />
            </div>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            {year && (
              <button type="button" className="cp-btn cp-year" onClick={() => sky.current && fireworks(sky.current)}>
                <Pic3D pic="party" size={26} /> {year.text}
              </button>
            )}
            {m.action && Icon && !(year && off?.kind === "break") && (
              <button type="button" className="cp-btn" onClick={() => go(m.action!.go)}>
                <Icon size={19} strokeWidth={2.2} /> {m.action.label}
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="cp-sheet space-y-7 pb-4">
        <div className="cd-notes space-y-7 empty:hidden">
        <AnnouncementBar className="mx-5" />
        <OfflineCard />
        {!camu && native && (
          <div className="px-5">
            <ConnectCamu />
          </div>
        )}
        {!camu && !native && (
          <div className="px-5">
            <button type="button" onClick={() => openWebCamu()} className="lift flex w-full items-center gap-3 rounded-3xl px-4 py-3.5 text-left">
              <ShieldCheck size={22} className="shrink-0 text-safe" />
              <span className="min-w-0">
                <span className="block text-[16px] font-bold">Connect MyCamu</span>
                <span className="block text-[14px] text-muted">Your classes, attendance, mess and outpasses.</span>
              </span>
            </button>
          </div>
        )}

        <OutpassEntry liveOnly />
        </div>

        <Shortcuts tasks={tasks} today={today} passReady={!!svg} onPass={() => (svg ? setPass(true) : showMessPass())} />

        {(list.length > 0 || camu || hasSlots || off) && (
          <section aria-label="Today's classes" className="cd-panel">
            <H2
              right={
                <Link href="/timetable" className="shrink-0 py-1 text-[14.5px] font-semibold text-muted">
                  Timetable
                </Link>
              }
            >
              Today&apos;s classes
            </H2>
            {list.length ? (
              <>
                <p className="mt-0.5 px-5 text-[14.5px] text-muted">
                  {t >= ends ? "All done for today" : `${list.length} ${list.length === 1 ? "class" : "classes"}, done by ${clock(ends, true)}`}
                </p>
                <ul className="mt-1.5 px-5">
                  {list.map((c, i) => {
                    const now = t >= c.from && t < c.to;
                    const past = t >= c.to;
                    return (
                      <li key={i} className="ruled-row">
                        <button type="button" onClick={() => go("timetable")} className="flex w-full items-center gap-3.5 py-3 text-left">
                          <span className="w-[56px] shrink-0">
                            <span className={cx("block text-[16px] font-bold tnum", past && "text-muted")}>{clock(c.from)}</span>
                            <span className="block text-[13px] text-muted tnum">{clock(c.to)}</span>
                          </span>
                          <span className={cx("w-1 shrink-0 self-stretch rounded-full", now ? "bg-orange" : past ? "bg-surface-2" : "bg-run")} aria-hidden />
                          <span className="min-w-0 flex-1">
                            <span className={cx("line-clamp-2 text-[16px] leading-tight font-bold", past && "text-muted")}>{c.name}</span>
                            {c.room && <span className="mt-0.5 block truncate text-[14px] text-muted">{c.room}</span>}
                          </span>
                          {c.status === "present" ? (
                            <Check size={20} strokeWidth={2.8} className="shrink-0 text-safe" aria-label="Present" />
                          ) : c.status === "absent" ? (
                            <X size={20} strokeWidth={2.8} className="shrink-0 text-danger" aria-label="Absent" />
                          ) : now ? (
                            <span className="shrink-0 text-[14px] font-bold text-accent">Now</span>
                          ) : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </>
            ) : (
              <DayOffCard off={off} tomorrow={tomorrow ? `Tomorrow starts at ${clock(tomorrow.from, true)}` : null} onClick={() => go("timetable")} />
            )}
          </section>
        )}
        {manual}

        <section aria-label="To-dos" className="cd-panel">
          <H2
            right={
              <Link href="/tasks" className="shrink-0 py-1 text-[14.5px] font-semibold text-muted">
                {tasks.length > 4 ? `All ${tasks.length}` : "Tasks"}
              </Link>
            }
          >
            To-dos
          </H2>
          <ul className="mt-1 px-5">
            {tasks.slice(0, 4).map((x) => {
              const late = !!x.dueDate && x.dueDate < today;
              return (
                <li key={x.id} className="ruled-row flex items-center gap-1">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={false}
                    aria-label={`Done: ${x.title}`}
                    onClick={() => {
                      void setTaskDone(x.id, true);
                      toast.show(`Done: ${x.title}`, () => void setTaskDone(x.id, false));
                    }}
                    className="group -ml-2 grid size-11 shrink-0 place-items-center"
                  >
                    <span className="grid size-6 place-items-center rounded-full border-2 border-muted text-transparent group-active:border-safe group-active:bg-safe group-active:text-bg">
                      <Check size={14} strokeWidth={3.5} />
                    </span>
                  </button>
                  <Link href="/tasks" className="min-w-0 flex-1 py-3">
                    <span className="block truncate text-[16px] font-bold">{x.title}</span>
                    <span className={cx("block truncate text-[14px]", late ? "font-semibold text-danger" : x.dueDate === today ? "font-semibold text-warn" : "text-muted")}>
                      {x.kind === "exam" ? "Exam, " : ""}
                      {dueLabel(x, today).replace(" · ", ", ")}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <form
            className="mx-5 mt-2 flex items-center gap-2 rounded-full bg-card py-1.5 pr-1.5 pl-5"
            onSubmit={(e) => {
              e.preventDefault();
              void add();
            }}
          >
            <input value={quick} onChange={(e) => setQuick(e.target.value)} placeholder="Add a to-do, like DBMS quiz friday" aria-label="Add a to-do" enterKeyHint="done" className="h-10 min-w-0 flex-1 bg-transparent text-[15.5px] outline-none placeholder:text-muted" />
            <button type="submit" disabled={!quick.trim()} aria-label="Add" className="grid size-10 shrink-0 place-items-center rounded-full bg-ink text-on-ink disabled:opacity-30">
              <Plus size={20} />
            </button>
          </form>
        </section>

        <div className="cd-side space-y-7">
        <section aria-label="Attendance" className="px-5">
          <Link href="/attendance" className="cd-white block rounded-3xl bg-card px-5 py-4">
            <span className="flex items-center gap-4">
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-bold">Attendance{sem ? `, ${sem.name}` : ""}</span>
                <span className="mt-0.5 block text-[14.5px] text-muted">{line}</span>
              </span>
              <span className={cx("cp-num shrink-0 text-[32px]", pct !== null && (pct + 1e-9 < target ? "text-danger" : "text-safe"))}>{pct === null ? "0%" : pctText(pct, target)}</span>
            </span>
            {low.length > 0 && (
              <span className="mt-2 block text-[14.5px] font-semibold text-danger">{low.length === 1 ? `${low[0].subject.name} is below ${target}%` : `${low.length} subjects are below ${target}%`}</span>
            )}
            {!zero && <WeekBars sessions={data.sessions} today={today} />}
          </Link>
        </section>
        <WebNotify />
        {camu && <CamuStatus camu={camu} />}
        </div>
      </div>
      <PassSheet open={pass} onClose={() => setPass(false)} svg={svg} name={profile.name} />
    </div>
  );
}
