"use client";

/**
 * The web / iPhone twin of Android's College.java + Camu.java mapping.
 *
 * On the phone, the native plugin reads MyCamu and maps its raw JSON into the
 * `CamuState` shape every screen already draws. iPhone and the browser have no
 * plugin, so the same calls go through DockIn's server (/api/camu/*, via
 * `camuWeb`) and this file does the identical mapping in TypeScript — field for
 * field with the Java — so Today, Attendance, Timetable and Cafeteria fill from
 * MyCamu on the web exactly as they do in the app.
 *
 * Attendance is the backbone: if it fails the sync fails. Timetable, the mess
 * menu and the per-class history are extras — a bad moment for any of them keeps
 * the last copy and never fails the whole sync, matching College.java.
 */

import { addDays, toDateStr } from "../dates";
import type { CamuCafeteria, CamuClass, CamuHoliday, CamuMeal, CamuPeriod, CamuState, CamuSubject } from "../native";
import { camuWeb, CamuWebError } from "./web";

type Dict = Record<string, unknown>;

/** A list's entries that are something: MyCamu has holes in its lists. */
const asArr = (v: unknown): Dict[] => (Array.isArray(v) ? v.filter((x): x is Dict => !!x && typeof x === "object") : []);
const num = (v: unknown, d = 0): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
};
const str = (v: unknown, d = ""): string => (v == null ? d : String(v));

// --------------------------------------------------------------- attendance

/** Overall attendance (College.java syncCamu). */
export function mapOverall(att: Dict): { pct: number; present: number; total: number } {
  return { pct: num(att.OvrAllPrcntg), present: num(att.OvrAllPCnt), total: num(att.OvrAllCnt) };
}

/** Per-subject counts (College.java subjects()). */
export function mapSubjects(att: Dict): CamuSubject[] {
  const list = Array.isArray(att.aSubjectList) ? att.aSubjectList : att.subjectList;
  return asArr(list).map((s) => ({
    id: str(s.SubjId),
    code: str(s.SubjCd),
    name: str(s.SubjNm),
    present: num(s.pnt, num(s.prsentCnt)),
    total: num(s.all),
    absent: num(s.absentCnt),
    leave: num(s.leaveCnt) + num(s.medLeaveCnt),
    duty: num(s.onDutyCnt),
    pct: num(s.p, num(s.prsPercnt)),
  }));
}

// ---------------------------------------------------------------- timetable

/**
 * MyCamu answers the timetable as [periods, ?, holidays, semester]; only the
 * first and third matter, and the first is sometimes an object with Periods /
 * Holiday instead of a bare array (Camu.java timetable()).
 */
export function extractTimetable(raw: unknown): { periods: Dict[]; holidays: Dict[] } {
  let periods: Dict[] = [];
  let holidays: Dict[] = [];
  if (Array.isArray(raw)) {
    const first = raw[0];
    if (Array.isArray(first)) periods = first as Dict[];
    else if (first && typeof first === "object") {
      const p = (first as Dict).Periods;
      if (Array.isArray(p)) periods = p as Dict[];
      const h = (first as Dict).Holiday;
      if (Array.isArray(h)) holidays = h as Dict[];
    }
    const third = raw[2];
    if (Array.isArray(third)) holidays = third as Dict[];
  }
  return { periods, holidays };
}

/** One scheduled class (College.java periods()). */
export function mapPeriods(raw: Dict[]): CamuPeriod[] {
  const out: CamuPeriod[] = [];
  for (const p of asArr(raw)) {
    const start = str(p.start);
    const end = str(p.end);
    if (start.length < 16) continue;
    out.push({
      date: start.slice(0, 10),
      from: str(p.FrTime) || start.slice(11, 16),
      to: str(p.ToTime) || (end.length >= 16 ? end.slice(11, 16) : ""),
      name: str(p.SubNa) || str(p.title),
      code: str(p.SubCd),
      subId: str(p.SubID),
      room: str(p.Location) || str(p.LocNm),
      teacher: str(p.StaffNm),
      kind: str(p.subTyp),
      status: str(p.StF1),
    });
  }
  return out;
}

/** Holidays (College.java holidays()); Camu's `end` is the day after the last. */
export function mapHolidays(raw: Dict[]): CamuHoliday[] {
  const out: CamuHoliday[] = [];
  for (const h of asArr(raw)) {
    const start = str(h.start);
    const end = str(h.end) || start;
    if (start.length < 10) continue;
    out.push({
      title: str(h.title) || "Holiday",
      start: start.slice(0, 10),
      end: end.length >= 10 ? end.slice(0, 10) : start.slice(0, 10),
    });
  }
  return out;
}

// ----------------------------------------------------------------- cafeteria

/** Today's mess menu + the reusable QR (Camu.java cafeteria()). */
export function mapCafeteria(menu: Dict | null, qr: Dict | null): CamuCafeteria {
  const out: CamuCafeteria = {};
  if (menu) {
    out.facility = str(menu.facNme);
    out.date = str(menu.curntDte);
    const meals: CamuMeal[] = [];
    for (const m of asArr(menu.oMealList)) {
      const code = str(m.msCde);
      const paren = code.indexOf("(");
      const meal = paren > 0 ? code.slice(0, paren).trim() : code;
      meals.push({ meal, label: str(m.mealTm) || meal, items: str(m.msNme), color: str(m.mealClr) });
    }
    out.meals = meals;
  }
  if (qr) out.qr = str(qr.prQrCd);
  return out;
}

// ------------------------------------------------------------------ history

/** One subject's class-by-class record (College.java classes()). */
export function mapClasses(raw: unknown): CamuClass[] {
  const out: CamuClass[] = [];
  for (const a of asArr(raw)) {
    const date = str(a.ForDate);
    if (date.length < 10) continue;
    out.push({
      date: date.slice(0, 10),
      from: str(a.FrTime),
      to: str(a.ToTime),
      present: !!a.present,
      leave: str(a.LvTy) || str(a.LeaveSt),
    });
  }
  return out;
}

// ------------------------------------------------------------------- orchestrate

const day = (offset: number): string => addDays(toDateStr(), offset);

/** Classes read this long ago are read again even if no total has moved (a teacher can correct one). */
const HISTORY_MS = 24 * 3600_000;

/**
 * One web sync of everything-college, mapped into `CamuState`, on top of what is
 * already here (`was`): a part that could not be read now stays as it was. The
 * class-by-class record is a request per subject, so only the subjects whose
 * totals moved are asked for; `full` asks for all.
 *
 * Attendance, timetable and mess stand alone: one that fails keeps its last copy and
 * holds nothing back. Throws only when none of them came (network);
 * an expired session comes back as a normal state with `expired: true`, and a
 * missing link as `connected: false`, so the caller can show the right screen.
 */
export async function fetchWebCamu(was: CamuState | undefined, full: boolean): Promise<CamuState> {
  const now = Date.now();
  // Timetable and mess are extras: neither waits for the other, nor fails the sync.
  const extras = Promise.allSettled([camuWeb.timetable(day(-7), day(14)), camuWeb.mess()]);

  const before = was?.connected ? was : undefined;
  let att: Dict | null = null;
  let trouble: unknown = null;
  try {
    att = (await camuWeb.attendance()) as Dict;
  } catch (e) {
    if (e instanceof CamuWebError) {
      if (e.kind === "expired") return { ...was, connected: true, expired: true, error: "MyCamu signed you out. Reconnect to keep attendance updating." };
      // The password was changed in MyCamu, or it was disconnected on another phone. What is here can still be read.
      if (e.needsLink) return was?.connected ? { ...was, expired: true, error: e.message } : { connected: false };
    }
    trouble = e;
  }

  const [table, mess] = await extras;
  if (trouble && table.status === "rejected" && mess.status === "rejected") throw trouble;

  // No subjects between two semesters: what was here stays until the new ones come.
  const theirs = mapSubjects(att ?? {});
  const got = theirs.length > 0;
  const subjects = got || !before?.subjects ? theirs : before.subjects;
  const camu: CamuState = {
    ...before,
    connected: true,
    expired: false,
    error: trouble ? `MyCamu isn't giving attendance right now. ${before?.subjects?.length ? "These are your last figures." : "DockIn keeps asking."}` : undefined,
    syncedAt: now,
    overall: got || !before?.overall ? mapOverall(att ?? {}) : before.overall,
    subjects,
  };
  if (table.status === "fulfilled") {
    const { periods, holidays } = extractTimetable(table.value);
    camu.periods = mapPeriods(periods);
    camu.holidays = mapHolidays(holidays);
  }
  if (mess.status === "fulfilled") {
    const { menu, qr } = mess.value ?? { menu: null, qr: null };
    const fresh = mapCafeteria((menu ?? null) as Dict | null, (qr ?? null) as Dict | null);
    // The pass does not change: one bad moment must not take it off the phone at the counter.
    camu.cafeteria = { ...before?.cafeteria, ...fresh, ...(fresh.meals ? { day: toDateStr(new Date(now)) } : {}), qr: fresh.qr || before?.cafeteria?.qr };
  }

  const old = new Map((before?.subjects ?? []).map((s) => [s.id, s]));
  const all = full || !before?.history || now - (before.historyAt ?? 0) > HISTORY_MS;
  const moved = !got ? [] : subjects.filter((s) => s.id && (all || !before?.history?.[s.id] || old.get(s.id)?.present !== s.present || old.get(s.id)?.total !== s.total));
  if (moved.length) {
    const history: Record<string, CamuClass[]> = { ...before?.history };
    const read = await Promise.allSettled(moved.map(async (s) => void (history[s.id] = mapClasses(await camuWeb.history(s.id)))));
    camu.history = history;
    if (all && read.every((r) => r.status === "fulfilled")) camu.historyAt = now;
  }
  return camu;
}
