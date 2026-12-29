import type { MealNow } from "../meals";

export interface DayClassInfo {
  /** Minutes since midnight. */
  from: number;
  to: number;
  room: string;
  name: string;
  /** Short name for when the college gave no room. */
  short: string;
  status: "present" | "absent" | "cancelled" | null;
}

const pad = (n: number) => String(n).padStart(2, "0");
/** 565 → "9:25"; with `ap`, "9:25 AM". */
export function clock(m: number, ap = false): string {
  const h = Math.floor(m / 60) % 24;
  return `${h % 12 || 12}:${pad(m % 60)}${ap ? (h < 12 ? " AM" : " PM") : ""}`;
}
/** 95 → "1h 35m". */
export function span(m: number): string {
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}`;
}

/** Back-to-back periods of one subject in one room are one class (a lab). */
export function joinLabs(list: DayClassInfo[]): DayClassInfo[] {
  const out: DayClassInfo[] = [];
  for (const c of [...list].sort((a, b) => a.from - b.from)) {
    const last = out[out.length - 1];
    if (last && last.name === c.name && last.room === c.room && c.from - last.to <= 5 && last.status === c.status) last.to = Math.max(last.to, c.to);
    else out.push({ ...c });
  }
  return out;
}

const GATE_CLOSES = 19 * 60;

// ---------- the day, in order ----------

export interface DayItem {
  id: string;
  kind: "class" | "meal";
  title: string;
  /** Room, or what is on the plate. */
  sub: string;
  from: number;
  to: number;
  status?: DayClassInfo["status"];
}

/** Classes and meals of a day as one list. */
export function dayItems(list: DayClassInfo[], meals: MealNow[]): DayItem[] {
  return [
    ...joinLabs(list).map((c, i): DayItem => ({ id: `c${i}`, kind: "class", title: c.name, sub: c.room, from: c.from, to: c.to, status: c.status })),
    ...meals.map((m): DayItem => ({ id: `m-${m.name}`, kind: "meal", title: m.name, sub: m.dishes.slice(0, 3).join(", "), from: m.from, to: m.to })),
  ].sort((a, b) => a.from - b.from || a.to - b.to);
}

// ---------- the one thing that matters now ----------

export type Go = "timetable" | "mess" | "friends" | "outpass" | "tasks" | "attendance" | "connect";

export interface Moment {
  over: string;
  title: string;
  line: string;
  /** 0–1, while a class is running. */
  progress?: number;
  action?: { label: string; go: Go };
}

export interface MomentInput {
  t: number;
  name: string;
  classes: DayClassInfo[];
  meals: MealNow[];
  /** Names of friends free right now (only those who share their day). */
  free: string[];
  holiday: string | null;
  /** The semester's teaching is over. */
  semOver: boolean;
  /** When the next one starts, e.g. "Mon, 4 Jan". */
  nextSem: string | null;
  /** A semester that has begun while the college still shows the last one, e.g. "Sem 4". */
  semNew?: string | null;
  /** Any timetable at all to go by. */
  hasTimetable: boolean;
  dueToday: { title: string; time: number | null } | null;
  exam: { title: string; days: number; when: string } | null;
  tomorrow: { from: number; room: string; name: string } | null;
  outpass: boolean;
}

const list = (n: string[]) => (n.length <= 1 ? (n[0] ?? "") : n.length <= 3 ? `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}` : `${n[0]}, ${n[1]} and ${n.length - 2} more`);

/** What Today leads with. The first rule that fits wins. */
export function moment(i: MomentInput): Moment {
  const { t } = i;
  const classes = joinLabs(i.classes.filter((c) => c.status !== "cancelled"));
  const on = classes.find((c) => t >= c.from && t < c.to);
  const next = classes.find((c) => c.from > t);
  const meal = i.meals.find((m) => t >= m.from && t < m.to);
  const hello = t < 300 ? "Up late" : t < 720 ? "Good morning" : t < 1020 ? "Good afternoon" : "Good evening";

  if (on)
    return {
      over: `Class ends in ${span(on.to - t)}`,
      title: on.room || on.short,
      line: on.name,
      progress: (t - on.from) / Math.max(1, on.to - on.from),
    };
  if (next && next.from - t <= 40)
    return {
      over: `Starts in ${span(next.from - t)}`,
      title: next.room || next.short,
      line: `${next.name}, ${clock(next.from, true)}`,
      action: { label: "See the day", go: "timetable" },
    };
  if (i.exam && i.exam.days <= 1 && (!meal || i.exam.days === 0))
    return { over: i.exam.days === 0 ? "Exam today" : "Exam tomorrow", title: i.exam.title, line: i.exam.when, action: { label: "Open tasks", go: "tasks" } };
  if (meal && meal.dishes.length)
    return {
      over: `${meal.name} till ${clock(meal.to, true)}`,
      title: meal.dishes[0],
      line: meal.dishes.slice(1, 5).join(", ") || "Being served now",
      action: { label: "Show mess pass", go: "mess" },
    };
  if (i.dueToday && t >= 1020 && !next)
    return {
      over: i.dueToday.time !== null ? `Due tonight, ${clock(i.dueToday.time, true)}` : "Due today",
      title: i.dueToday.title,
      line: i.dueToday.time !== null && i.dueToday.time > t ? `${span(i.dueToday.time - t)} left` : "Finish it before you sleep",
      action: { label: "Open tasks", go: "tasks" },
    };
  if (i.holiday) return { over: `${hello}, ${i.name}`, title: i.holiday, line: "It is a holiday. Nothing counts today." };
  if (i.semOver)
    return {
      over: `${hello}, ${i.name}`,
      title: "Semester break",
      line: i.nextSem ? `Classes start again on ${i.nextSem}` : "Enjoy the break",
      action: { label: "Final attendance", go: "attendance" },
    };
  if (i.semNew && !classes.length)
    return { over: `${hello}, ${i.name}`, title: `${i.semNew} is on`, line: "MyCamu has not posted the new timetable yet", action: { label: "Check again", go: "attendance" } };
  if (next)
    return t < 450
      ? { over: `${hello}, ${i.name}`, title: `First class ${clock(next.from)}`, line: `${next.short}${next.room ? ` in ${next.room}` : ""}`, action: { label: "See the day", go: "timetable" } }
      : {
          over: `Free till ${clock(next.from, true)}`,
          title: "Free now",
          line: i.free.length ? `${list(i.free)} ${i.free.length > 1 ? "are" : "is"} free too` : `Then ${next.short}${next.room ? ` in ${next.room}` : ""}`,
          action: i.free.length ? { label: "See friends", go: "friends" } : { label: "See the day", go: "timetable" },
        };
  if (!i.hasTimetable) return { over: hello, title: i.name, line: "Connect MyCamu and your day shows up here", action: { label: "Set it up", go: "connect" } };
  if (i.tomorrow && t >= 1140)
    return {
      over: "Tomorrow",
      title: `First class ${clock(i.tomorrow.from)}`,
      line: `${i.tomorrow.name}${i.tomorrow.room ? ` in ${i.tomorrow.room}` : ""}`,
      action: { label: "See the week", go: "timetable" },
    };
  if (classes.length && i.outpass && t < GATE_CLOSES - 30)
    return { over: "Classes are done, gate closes at 7:00 PM", title: "Step out?", line: "A day out pass takes one line", action: { label: "Make a pass", go: "outpass" } };
  return { over: hello, title: i.name, line: classes.length ? "Classes are done for today" : "No classes today" };
}

// ---------- stickers ----------

export type StickerState = "won" | "today" | "missed" | "later" | "none";

/**
 * One sticker a day, for being at every class that day. Read off the college's
 * own marks, so there is nothing to claim and nothing to fake.
 */
export function stickerFor(date: string, today: string, statuses: string[]): StickerState {
  const held = statuses.filter((s) => s !== "cancelled" && s !== "holiday");
  if (date > today) return "later";
  if (!held.length) return "none";
  if (held.includes("absent")) return "missed";
  if (held.every((s) => s === "present")) return "won";
  // Not all marked yet: today it is still open, on a past day the marks are still coming.
  return "today";
}
