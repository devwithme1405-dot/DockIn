import { classesOn, type DayClass } from "@/lib/college/classes";
import { camuSummary, cleanCode, cleanName, colorFor, subjectOf } from "@/lib/college/names";
import { addDays } from "@/lib/dates";
import type { CamuClass, CamuPeriod, CamuState, CamuSubject } from "@/lib/native";
import type { AttendanceSummary, Session, Subject } from "@/lib/types";

// ---------------------------------------------------------------------------
// Camu in the shape the attendance screens already draw

export interface ViewSession extends Session {
  room?: string;
  teacher?: string;
  /** From Camu: read-only, nothing to mark. */
  camu?: boolean;
  usual?: boolean;
}

export interface CamuView {
  subjects: Subject[];
  sessions: ViewSession[];
  stats: { subject: Subject; summary: AttendanceSummary; counts: { present: number; absent: number; cancelled: number }; camu: CamuSubject }[];
  overall: AttendanceSummary;
  overallCounts: { present: number; absent: number; cancelled: number };
}

const subjectId = (id: string) => `camu:${id}`;

function mins(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

/**
 * Which of a day's periods are labs, keyed by start time.
 *
 * Camu does not reliably say "practical", so we read it off the timetable the
 * way a student does: a lab is the double period. If one block already runs the
 * full two hours, or two periods of the same subject sit back to back, both are
 * the lab. Camu's own "prac"/"lab" tag still counts when it is there.
 */
export function labStarts(periods: DayClass[]): Set<string> {
  const labs = new Set<string>();
  const sorted = [...periods].sort((a, b) => a.from.localeCompare(b.from));
  for (let i = 0; i < sorted.length; i++) {
    const p = sorted[i];
    if (/prac|lab/i.test(p.kind)) labs.add(p.from);
    if (p.to && mins(p.to) - mins(p.from) >= 110) labs.add(p.from);
    const q = sorted[i + 1];
    if (q && q.subId === p.subId && p.to && p.to === q.from) {
      labs.add(p.from);
      labs.add(q.from);
    }
  }
  return labs;
}

/**
 * Subjects, every class Camu has recorded, and the timetable around today,
 * as one set of sessions. A class in the history is present or absent; one
 * on the timetable that Camu has not marked yet is "unmarked".
 *
 * No subjects is an answer too: between two semesters MyCamu has none. The student is
 * connected all the same, so this is an empty view; null is only "not connected".
 */
export function camuView(state: CamuState | undefined, target: number, today: string): CamuView | null {
  if (!state?.connected) return null;
  const theirs = state.subjects ?? [];
  const t0 = state.syncedAt ?? 0;
  const subjects: Subject[] = theirs.map((s) => ({
    id: subjectId(s.id),
    name: cleanName(s.name),
    code: cleanCode(s.code),
    color: colorFor(s.id),
    createdAt: t0,
    updatedAt: t0,
  }));

  const sessions: ViewSession[] = [];
  const have = new Set<string>();
  const history: Record<string, CamuClass[]> = state.history ?? {};
  for (const s of theirs) {
    for (const c of history[s.id] ?? []) {
      const id = `camu:${s.id}:${c.date}:${c.from}`;
      if (have.has(id)) continue;
      have.add(id);
      sessions.push(session(id, subjectId(s.id), c.date, c.from, c.to, c.present ? "present" : "absent"));
    }
  }
  // Every timetable day Camu has shown (kept across syncs), and a week ahead.
  const byId = new Map(sessions.map((x) => [x.id, x]));
  const earliest = (state.periods ?? []).reduce((m, p) => (p.date && p.date < m ? p.date : m), addDays(today, -7));
  const from = earliest < addDays(today, -200) ? addDays(today, -200) : earliest;
  for (let date = from; date <= addDays(today, 7); date = addDays(date, 1)) {
    const dayPeriods = classesOn(state, date);
    const labs = labStarts(dayPeriods);
    for (const p of dayPeriods) {
      const sub = subjectOf(p, theirs);
      if (!sub) continue;
      const id = `camu:${sub.id}:${date}:${p.from}`;
      const kind = labs.has(p.from) ? "practical" : "lecture";
      const known = byId.get(id);
      if (known) {
        known.room = p.room;
        known.teacher = p.teacher;
        if (p.to) known.end = p.to;
        known.kind = kind;
        continue;
      }
      have.add(id);
      const s = session(id, subjectId(sub.id), date, p.from, p.to || p.from, "unmarked");
      s.room = p.room;
      s.teacher = p.teacher;
      s.kind = kind;
      s.usual = p.usual;
      sessions.push(s);
      byId.set(id, s);
    }
  }
  sessions.sort((a, b) => (a.date === b.date ? a.start.localeCompare(b.start) : a.date.localeCompare(b.date)));

  const stats = theirs.map((c, i) => {
    const summary = camuSummary(c.present, c.total, target);
    return {
      subject: subjects[i],
      summary,
      counts: { present: c.present, absent: Math.max(0, c.total - c.present), cancelled: 0 },
      camu: c,
    };
  });
  const o = state.overall ?? {
    present: theirs.reduce((n, s) => n + s.present, 0),
    total: theirs.reduce((n, s) => n + s.total, 0),
    pct: 0,
  };
  const overall = camuSummary(o.present, o.total, target);
  return {
    subjects,
    sessions,
    stats,
    overall,
    overallCounts: { present: o.present, absent: Math.max(0, o.total - o.present), cancelled: 0 },
  };

  function session(id: string, subject: string, date: string, start: string, end: string, status: Session["status"]): ViewSession {
    return {
      id,
      slotId: "camu",
      subjectId: subject,
      date,
      start,
      end,
      kind: "lecture",
      weight: 1,
      status,
      createdAt: t0,
      updatedAt: t0,
      camu: true,
    };
  }
}

/**
 * Every day of timetable Camu has ever shown this phone, kept for the whole
 * semester. Camu only answers a window around today (and often nothing for
 * days already past), and each sync used to replace the stored copy — so
 * yesterday's classes vanished from the timetable. Now each sync's days
 * replace only those same days; every other day stays as Camu last showed it.
 */
export function mergePeriods(archive: Record<string, CamuPeriod[]>, fresh: CamuPeriod[], today: string): Record<string, CamuPeriod[]> {
  const out: Record<string, CamuPeriod[]> = { ...archive };
  const byDay = new Map<string, CamuPeriod[]>();
  for (const p of fresh) {
    if (!p?.date) continue;
    const list = byDay.get(p.date) ?? [];
    list.push(p);
    byDay.set(p.date, list);
  }
  for (const [day, list] of byDay) out[day] = list;
  // A semester and a bit is plenty; older days are dropped.
  const floor = addDays(today, -200);
  for (const day of Object.keys(out)) if (day < floor) delete out[day];
  return out;
}
