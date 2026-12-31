"use client";

import { useEffect, useMemo, useState } from "react";
import { holidayOn, subjectIdOf, subjectOf, type AttendanceData } from "@/lib/college";
import { dayClosure } from "@/lib/calendar";
import { addDays, nowHM, toDateStr, weekdayOf } from "@/lib/dates";
import { appliesOn, saveProfile } from "@/lib/repo";
import { useEvents, useSlots } from "@/lib/hooks";
import { DockIn, isNativeApp, type CamuState, type CamuSubject } from "@/lib/native";
import type { Profile } from "@/lib/types";
import { classesLeft, keepSemester, nextTerm, packMark, phaseOf, prevTerm, termName, termsBefore, termsNow, type PastSemester, type Phase, type Term } from "@/lib/campus/semester";

export interface Sem {
  /** The semester today is in. */
  now: Term;
  phase: Phase;
  /** "Sem 4". */
  name: string;
  next: { name: string; start: string };
  /** The college is still showing an earlier semester's figures. */
  stale: boolean;
  /** What is on screen as "this semester" is really this finished one. */
  finished: PastSemester | null;
  /** Set while that new semester hasn't had its first day yet: when it starts. */
  soon: string | null;
  /** Classes still to come, by subject id. Null: this semester has no timetable yet. */
  left: ReturnType<typeof classesLeft>;
}

/** The break between two semesters, when today is near one. */
export function breakOf(sem: Sem | null, ends?: Record<string, string>): { name: string; next: string; from: string; back: string } | null {
  if (!sem) return null;
  // Before a new semester's first day the one on screen is already the next.
  if (sem.soon) {
    const was = prevTerm(sem.now, ends);
    return { name: was.key, next: sem.name, from: addDays(was.end, 1), back: sem.now.start };
  }
  return { name: sem.now.key, next: sem.next.name, from: addDays(sem.now.end, 1), back: sem.next.start };
}

/**
 * This semester, from what the phone already has. `on` false costs nothing:
 * the everyday look never needs it.
 */
export function useSem(on: boolean, profile: Profile | undefined, data: AttendanceData | undefined, camu: CamuState | null): Sem | null {
  const events = useEvents();
  const slots = useSlots();
  const today = toDateStr();
  // Which hour is enough: a class counts as gone once it has started.
  const hour = nowHM().slice(0, 2);
  return useMemo(() => {
    if (!on || !profile || !data) return null;
    const ends = profile.semEnds;
    const terms = termsNow(today, camu?.periods, ends);
    let last: string | null = null;
    if (camu) {
      for (const s of data.sessions) if ((s.status === "present" || s.status === "absent") && (!last || s.date > last)) last = s.date;
      // Totals but no class list yet: the timetable says roughly when.
      if (!last && data.overall.total > 0) {
        const counted = (camu.subjects ?? []).filter((s) => s.total > 0);
        const posted = (camu.periods ?? []).filter((p) => p.date >= terms.now.start && p.date <= today);
        const old = posted.length > 0 && !posted.some((p) => subjectOf(p, counted));
        // None of this semester's classes are in those totals: they are last semester's.
        last = old ? addDays(terms.now.start, -1) : today > terms.now.end ? terms.now.end : today;
      }
    } else last = today; // marked by hand: always the one being kept
    const at = phaseOf(today, last, terms.now, ends);
    const of = at.data;
    const who = { year: profile.year, roll: profile.roll };
    // Teaching is over: its figures, if there are any, are put away, and the next
    // semester is the one on screen, at zero.
    const rolled = !!camu && at.phase === "over";
    const now = rolled ? terms.next : at.now;
    const phase: Phase = rolled ? "fresh" : at.phase;
    const name = termName(now, who, today);
    const stale = !!last && of.key !== now.key;
    const nx = rolled ? nextTerm(now, ends) : terms.next;
    const finished: PastSemester | null =
      camu && last && data.overall.total > 0 && stale
        ? {
            key: of.key,
            label: termName(of, who, today),
            present: data.overall.attended,
            total: data.overall.total,
            last,
            subjects: data.stats.map((s) => {
              const marks = data.sessions
                .filter((x) => x.subjectId === s.subject.id && (x.status === "present" || x.status === "absent"))
                .map((x) => packMark({ date: x.date, from: x.start, present: x.status === "present" }))
                .sort();
              return { name: s.subject.name, code: s.subject.code, present: s.summary.attended, total: s.summary.total, ...(marks.length ? { marks } : {}) };
            }),
          }
        : null;
    const left =
      phase === "over"
        ? { total: 0, by: new Map<string, number>(), days: [] }
        : classesLeft({
            camu,
            manual: (slots ?? []).length ? (d) => (slots ?? []).filter((s) => s.weekday === weekdayOf(d) && appliesOn(s, d)).map((s) => s.subjectId) : undefined,
            subjectId: (p) => subjectIdOf(p, camu?.subjects ?? []),
            closed: (d) => !!dayClosure(events ?? [], d) || (!!camu && !!holidayOn(camu, d)),
            from: today,
            hm: `${hour}:00`,
            term: now,
          });
    return { now, phase, name, next: { name: termName(nx, who, today), start: nx.start }, stale, finished, soon: now.start > today ? now.start : null, left };
  }, [on, profile, data, camu, events, slots, today, hour]);
}

/** A finished semester is put away once, so it is still there when the college moves on. */
export function useKeepSemester(sem: Sem | null, profile: Profile | undefined): void {
  const done = sem?.finished ?? null;
  useEffect(() => {
    if (!done || !profile) return;
    const next = keepSemester(profile.semesters, done);
    if (next !== (profile.semesters ?? next)) void saveProfile({ semesters: next });
    else if (!profile.semesters && next.length) void saveProfile({ semesters: next });
  }, [done, profile]);
}

/** What the phone learned from MyCamu's own attendance page (CamuSems.java). */
interface LearnedSem {
  sem: string;
  name: string;
  /** 1–8; 0 when MyCamu's name for it didn't say. */
  n: number;
  present: number;
  total: number;
  subjects: CamuSubject[];
}

/** Those figures, as finished semesters. Anything that can't be placed is left out. */
export function placeSemesters(raw: string, before: { term: Term; label: string }[]): PastSemester[] {
  let items: LearnedSem[] = [];
  try {
    const v: unknown = JSON.parse(raw);
    if (Array.isArray(v)) items = v as LearnedSem[];
  } catch {
    return [];
  }
  return items.flatMap((x) => {
    const at = before.find((b) => b.label === `Sem ${x.n}`);
    if (!at || !(x.total > 0) || x.present > x.total) return [];
    return [
      {
        key: at.term.key,
        label: at.label,
        present: x.present,
        total: x.total,
        last: at.term.end,
        subjects: (x.subjects ?? []).filter((s) => s.total > 0).map((s) => ({ name: s.name, code: s.code, present: s.present, total: s.total })),
      },
    ];
  });
}

/** Puts semesters MyCamu told the phone about into the profile, now and whenever another arrives. */
export function useCamuSemesters(on: boolean, sem: Sem | null, profile: Profile | undefined): void {
  const today = toDateStr();
  const [raw, setRaw] = useState("");
  useEffect(() => {
    if (!on || !isNativeApp()) return;
    let gone = false;
    let off: (() => void) | undefined;
    const read = () =>
      void DockIn.camuSemesters()
        .then((r) => !gone && setRaw(r.items))
        .catch(() => {});
    read();
    void DockIn.addListener("semesters", read)
      .then((h) => (gone ? void h.remove() : (off = () => void h.remove())))
      .catch(() => {});
    return () => {
      gone = true;
      off?.();
    };
  }, [on]);
  const now = sem?.now;
  useEffect(() => {
    if (!raw || !now || !profile) return;
    let list = profile.semesters ?? [];
    const was = list;
    for (const s of placeSemesters(raw, termsBefore(now, { year: profile.year, roll: profile.roll }, today))) {
      // The one DockIn watched itself has every class behind it: keep that.
      const had = list.find((x) => x.key === s.key);
      if (had && !had.typed && had.total >= s.total) continue;
      list = keepSemester(list, s);
    }
    if (list !== was) void saveProfile({ semesters: list });
  }, [raw, now, profile, today]);
}
