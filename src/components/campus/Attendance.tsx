"use client";

import { memo, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { CalendarDays, ChevronRight, Download, Minus, Plus, RefreshCw, RotateCcw, Search, Target } from "lucide-react";
import { AttendanceLog } from "@/components/AttendanceViews";
import { BunkCalculator } from "@/components/Calendar";
import { CamuStatus, ConnectCamu } from "@/components/College";
import { Chip, Sheet, cx, useToast } from "@/components/ui";
import { refreshSemester, type AttendanceData, type ViewSession } from "@/lib/college";
import { dayClosure } from "@/lib/calendar";
import { addDays, fmtDay } from "@/lib/dates";
import { useEvents } from "@/lib/hooks";
import { DockIn, type CamuState } from "@/lib/native";
import { saveProfile } from "@/lib/repo";
import type { AttendanceState, Profile } from "@/lib/types";
import { after, outlook, outlookLine, seatsOf, termsBefore, type PastSemester, type Seat, type Term } from "@/lib/campus/semester";
import { H2, Seg, pctFine, pctText } from "./bits";
import { Ring } from "./Ring";
import { SceneBar } from "./Scene";
import type { Sem } from "./useSem";
import { Pic3D } from "./View";
import { holidayPic } from "@/lib/campus/dayoff";

type View = "overview" | "planner" | "subjects" | "history";
const VIEWS = [
  ["overview", "Overview"],
  ["planner", "Planner"],
  ["subjects", "Subjects"],
  ["history", "History"],
] as const;

interface Row {
  id: string;
  name: string;
  code: string;
  present: number;
  total: number;
  cancelled: number;
  left: number | null;
  state: AttendanceState;
  line: string;
  color: string;
}

const TEXT: Record<AttendanceState, string> = { none: "text-muted", safe: "text-safe", warn: "text-warn", danger: "text-danger" };

function stateOf(present: number, total: number, target: number, skips: number, over: boolean): AttendanceState {
  if (!total) return "none";
  if ((present / total) * 100 + 1e-9 < target) return "danger";
  return !over && skips === 0 ? "warn" : "safe";
}

// ---------- the hall ----------

const seatPath = (list: number[], cols: number, w: number, h: number) => {
  let d = "";
  const sw = w * 0.76;
  const sh = h * 0.7;
  const r = Math.min(sw, sh) * 0.3;
  for (const i of list) {
    const x = ((i % cols) * w + w * 0.12).toFixed(1);
    const y = (Math.floor(i / cols) * h + h * 0.15).toFixed(1);
    d += `M${x} ${y}h${(sw - r).toFixed(1)}q${r.toFixed(1)} 0 ${r.toFixed(1)} ${r.toFixed(1)}v${(sh - r).toFixed(1)}h-${sw.toFixed(1)}z`;
  }
  return d;
};

/** The seats that never move while the slider does. */
const Sat = memo(function Sat({ p, a }: { p: string; a: string }) {
  return (
    <>
      <path className="cp-seat-p" d={p} />
      <path className="cp-seat-a" d={a} />
    </>
  );
});

/**
 * Every class of the semester as a seat: filled where you were there, hollow
 * where you were not, pale where it is still to come. Three or four paths, not
 * three hundred shapes, so dragging the slider stays smooth on any phone.
 */
function Hall({ marked, present, total, left, target, over }: { marked: ViewSession[]; present: number; total: number; left: number | null; target: number; over: boolean }) {
  const [n, setN] = useState(0);
  const [mode, setMode] = useState<"skip" | "attend">("skip");
  const known = left !== null;
  const max = over ? 0 : Math.min(known ? left : 30, 60);
  const at = Math.min(n, max);
  const shown = known ? left : 30;
  const seats = useMemo(() => seatsOf(marked, present, total, 0), [marked, present, total]);
  const all = seats.length + (over ? 0 : shown);
  const cols = all > 240 ? 26 : all > 120 ? 20 : 15;
  const w = 350 / cols;
  const h = Math.min(w, 17);
  const fixed = useMemo(() => {
    const pick = (k: Seat) => seats.flatMap((s, i) => (s === k ? [i] : []));
    return { p: seatPath(pick("p"), cols, w, h), a: seatPath(pick("a"), cols, w, h) };
  }, [seats, cols, w, h]);
  const range = (from: number, len: number) => Array.from({ length: Math.max(0, len) }, (_, i) => from + i);
  const height = Math.max(1, Math.ceil(all / cols)) * h;
  const then = at ? after(present, total, at, mode) : null;
  const good = then !== null && then + 1e-9 >= target;

  return (
    <>
      <svg viewBox={`0 0 350 ${height.toFixed(1)}`} className="mt-5 block w-full" role="img" aria-label={`${present} classes attended, ${total - present} missed${known && !over ? `, ${left} to come` : ""}`}>
        <Sat p={fixed.p} a={fixed.a} />
        {!over && (
          <>
            <path className="cp-seat-s" d={seatPath(range(seats.length, at), cols, w, h)} />
            <path className="cp-seat-u" d={seatPath(range(seats.length + at, shown - at), cols, w, h)} />
          </>
        )}
      </svg>
      <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[13.5px] font-semibold">
        <Key c="var(--seat-p)">{present} there</Key>
        <Key c="var(--seat-a)" hollow>{total - present} missed</Key>
        {!over && known && <Key c="var(--seat-u)">{left} to come</Key>}
      </ul>
      {max > 0 && total > 0 && (
        <div className="mt-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMode((m) => (m === "skip" ? "attend" : "skip"))}
              className="rounded-full bg-ink px-3.5 py-2 text-[14.5px] font-bold text-on-ink"
              aria-label={`${mode === "skip" ? "Skip" : "Attend"}. Tap to switch`}
            >
              {mode === "skip" ? "Skip" : "Attend"}
            </button>
            <p className="min-w-0 flex-1 text-[15px] font-semibold" aria-live="polite">
              {at ? (
                <>
                  next {at}, land at <b className={cx("text-[19px] tnum", good ? "text-safe" : "text-danger")}>{pctFine(then!)}</b>
                </>
              ) : (
                "slide to see what happens"
              )}
            </p>
          </div>
          <input type="range" className="cp-range" min={0} max={max} value={at} onChange={(e) => setN(Number(e.target.value))} aria-label={`Classes to ${mode}`} />
        </div>
      )}
    </>
  );
}

function Key({ c, hollow, children }: { c: string; hollow?: boolean; children: ReactNode }) {
  return (
    <li className="inline-flex items-center gap-1.5">
      <span className="size-3 rounded-[4px]" style={hollow ? { boxShadow: `inset 0 0 0 2px ${c}` } : { background: c }} aria-hidden />
      {children}
    </li>
  );
}

// ---------- the planner ----------

/** Subject by subject: miss (or attend) this many, and see where each one lands. */
function Planner({ rows, target, tomorrow, over, name }: { rows: Row[]; target: number; tomorrow: Map<string, number>; over: boolean; name: string }) {
  const [mode, setMode] = useState<"skip" | "attend">("skip");
  const [plan, setPlan] = useState<Record<string, number>>({});
  const with_ = rows.filter((r) => r.total > 0);
  if (!with_.length) return <p className="mx-5 rounded-3xl bg-card px-5 py-6 text-[15px] text-muted">The planner starts working once your first classes are marked.</p>;
  const cap = (r: Row) => (r.left === null || over ? 60 : r.left);
  const of = (r: Row) => Math.min(plan[r.id] ?? 0, cap(r));
  const n = with_.reduce((s, r) => s + of(r), 0);
  const present = with_.reduce((s, r) => s + r.present, 0);
  const total = with_.reduce((s, r) => s + r.total, 0);
  const now = (present / total) * 100;
  const then = after(present, total, n, mode)!;
  const set = (r: Row, v: number) => setPlan((p) => ({ ...p, [r.id]: Math.max(0, Math.min(cap(r), v)) }));
  return (
    <section aria-label="Subject planner">
      <H2>What if I {mode === "skip" ? "miss" : "attend"}...</H2>
      {over && <p className="mt-1 px-5 text-[14px] text-muted">{name} is over. These are its final numbers, so this is only for trying out.</p>}
      <div className="mt-3 flex flex-wrap items-center gap-2 px-5">
        <Seg label="Plan" value={mode} onChange={setMode} options={[["skip", "Miss"], ["attend", "Attend"]] as const} className="w-[180px]" />
        {tomorrow.size > 0 && !over && (
          <button type="button" className="h-11 rounded-full bg-surface-2 px-4 text-[14px] font-bold" onClick={() => setPlan(Object.fromEntries(tomorrow))}>
            Tomorrow
          </button>
        )}
        {n > 0 && (
          <button type="button" className="inline-flex h-11 items-center gap-1.5 rounded-full px-3 text-[14px] font-bold text-muted" onClick={() => setPlan({})}>
            <RotateCcw size={15} /> Clear
          </button>
        )}
      </div>
      <div className="mx-5 mt-3 flex items-center justify-between gap-3 rounded-3xl bg-ink px-5 py-3.5 text-on-ink" aria-live="polite">
        <span className="text-[15px] font-semibold">
          Overall
          <span className="block text-[13.5px] font-medium opacity-80">{n ? `${n} ${n === 1 ? "class" : "classes"} ${mode === "skip" ? "missed" : "attended"}` : "Pick classes below"}</span>
        </span>
        <span className="cp-num text-[26px] whitespace-nowrap">
          {n > 0 && <span className="text-[18px] opacity-70">{pctFine(now)} → </span>}
          {n ? pctFine(then) : pctText(now, target)}
        </span>
      </div>
      <ul className="mt-2 px-5">
        {with_.map((r) => {
          const k = of(r);
          const a = after(r.present, r.total, k, mode)!;
          const ok = a + 1e-9 >= target;
          return (
            <li key={r.id} className="ruled-row flex items-center gap-3 py-3">
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-[15.5px] leading-tight font-bold [overflow-wrap:anywhere]">{r.name}</span>
                <span className="mt-1 block text-[14px] tnum">
                  <span className="text-muted">
                    {r.present}/{r.total}, {k > 0 ? pctFine((r.present / r.total) * 100) : pctText((r.present / r.total) * 100, target)}
                  </span>
                  {k > 0 && (
                    <b className={ok ? "text-safe" : "text-danger"}>
                      {" → "}
                      {pctFine(a)}
                    </b>
                  )}
                </span>
              </span>
              <span className="flex shrink-0 items-center">
                <button type="button" className="cp-step" disabled={k === 0} onClick={() => set(r, k - 1)} aria-label={`One fewer ${r.name}`}>
                  <Minus size={17} strokeWidth={2.6} />
                </button>
                <span className="w-8 text-center text-[17px] font-bold tnum">{k}</span>
                <button type="button" className="cp-step" disabled={k >= cap(r)} onClick={() => set(r, k + 1)} aria-label={`One more ${r.name}`}>
                  <Plus size={17} strokeWidth={2.6} />
                </button>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ---------- one subject ----------

const SubjectRow = memo(function SubjectRow({ r, target, open, camu, detail }: { r: Row; target: number; open?: (id: string) => void; camu: boolean; detail?: boolean }) {
  const pct = r.total ? (r.present / r.total) * 100 : null;
  const body = (
    <>
      <span className="flex items-center gap-4">
        <Ring pct={pct} target={target} tone={r.state} size={62} width={7}>
          <span className={cx("cp-num text-[15.5px]", TEXT[r.state])}>{pctText(pct, target)}</span>
        </Ring>
        <span className="min-w-0 flex-1">
          {detail && r.code && <span className="block text-[13px] font-semibold text-muted">{r.code}</span>}
          <span className="line-clamp-2 text-[16.5px] leading-tight font-bold [overflow-wrap:anywhere]">{r.name}</span>
          <span className={cx("mt-1 block text-[14.5px] leading-snug font-semibold", TEXT[r.state])}>{r.line}</span>
          <span className="block text-[14px] text-muted tnum">{detail ? `${r.present} present, ${r.total - r.present} absent${!camu && r.cancelled ? `, ${r.cancelled} cancelled` : ""}` : `${r.present} of ${r.total}, missed ${r.total - r.present}`}</span>
        </span>
        {open && <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden />}
      </span>
    </>
  );
  const cls = "ruled-row block w-full py-3.5 text-left [content-visibility:auto] [contain-intrinsic-size:auto_96px]";
  if (!open) return <li className={cls}>{body}</li>;
  return (
    <li className="ruled-row">
      {camu ? (
        <button type="button" onClick={() => open(r.id)} className={cls}>
          {body}
        </button>
      ) : (
        <Link href={`/attendance/${r.id}`} className={cls}>
          {body}
        </Link>
      )}
    </li>
  );
});

// ---------- the page ----------

type Filter = "all" | "danger" | "warn" | "safe";

export function CampusAttendance({
  profile,
  data,
  camu,
  native,
  today,
  sem,
  monthly,
  trend,
  tomorrow,
  holiday,
  onTarget,
  onOpen,
}: {
  profile: Profile;
  data: AttendanceData;
  camu: CamuState | null;
  native: boolean;
  today: string;
  sem: Sem;
  monthly: { pct: number; present: number; total: number } | null;
  trend: number | null;
  /** Subject ids meeting tomorrow, with how many times. */
  tomorrow: Map<string, number>;
  holiday: { title: string; line: string } | null;
  onTarget: () => void;
  onOpen: (id: string) => void;
}) {
  const target = profile.target ?? 75;
  const toast = useToast();
  const [view, setView] = useState<View>("overview");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [ends, setEnds] = useState(false);
  const [busy, setBusy] = useState(false);
  const events = useEvents();

  // Finished ones, without the semester that is on screen as the current one.
  const past = useMemo(() => {
    const list = [...(profile.semesters ?? [])];
    if (sem.finished && !list.some((s) => s.key === sem.finished!.key)) list.unshift(sem.finished);
    return list.filter((s) => s.key !== sem.now.key);
  }, [profile.semesters, sem]);
  // Every semester so far has a tab, also those from before DockIn, which it has no record of.
  const tabs = useMemo(() => {
    const before = termsBefore(sem.now, { year: profile.year, roll: profile.roll }, today);
    const known = new Set(before.map((b) => b.term.key));
    return [...before.map((b) => [b.term.key, b.label] as [string, string]), ...past.filter((s) => !known.has(s.key)).map((s) => [s.key, s.label] as [string, string])].slice(0, 7);
  }, [past, sem.now, profile.year, profile.roll, today]);
  const [picked, setPicked] = useState<string>("now");
  const old = past.find((s) => s.key === picked) ?? null;
  const missing = !old && picked !== "now" ? (termsBefore(sem.now, { year: profile.year, roll: profile.roll }, today).find((b) => b.term.key === picked) ?? null) : null;
  const [typing, setTyping] = useState(false);
  const fromCamu = native && !!camu;

  const over = sem.phase === "over";
  // The college is still showing last semester: this one is at zero.
  const rows = useMemo<Row[]>(() => {
    if (sem.stale) return [];
    return data.stats.map(({ subject, summary, counts }) => {
      const left = sem.left ? (sem.left.by.get(subject.id) ?? 0) : null;
      const o = outlook(summary.attended, summary.total, left, target);
      return {
        id: subject.id,
        name: subject.name,
        code: subject.code,
        color: subject.color,
        present: summary.attended,
        total: summary.total,
        cancelled: counts.cancelled,
        left,
        state: stateOf(summary.attended, summary.total, target, o.skips, over),
        line: outlookLine(o, target, sem.phase),
      };
    });
  }, [data.stats, sem, target, over]);

  const totals = sem.stale ? { present: 0, total: 0 } : { present: data.overall.attended, total: data.overall.total };
  const left = sem.left ? sem.left.total : null;
  const o = outlook(totals.present, totals.total, left, target);
  const marked = useMemo(() => (sem.stale ? [] : data.sessions), [sem.stale, data.sessions]);
  const counts = useMemo(() => {
    const c = { all: rows.length, danger: 0, warn: 0, safe: 0 };
    for (const r of rows) if (r.state !== "none") c[r.state]++;
    return c;
  }, [rows]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => (filter === "all" || r.state === filter) && (!q || r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q)));
  }, [rows, query, filter]);

  const check = useCallback(
    async (quiet: boolean) => {
      setBusy(true);
      try {
        await refreshSemester();
        if (!quiet) toast.show("Checked MyCamu");
      } catch {
        if (!quiet) toast.show("Could not reach MyCamu. Try again in a bit");
      } finally {
        setBusy(false);
      }
    },
    [toast],
  );
  // Once a day while the college is still on the old semester, look by itself.
  useEffect(() => {
    if (!sem.stale || !camu) return;
    try {
      if (localStorage.getItem("dockin-sem-check") === today) return;
      localStorage.setItem("dockin-sem-check", today);
    } catch {
      return;
    }
    const id = window.setTimeout(() => void check(true), 1500);
    return () => window.clearTimeout(id);
  }, [sem.stale, camu, today, check]);

  const classesByDate = useMemo(() => {
    const m = new Map((sem.left?.days ?? []).map((d) => [d.date, d.ids]));
    return (d: string) => m.get(d) ?? [];
  }, [sem.left]);
  const closedOn = useCallback((d: string) => dayClosure(events ?? [], d), [events]);
  const standings = useMemo(() => rows.map((r) => ({ id: r.id, name: r.name, color: r.color, present: r.present, total: r.total })), [rows]);
  const tomorrowN = [...tomorrow.values()].reduce((a, b) => a + b, 0);
  const skipTomorrow = tomorrowN && totals.total && !sem.stale && !over ? after(totals.present, totals.total, tomorrowN, "skip") : null;

  const headline = missing
    ? { pct: null, line: `${missing.label} was before DockIn` }
    : old
    ? { pct: old.total ? (old.present / old.total) * 100 : null, line: `${old.label} is finished` }
    : totals.total === 0
      ? { pct: null, line: sem.soon ? `${sem.name} starts ${fmtDay(sem.soon)}` : sem.stale || sem.phase === "fresh" ? `${sem.name} has begun, nothing marked yet` : "No classes marked yet" }
      : { pct: o.pct, line: over ? `Final for ${sem.name}` : outlookLine(o, target, sem.phase) };

  const shownN = old ?? totals;
  const tone: AttendanceState = headline.pct === null ? "none" : old ? stateOf(old.present, old.total, target, 1, true) : stateOf(totals.present, totals.total, target, o.skips, over);

  return (
    <div>
      <SceneBar path="/attendance" title={<>Attendance {headline.pct !== null && <span className="text-muted">{pctText(headline.pct, target)}</span>}</>} />
      <header className="px-5 pt-[calc(var(--sat)+0.7rem)] pb-12" style={{ background: tone === "danger" ? "var(--hall-low)" : tone === "warn" ? "var(--hall-line)" : "var(--hallbg)" }}>
        <div className="flex min-h-11 items-center gap-3">
          <h1 className="cp-say min-w-0 flex-1">Attendance</h1>
          <button type="button" onClick={onTarget} className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-bg px-4 text-[14.5px] font-bold" aria-label={`Target ${target}%. Change`}>
            <Target size={17} /> {target}%
          </button>
        </div>
        {tabs.length > 0 && (
          <Seg label="Semester" value={old || missing ? picked : "now"} onChange={setPicked} options={[["now", sem.name] as [string, string], ...tabs]} className="cp-seg-on mt-3" />
        )}
        {!missing && (
          <div className="mt-5">
            <div className="flex items-center gap-5">
              <Ring pct={headline.pct} target={target} tone={tone} size={148} width={16} label={headline.pct === null ? "Nothing marked yet" : `${pctText(headline.pct, target)}, target ${target}%`}>
                <span className={cx("cp-num text-[40px]", TEXT[tone] === "text-muted" ? "" : TEXT[tone])}>{headline.pct === null ? "0%" : pctText(headline.pct, target)}</span>
              </Ring>
              <div className="min-w-0 flex-1">
                <p className="text-[21px] leading-[1.15] font-bold tracking-[-0.02em]">{headline.line}</p>
                <p className="mt-1.5 text-[15.5px] text-muted">
                  {shownN.total ? (
                    <>
                      <b className="text-text tnum">{shownN.present}</b> of <b className="text-text tnum">{shownN.total}</b> classes attended
                    </>
                  ) : (
                    `Target ${target}%`
                  )}
                </p>
              </div>
            </div>
          </div>
        )}
        {missing && (
          <div className="mt-5">
            <p className="text-[19px] font-bold">{headline.line}</p>
            <p className="mt-1 text-[15px] leading-snug text-muted">
              {fromCamu ? `MyCamu still has it. Open its attendance page here, choose ${missing.label}, and DockIn saves what it shows.` : "Type the final numbers once and they stay here."}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {fromCamu && (
                <button
                  type="button"
                  onClick={() => {
                    const n = Number(missing.label.slice(4));
                    void DockIn.openCamu({ path: "/", sem: n, note: `Open Attendance and choose Semester ${n}. DockIn saves it by itself.` }).catch((e: Error) => toast.show(e.message || "Could not open MyCamu"));
                  }}
                  className="btn-leather inline-flex h-12 items-center gap-2 rounded-full px-5 text-[15.5px]"
                >
                  <Download size={18} /> Get it from MyCamu
                </button>
              )}
              <button type="button" onClick={() => setTyping(true)} className={cx("inline-flex h-12 items-center gap-2 rounded-full px-5 text-[15.5px] font-bold", fromCamu ? "bg-bg" : "btn-leather")}>
                {fromCamu ? "Type it" : `Add ${missing.label}`}
              </button>
            </div>
          </div>
        )}
        {missing ? null : old ? (
          <Hall key={old.key} marked={sem.finished?.key === old.key ? data.sessions : NONE} present={old.present} total={old.total} left={0} target={target} over />
        ) : totals.total > 0 || left ? (
          <Hall key="now" marked={marked} present={totals.present} total={totals.total} left={left} target={target} over={over} />
        ) : null}
      </header>

      <div className="cp-sheet space-y-6 pb-4">
        {missing ? null : old ? (
          <>
          <section>
            {old.subjects.length > 0 && <H2>{old.label} subjects</H2>}
            {old.typed && (
              <p className="px-5 text-[15px] text-muted">
                You typed these numbers.{" "}
                <button type="button" className="font-bold text-text underline underline-offset-4" onClick={() => setTyping(true)}>
                  Change them
                </button>
              </p>
            )}
            <ul className="mt-1 px-5">
              {old.subjects.map((s, i) => {
                const st = stateOf(s.present, s.total, target, 1, true);
                return (
                  <SubjectRow
                    key={`${s.code}-${i}`}
                    camu
                    detail
                    target={target}
                    r={{ id: "", name: s.name, code: s.code, color: "", present: s.present, total: s.total, cancelled: 0, left: 0, state: st, line: st === "none" ? "No classes marked" : st === "safe" ? "Finished above target" : `Finished below ${target}%` }}
                  />
                );
              })}
            </ul>
          </section>
          {sem.finished?.key === old.key && (
            <section>
              <H2>Every class</H2>
              <AttendanceLog sessions={data.sessions} subjects={data.stats.map((s) => s.subject)} />
            </section>
          )}
          </>
        ) : (
          <>
            <Seg label="Attendance view" value={view} onChange={setView} options={VIEWS} className="mx-5" />
            {!camu && native && (
              <div className="px-5">
                <ConnectCamu />
              </div>
            )}

            {sem.soon && sem.finished && camu ? (
              <button type="button" onClick={() => setPicked(sem.finished!.key)} className="cp-off mx-5 flex w-[calc(100%-2.5rem)] items-center gap-3.5 text-left">
                <Pic3D pic="star" size={70} className="-my-1" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[19px] leading-tight font-bold tracking-[-0.02em]">
                    {sem.finished.label} finished at {pctText((sem.finished.present / sem.finished.total) * 100, target)}
                  </span>
                  <span className="mt-1 block text-[14.5px] leading-snug opacity-80">
                    {sem.finished.present} of {sem.finished.total} classes. See every subject
                  </span>
                </span>
                <ChevronRight size={20} className="shrink-0 opacity-60" />
              </button>
            ) : (sem.stale || over) && camu ? (
              <div className="mx-5 rounded-3xl bg-run-soft px-5 py-4">
                <p className="text-[16px] font-bold text-run">{over ? `${sem.next.name} starts ${fmtDay(sem.next.start)} at zero` : sem.soon ? "Last semester is over" : `${sem.name} has begun at zero`}</p>
                <p className="mt-0.5 text-[14.5px] leading-snug">
                  {over ? `${sem.name} stays here with its final numbers.` : sem.soon ? `${sem.name} fills in here once classes begin.` : "MyCamu is still showing last semester. This page moves over when it does."}
                </p>
                {sem.stale && !sem.soon && (
                  <button type="button" disabled={busy} onClick={() => void check(false)} className="btn-leather mt-3 inline-flex h-11 items-center gap-2 rounded-full px-5 text-[14.5px] disabled:opacity-60">
                    <RefreshCw size={16} className={busy ? "animate-spin" : ""} /> {busy ? "Checking" : "Check now"}
                  </button>
                )}
              </div>
            ) : null}

            {view === "overview" && (
              <>
                {totals.total > 0 && (
                  <dl className="grid grid-cols-3 gap-2 px-5">
                    {over ? (
                      <>
                        <Fact k="Attended" v={String(totals.present)} />
                        <Fact k="Missed" v={String(totals.total - totals.present)} />
                        <Fact k="Classes" v={String(totals.total)} />
                      </>
                    ) : (
                      <>
                        <Fact k={o.skips || !(o.back ?? o.need) ? "Skips left" : "To attend"} v={String(o.skips || (o.back ?? o.need))} tone={o.skips ? undefined : "text-danger"} />
                        <Fact k="This month" v={monthly ? pctText(monthly.pct, target) : "--"} />
                        <Fact k="This week" v={trend === null || Math.abs(trend) < 0.05 ? "same" : `${trend > 0 ? "+" : "−"}${Math.abs(trend).toFixed(1).replace(/\.0$/, "")}%`} tone={trend && Math.abs(trend) >= 0.05 ? (trend > 0 ? "text-safe" : "text-danger") : undefined} />
                      </>
                    )}
                  </dl>
                )}
                {skipTomorrow !== null && (
                  <p className="mx-5 text-[15.5px] leading-snug">
                    Skip {tomorrowN === 1 ? "tomorrow's class" : `all ${tomorrowN} classes tomorrow`} and you land at{" "}
                    <b className={skipTomorrow + 1e-9 >= target ? "text-safe" : "text-danger"}>{pctText(skipTomorrow, target)}</b>, {skipTomorrow + 1e-9 >= target ? "still above" : "below"} your {target}%.
                  </p>
                )}
                {holiday && (
                  <Link href="/timetable?view=calendar" className="mx-5 flex items-center gap-3 rounded-3xl bg-violet-soft py-2.5 pr-5 pl-3 text-violet">
                    <Pic3D pic={holidayPic(holiday.title)} size={52} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[16px] font-bold">{holiday.title}</span>
                      <span className="block text-[14px]">{holiday.line}</span>
                    </span>
                    <ChevronRight size={18} className="shrink-0" />
                  </Link>
                )}
                <Semesters
                  list={[...past.filter((x) => x.total > 0).map((x) => ({ key: x.key, label: x.label, pct: (x.present / x.total) * 100 })).reverse(), ...(totals.total ? [{ key: "now", label: sem.name, pct: (totals.present / totals.total) * 100 }] : [])]}
                  target={target}
                  onPick={(k) => {
                    setPicked(k);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                />
                {rows.length > 0 ? (
                  <section>
                    <H2>{counts.danger && !over ? `${counts.danger} below ${target}%` : "Subjects"}</H2>
                    <ul className="mt-1 px-5">
                      {rows.map((r) => (
                        <SubjectRow key={r.id} r={r} target={target} open={onOpen} camu={!!camu} />
                      ))}
                    </ul>
                  </section>
                ) : (
                  <Empty camu={!!camu} stale={sem.stale} name={sem.name} />
                )}
                <button type="button" onClick={() => setEnds(true)} className="mx-5 flex items-center gap-3 rounded-3xl bg-card px-5 py-3.5 text-left" style={{ width: "calc(100% - 2.5rem)" }}>
                  <CalendarDays size={20} className="shrink-0 text-muted" />
                  <span className="min-w-0 flex-1 text-[15px]">
                    <b className="block">
                      Last teaching day {fmtDay(sem.now.end)}
                    </b>
                    <span className="text-[14px] text-muted">{sem.now.estimated ? "A guess. Tap to set the real date, so skips are exact" : "Skips are counted up to this day"}</span>
                  </span>
                </button>
              </>
            )}

            {view === "planner" && (
              <>
                <Planner rows={rows} target={target} tomorrow={tomorrow} over={over} name={sem.name} />
                <section>
                  {over ? (
                    <p className="mx-5 mb-3 text-[14.5px] text-muted">Teaching ended on {fmtDay(sem.now.end)}. The trip calculator counts classes again once {sem.next.name} is on MyCamu.</p>
                  ) : (
                    !sem.left && <p className="mx-5 mb-3 text-[14.5px] text-muted">{sem.name}&apos;s timetable is not on MyCamu yet. The trip calculator counts classes once it is.</p>
                  )}
                  <BunkCalculator subjects={standings} target={target} classesByDate={classesByDate} closedOn={closedOn} projectsFrom={camu ? lastOf(camu) : null} semEnd={sem.now.end} />
                </section>
              </>
            )}

            {view === "subjects" && (
              <section>
                <div className="px-5">
                  <label className="flex h-12 items-center gap-2.5 rounded-full bg-surface-2 px-5">
                    <Search size={18} className="shrink-0 text-muted" />
                    <input className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted" placeholder="Search subject" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search subject" />
                  </label>
                </div>
                <div className="mt-3 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
                  <Chip active={filter === "all"} onClick={() => setFilter("all")}>All {counts.all}</Chip>
                  <Chip active={filter === "danger"} onClick={() => setFilter("danger")}>In danger {counts.danger}</Chip>
                  <Chip active={filter === "warn"} onClick={() => setFilter("warn")}>On the line {counts.warn}</Chip>
                  <Chip active={filter === "safe"} onClick={() => setFilter("safe")}>Safe {counts.safe}</Chip>
                </div>
                {rows.length === 0 ? (
                  <div className="mt-4">
                    <Empty camu={!!camu} stale={sem.stale} name={sem.name} />
                  </div>
                ) : shown.length === 0 ? (
                  <p className="px-5 py-8 text-center text-[15px] text-muted">No subjects match.</p>
                ) : (
                  <ul className="mt-1 px-5">
                    {shown.map((r) => (
                      <SubjectRow key={r.id} r={r} target={target} open={onOpen} camu={!!camu} detail />
                    ))}
                  </ul>
                )}
              </section>
            )}

            {view === "history" && (sem.stale ? <Empty camu={!!camu} stale name={sem.name} /> : <AttendanceLog sessions={data.sessions} subjects={data.stats.map((s) => s.subject)} />)}

            {camu && <CamuStatus camu={camu} />}
          </>
        )}
      </div>

      <EndSheet key={sem.now.key + sem.now.end} open={ends} sem={sem} today={today} own={profile.semEnds} onClose={() => setEnds(false)} />
      {typing && (missing || old?.typed) && (
        <TypeSheet
          key={picked}
          label={missing?.label ?? old!.label}
          was={old}
          onSave={async (present, total) => {
            const t: Term | undefined = missing?.term;
            const next: PastSemester = { key: picked, label: missing?.label ?? old!.label, present, total, last: t?.end ?? old!.last, subjects: [], typed: true };
            await saveProfile({ semesters: [...(profile.semesters ?? []).filter((s) => s.key !== picked), next].sort((a, b) => b.last.localeCompare(a.last)) });
            setTyping(false);
          }}
          onClose={() => setTyping(false)}
        />
      )}
    </div>
  );
}

const NONE: ViewSession[] = [];
const lastOf = (c: CamuState) => {
  let m = "";
  for (const p of c.periods ?? []) if (p.date && p.date > m) m = p.date;
  return m || null;
};

function Fact({ k, v, tone }: { k: string; v: string; tone?: string }) {
  return (
    <div className="flex flex-col-reverse rounded-3xl bg-card px-3.5 py-3">
      <dt className="text-[13px] text-muted">{k}</dt>
      <dd className={cx("cp-num pb-1 text-[23px]", tone)}>{v}</dd>
    </div>
  );
}

/** Every semester with numbers, side by side. */
function Semesters({ list, target, onPick }: { list: { key: string; label: string; pct: number }[]; target: number; onPick: (key: string) => void }) {
  if (list.length < 2) return null;
  // From 50 up: between 70 and 90 is where the difference is.
  const high = (p: number) => Math.max(0.08, Math.min(1, (p - 50) / 50));
  return (
    <section aria-label="Semester by semester" className="mx-5 rounded-3xl bg-card px-5 pt-4 pb-4">
      <h2 className="text-[17px] font-bold">Semester by semester</h2>
      <div className="relative mt-3 flex h-[128px] items-end gap-3">
        <span className="absolute inset-x-0 border-t-2 border-dashed border-muted/40" style={{ bottom: 24 + high(target) * 78 }} aria-hidden />
        {list.map((x) => (
          <button key={x.key} type="button" onClick={() => onPick(x.key)} className="relative flex h-full min-w-0 flex-1 flex-col items-center justify-end" aria-label={`${x.label}, ${pctText(x.pct, target)}`}>
            <b className="text-[15px] tnum">{pctText(x.pct, target)}</b>
            <span className={cx("mt-1 w-full max-w-[64px] rounded-t-xl rounded-b-md", x.pct + 1e-9 < target ? "bg-danger" : "bg-safe")} style={{ height: high(x.pct) * 78 }} />
            <span className="mt-1 h-5 text-[13px] font-semibold text-muted">{x.label}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

function Empty({ camu, stale, name }: { camu: boolean; stale: boolean; name: string }) {
  return (
    <div className="mx-5 rounded-3xl bg-card px-5 py-5">
      {stale && <Pic3D pic="todo" size={64} className="mb-2" />}
      <p className="text-[17px] font-bold">{stale ? `No ${name} classes yet` : camu ? "Fetching from Camu" : "No subjects yet"}</p>
      <p className="mt-1 text-[15px] text-muted">
        {stale ? "Your subjects show up after the first marked class." : camu ? "Your subjects appear here in a moment." : "Add your subjects and weekly classes in the timetable."}
      </p>
      {!camu && (
        <Link href="/attendance/timetable" className="btn-leather mt-4 inline-flex h-11 items-center rounded-full px-5 text-[15px]">
          Open timetable
        </Link>
      )}
    </div>
  );
}

function EndSheet({ open, sem, today, own, onClose }: { open: boolean; sem: Sem; today: string; own: Record<string, string> | undefined; onClose: () => void }) {
  const [d, setD] = useState(sem.now.end);
  const max = addDays(sem.now.start, 200);
  const ok = d >= sem.now.start && d <= max;
  return (
    <Sheet open={open} onClose={onClose} title={`When does ${sem.name} end?`}>
      <p className="text-[15px] text-muted">The last day of classes, before exams. Skips and the trip calculator count up to it.</p>
      <input type="date" value={d} min={sem.now.start} max={max} onChange={(e) => setD(e.target.value || sem.now.end)} aria-label="Last teaching day" className="field mt-4 h-12 w-full rounded-2xl px-4 text-[16px] font-semibold" />
      {d < today && ok && <p className="mt-2 text-[14px] text-muted">That day has passed, so {sem.name} will show as finished.</p>}
      <div className="mt-4 flex gap-2 pb-2">
        {own?.[sem.now.key] && (
          <button
            type="button"
            className="btn-paper h-12 flex-1 rounded-full text-[15px]"
            onClick={async () => {
              const next = { ...own };
              delete next[sem.now.key];
              await saveProfile({ semEnds: next });
              onClose();
            }}
          >
            Use the usual date
          </button>
        )}
        <button
          type="button"
          disabled={!ok}
          className="btn-leather h-12 flex-1 rounded-full text-[15px] disabled:opacity-50"
          onClick={async () => {
            await saveProfile({ semEnds: { ...own, [sem.now.key]: d } });
            onClose();
          }}
        >
          Save
        </button>
      </div>
    </Sheet>
  );
}

/** The final count of a semester DockIn never saw. */
function TypeSheet({ label, was, onSave, onClose }: { label: string; was: PastSemester | null; onSave: (present: number, total: number) => Promise<void>; onClose: () => void }) {
  const [p, setP] = useState(was ? String(was.present) : "");
  const [t, setT] = useState(was ? String(was.total) : "");
  const present = Number(p);
  const total = Number(t);
  const ok = p !== "" && t !== "" && total > 0 && total < 2000 && present <= total;
  const box = (name: string, v: string, set: (v: string) => void) => (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-[14px] font-semibold text-muted">{name}</span>
      <input inputMode="numeric" value={v} onChange={(e) => set(e.target.value.replace(/\D/g, "").slice(0, 4))} className="field h-12 w-full rounded-2xl px-4 text-[18px] font-bold tnum" />
    </label>
  );
  return (
    <Sheet open onClose={onClose} title={`${label}, final numbers`}>
      <div className="grid grid-cols-2 gap-3">
        {box("Classes attended", p, setP)}
        {box("Classes held", t, setT)}
      </div>
      <p className="mt-3 min-h-6 text-[15px]" aria-live="polite">
        {p && t && present > total ? <span className="font-semibold text-danger">Attended can&apos;t be more than held</span> : ok ? <b>{pctFine((present / total) * 100)}</b> : <span className="text-muted">MyCamu shows both under Attendance.</span>}
      </p>
      <button type="button" disabled={!ok} onClick={() => void onSave(present, total)} className="btn-leather mt-3 mb-2 h-12 w-full rounded-full text-[16px] disabled:opacity-45">
        Save
      </button>
    </Sheet>
  );
}
