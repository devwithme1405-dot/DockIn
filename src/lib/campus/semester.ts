import { LAST_TEACHING_DAY } from "../academic";
import { addDays, weekdayOf } from "../dates";
import type { CamuPeriod, CamuState } from "../native";

/**
 * Semesters: which one today belongs to, whether it is running, and how many
 * classes it still has. Pure, so every rule here is covered by tests.
 *
 * Two things went wrong without this. "You can miss N more" was worked out with
 * no idea of how many classes are left, so near the end it promised more skips
 * than there were classes. And when a semester ended, its last figure stayed on
 * screen as if it were today's.
 */

export interface Term {
  /** "2026-odd" (Jul–Dec) or "2027-even" (Jan–May). */
  key: string;
  year: number;
  odd: boolean;
  start: string;
  /** Last teaching day. */
  end: string;
  /** The college hasn't told DockIn this date; it is the usual one until the student sets it. */
  estimated: boolean;
}

/** Dates that are known. Any other semester uses the usual shape, marked estimated. */
const KNOWN: Record<string, { start?: string; end?: string }> = {
  "2026-odd": { end: LAST_TEACHING_DAY },
  "2027-even": { start: "2027-01-04" },
};

export function term(year: number, odd: boolean, ends?: Record<string, string>): Term {
  const key = `${year}-${odd ? "odd" : "even"}`;
  const known = KNOWN[key] ?? {};
  const own = ends?.[key];
  return {
    key,
    year,
    odd,
    start: known.start ?? `${year}-${odd ? "07-15" : "01-04"}`,
    end: own ?? known.end ?? `${year}-${odd ? "12-03" : "04-30"}`,
    estimated: !own && !known.end,
  };
}

/** The semester a date falls in: the latest one that has started. */
export function termOf(date: string, ends?: Record<string, string>): Term {
  const y = Number(date.slice(0, 4));
  for (const t of [term(y, true, ends), term(y, false, ends)]) if (t.start <= date) return t;
  return term(y - 1, true, ends);
}

/** The semester before this one. */
export function prevTerm(t: Term, ends?: Record<string, string>): Term {
  return t.odd ? term(t.year, false, ends) : term(t.year - 1, true, ends);
}

/** The semesters before `t` that this student has done, newest first, by their "Sem n" names. Empty when the year isn't known. */
export function termsBefore(t: Term, who: { year?: number; roll?: string }, today: string): { term: Term; label: string }[] {
  const n = Number(/^Sem (\d+)$/.exec(termName(t, who, today))?.[1] ?? 0);
  const out: { term: Term; label: string }[] = [];
  for (let k = n - 1, x = prevTerm(t); k >= 1; k--, x = prevTerm(x)) out.push({ term: x, label: `Sem ${k}` });
  return out;
}

export function nextTerm(t: Term, ends?: Record<string, string>): Term {
  return t.odd ? term(t.year + 1, false, ends) : term(t.year, true, ends);
}

/** College shut this many days in a row after teaching ended: what is posted next is a new semester. */
const PAUSE = 8;

/**
 * The day the college's own timetable starts again after `t` ended. Exams and
 * extra classes that run on right after the last teaching day, or are of a
 * subject taught before it, still belong to `t`.
 */
function startsAgain(periods: Pick<CamuPeriod, "date" | "subId">[], t: Term, next: Term): string | null {
  const taught = new Set(periods.filter((p) => p.date && p.date <= t.end && p.subId).map((p) => p.subId));
  const days = new Map<string, boolean>();
  for (const p of periods) if (p.date > t.end && p.date <= addDays(next.start, 45)) days.set(p.date, !!days.get(p.date) || taught.has(p.subId));
  let was = t.end;
  for (const [d, old] of [...days].sort(([a], [b]) => a.localeCompare(b))) {
    if (!old && d >= addDays(was, PAUSE)) return d;
    was = d;
  }
  return null;
}

/**
 * The semester today is in and the one after it. The calendar gives the usual
 * dates; the timetable MyCamu has posted wins over them, because a semester has
 * begun when its classes have, a few days early or late.
 */
export function termsNow(today: string, periods: Pick<CamuPeriod, "date" | "subId">[] | undefined, ends?: Record<string, string>): { now: Term; next: Term } {
  const list = periods ?? [];
  const from = (t: Term, start: string | null) => (start ? { ...t, start } : t);
  const at = termOf(today, ends);
  const after = nextTerm(at, ends);
  const next = from(after, startsAgain(list, at, after));
  if (next.start <= today) return { now: next, next: nextTerm(after, ends) };
  const began = startsAgain(list, prevTerm(at, ends), at);
  // Earlier than the calendar says, or not yet although the calendar says so.
  const moved = began && (began < at.start || (began > today && today <= addDays(at.start, 30)));
  // The timetable may run past the expected last day: the college knows better.
  const last = list.reduce((m, p) => (p.date > m && p.date < next.start ? p.date : m), "");
  const now = moved ? from(at, began) : at;
  return { now: last > now.end && last <= addDays(now.end, 45) ? { ...now, end: last } : now, next };
}

/**
 * "Sem 4", from the year of study — or the joining year in an enrolment number
 * ("S25CSEU…" joined in 2025). With neither, the months say it.
 */
export function termName(t: Term, who: { year?: number; roll?: string }, today: string): string {
  const now = termOf(today);
  const academicYear = (x: Term) => (x.odd ? x.year : x.year - 1);
  const joined = /^[A-Za-z](\d{2})/.exec(who.roll?.trim() ?? "");
  let study: number | null = null;
  if (joined) study = academicYear(t) - (2000 + Number(joined[1])) + 1;
  else if (who.year) study = who.year + academicYear(t) - academicYear(now);
  if (study && study >= 1 && study <= 5) return `Sem ${study * 2 - (t.odd ? 1 : 0)}`;
  return t.odd ? `Jul–Dec ${t.year}` : `Jan–May ${t.year}`;
}

export type Phase =
  /** Classes are on. */
  | "live"
  /** The semester has started and nothing has been marked yet: everything is zero. */
  | "fresh"
  /** Teaching is over; the figures are final. */
  | "over";

/**
 * Where things stand. `lastClass` is the last class the college has marked,
 * `now` the semester today is in (termsNow).
 */
export function phaseOf(
  today: string,
  lastClass: string | null,
  now: Term,
  ends?: Record<string, string>,
): { now: Term; data: Term; phase: Phase } {
  const data = !lastClass || lastClass >= now.start ? now : termOf(lastClass, ends);
  if (data.key !== now.key) return { now, data, phase: today > now.end ? "over" : "fresh" };
  if (today > now.end) return { now, data: now, phase: "over" };
  return { now, data: now, phase: lastClass ? "live" : "fresh" };
}

/**
 * How many classes are left, by subject id, from `from` to the last teaching
 * day: the published timetable where there is one, the usual week after that.
 * Null when this semester has no timetable yet, because a guess from last
 * semester's would be worse than saying nothing.
 */
export function classesLeft(args: {
  camu?: CamuState | null;
  /** Manual timetable: subject ids that meet on a date. */
  manual?: (date: string) => string[];
  subjectId: (p: { subId: string; code: string; name: string }) => string | null;
  closed: (date: string) => boolean;
  from: string;
  hm: string;
  term: Term;
}): { total: number; by: Map<string, number>; days: { date: string; ids: string[] }[] } | null {
  const { camu, manual, subjectId, closed, from, hm, term: t } = args;
  const days: { date: string; ids: string[] }[] = [];

  if (camu) {
    const byDate = new Map<string, Map<string, string>>();
    let last = "";
    for (const p of camu.periods ?? []) {
      if (!p.date || p.date < t.start) continue; // never last semester's week
      const id = subjectId(p);
      if (!id) continue;
      if (p.date > last) last = p.date;
      const day = byDate.get(p.date) ?? new Map<string, string>();
      day.set(p.from, id);
      byDate.set(p.date, day);
    }
    if (!last) return null;
    // The usual week: each weekday as it was the last time it was published.
    const usual = new Map<number, string>();
    for (const d of [...byDate.keys()].sort()) usual.set(weekdayOf(d), d);
    for (let d = from, i = 0; d <= t.end && i < 250; d = addDays(d, 1), i++) {
      if (closed(d)) continue;
      const src = d <= last ? byDate.get(d) : byDate.get(usual.get(weekdayOf(d)) ?? "");
      if (!src) continue;
      const ids = [...src].filter(([start]) => d > from || start > hm).map(([, id]) => id);
      if (ids.length) days.push({ date: d, ids });
    }
  } else {
    if (!manual) return null;
    for (let d = from, i = 0; d <= t.end && i < 250; d = addDays(d, 1), i++) {
      if (d === from || closed(d)) continue;
      const ids = manual(d);
      if (ids.length) days.push({ date: d, ids });
    }
  }

  const by = new Map<string, number>();
  let total = 0;
  for (const day of days)
    for (const id of day.ids) {
      by.set(id, (by.get(id) ?? 0) + 1);
      total++;
    }
  return { total, by, days };
}

export interface Outlook {
  pct: number | null;
  /** Classes that can still be missed by the end of the semester. Never more than are left. */
  skips: number;
  /** Classes that must be attended out of those left. */
  need: number;
  /** The best figure still possible, attending everything. */
  best: number;
  /** The target can still be met. */
  reachable: boolean;
  /** Below target now: this many in a row brings it back (null when it is not below, or not possible). */
  back: number | null;
  /** False when the classes left are unknown, and `skips` is only what can be missed right now. */
  bounded: boolean;
}

const EPS = 1e-9;

export function outlook(attended: number, held: number, left: number | null, targetPct: number): Outlook {
  const p = Math.min(Math.max(targetPct, 0), 100) / 100;
  const pct = held > 0 ? (attended / held) * 100 : null;
  const row = held > 0 && attended / held + EPS < p ? (p < 1 ? Math.ceil((p * held - attended) / (1 - p) - EPS) : Infinity) : 0;
  if (left === null) {
    const now = held > 0 && p > 0 && row === 0 ? Math.max(0, Math.floor(attended / p - held + EPS)) : 0;
    return { pct, skips: now, need: Number.isFinite(row) ? row : 0, best: 100, reachable: p < 1 || row === 0, back: row && Number.isFinite(row) ? row : null, bounded: false };
  }
  const all = held + left;
  const best = all > 0 ? ((attended + left) / all) * 100 : 100;
  const need = Math.min(left, Math.max(0, Math.ceil(p * all - attended - EPS)));
  const reachable = attended + left + EPS >= p * all;
  return {
    pct,
    skips: reachable ? Math.min(left, Math.max(0, Math.floor(attended + left - p * all + EPS))) : 0,
    need,
    best,
    reachable,
    back: row > 0 && row <= left ? row : null,
    bounded: true,
  };
}

/** One line for a subject, in plain words. */
export function outlookLine(o: Outlook, targetPct: number, phase: Phase = "live"): string {
  if (o.pct === null) return "No classes marked yet";
  if (phase === "over") return o.pct + EPS >= targetPct ? "Finished above target" : `Finished below ${targetPct}%`;
  if (!o.reachable) return `Even attending all, ${Math.floor(o.best + EPS)}% at most`;
  if (o.back) return `Attend the next ${o.back} to reach ${targetPct}%`;
  if (o.pct + EPS < targetPct) return `Attend ${o.need} of the classes left`;
  if (o.skips === 0) return "No skips left. Attend the next class";
  return o.bounded ? `${o.skips} ${o.skips === 1 ? "skip" : "skips"} left this sem` : `Can miss ${o.skips} right now`;
}

/** Where missing or attending the next `n` classes leaves you. */
export function after(attended: number, held: number, n: number, mode: "skip" | "attend"): number | null {
  if (held + n <= 0) return null;
  return ((attended + (mode === "attend" ? n : 0)) / (held + n)) * 100;
}

// ---------- finished semesters ----------

export interface PastSemester {
  key: string;
  label: string;
  present: number;
  total: number;
  /** The last class it holds. */
  last: string;
  subjects: { name: string; code: string; present: number; total: number; /** "2026-11-02 09:25 P", oldest first. */ marks?: string[] }[];
  /** Typed in by the student, for a semester from before DockIn. */
  typed?: boolean;
}

/** Adds (or refreshes) a finished semester. Returns the same list when nothing changed. */
export function keepSemester(list: PastSemester[] | undefined, s: PastSemester): PastSemester[] {
  const all = list ?? [];
  if (s.total <= 0) return all;
  const at = all.findIndex((x) => x.key === s.key);
  if (at >= 0) {
    const old = all[at];
    // A class list that came up short must not wipe the one already kept.
    s = { ...s, subjects: s.subjects.map((x) => {
      const had = old.subjects.find((o) => (o.code || o.name) === (x.code || x.name))?.marks;
      return had && had.length > (x.marks?.length ?? 0) ? { ...x, marks: had } : x;
    }) };
    // Never let a half-read copy replace a fuller one.
    if ((!old.typed && old.total > s.total) || JSON.stringify(old) === JSON.stringify(s)) return all;
    return all.map((x, i) => (i === at ? s : x));
  }
  return [...all, s].sort((a, b) => b.last.localeCompare(a.last)).slice(0, 10);
}

export interface Mark {
  date: string;
  from: string;
  present: boolean;
}
export const packMark = (m: Mark) => `${m.date} ${m.from || "--:--"} ${m.present ? "P" : "A"}`;
export function readMark(s: string): Mark {
  const [date, from, p] = s.split(" ");
  return { date, from: from === "--:--" ? "" : from, present: p === "P" };
}

// ---------- seats ----------

/** p = there, a = missed, u = still to come. */
export type Seat = "p" | "a" | "u";

/**
 * One seat per class, in the order they happened. The college's totals are the
 * truth; when its class list is shorter than they say, the classes it doesn't
 * list go first.
 */
export function seatsOf(marked: { date: string; start: string; status: string }[], present: number, total: number, left: number): Seat[] {
  const known = marked
    .filter((s) => s.status === "present" || s.status === "absent")
    .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start))
    .map((s): Seat => (s.status === "present" ? "p" : "a"));
  const kp = known.filter((s) => s === "p").length;
  const ka = known.length - kp;
  const missingP = present - kp;
  const missingA = total - present - ka;
  // More in the list than in the totals: the list is mid-update. Draw the totals.
  const seats: Seat[] =
    missingP < 0 || missingA < 0
      ? [...Array<Seat>(present).fill("p"), ...Array<Seat>(Math.max(0, total - present)).fill("a")]
      : [...Array<Seat>(missingP).fill("p"), ...Array<Seat>(missingA).fill("a"), ...known];
  return [...seats, ...Array<Seat>(Math.max(0, left)).fill("u")];
}
