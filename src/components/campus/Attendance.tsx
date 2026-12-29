"use client";

import { memo, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import "@fontsource/kalam/latin-700.css";
import { CalendarDays, ChevronRight, Minus, PartyPopper, Plus, RefreshCw, RotateCcw, Search, Target } from "lucide-react";
import { AttendanceLog } from "@/components/AttendanceViews";
import { BunkCalculator } from "@/components/Calendar";
import { CamuStatus, ConnectCamu } from "@/components/College";
import { InkBar } from "@/components/Paper";
import { Chip, Sheet, cx, useToast } from "@/components/ui";
import { refreshSemester, type AttendanceData, type ViewSession } from "@/lib/college";
import { dayClosure } from "@/lib/calendar";
import { addDays, fmtDay } from "@/lib/dates";
import { useEvents } from "@/lib/hooks";
import type { CamuState } from "@/lib/native";
import { saveProfile } from "@/lib/repo";
import type { AttendanceState, Profile } from "@/lib/types";
import { after, outlook, outlookLine, seatsOf, type Seat } from "@/lib/campus/semester";
import { H2, Seg, pctFine, pctText } from "./bits";
import { SceneBar } from "./Scene";
import type { Sem } from "./useSem";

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
      <div className="mx-5 mt-3 flex items-center justify-between gap-3 rounded-3xl bg-[var(--chalk)] px-5 py-3.5 text-white" aria-live="polite">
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
      <span className="flex items-start gap-3">
        <span className="min-w-0 flex-1">
          {detail && r.code && <span className="block text-[13px] font-semibold text-muted">{r.code}</span>}
          <span className="line-clamp-2 text-[16px] leading-tight font-bold [overflow-wrap:anywhere]">{r.name}</span>
        </span>
        <span className={cx("cp-num shrink-0 text-[22px]", TEXT[r.state])}>{pctText(pct, target)}</span>
      </span>
      <InkBar pct={pct} target={target} state={r.state} className="mt-2.5" />
      <span className="mt-2 flex items-baseline justify-between gap-3 text-[14px]">
        <span className={cx("font-semibold", TEXT[r.state])}>{r.line}</span>
        <span className="shrink-0 text-muted tnum">{detail ? `${r.present} present, ${r.total - r.present} absent${!camu && r.cancelled ? `, ${r.cancelled} cancelled` : ""}` : `missed ${r.total - r.present}`}</span>
      </span>
    </>
  );
  const cls = "ruled-row block w-full py-4 text-left [content-visibility:auto] [contain-intrinsic-size:auto_96px]";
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
  const [picked, setPicked] = useState<string>("now");
  const old = past.find((s) => s.key === picked) ?? null;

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

  const headline = old
    ? { pct: old.total ? (old.present / old.total) * 100 : null, line: `${old.label} is finished` }
    : totals.total === 0
      ? { pct: null, line: sem.stale || sem.phase === "fresh" ? `${sem.name} starts at zero` : "No classes marked yet" }
      : { pct: o.pct, line: over ? `Final for ${sem.name}` : outlookLine(o, target, sem.phase) };

  return (
    <div>
      <SceneBar path="/attendance" title={<>Attendance {headline.pct !== null && <span className="text-muted">{pctText(headline.pct, target)}</span>}</>} />
      <header className="px-5 pt-[calc(var(--sat)+0.7rem)] pb-12" style={{ background: "var(--hallbg)" }}>
        <div className="flex min-h-11 items-center gap-3">
          <h1 className="cp-say min-w-0 flex-1">Attendance</h1>
          <button type="button" onClick={onTarget} className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-bg px-4 text-[14.5px] font-bold" aria-label={`Target ${target}%. Change`}>
            <Target size={17} /> {target}%
          </button>
        </div>
        {past.length > 0 && (
          <Seg
            label="Semester"
            value={old ? old.key : "now"}
            onChange={setPicked}
            options={[["now", sem.name] as [string, string], ...past.slice(0, 3).map((s) => [s.key, s.label] as [string, string])]}
            className="mt-3"
          />
        )}
        <div className="cp-board mt-4">
          <p className="cp-chalk text-[17px] leading-snug">{headline.line}</p>
          <div className="mt-1 flex items-end justify-between gap-3">
            <p className="cp-chalk text-[68px] leading-[0.95] tracking-[-0.03em] tnum">{headline.pct === null ? "0" : pctText(headline.pct, target)}</p>
            <p className="cp-chalk pb-1 text-right text-[16px] leading-snug">
              {old ? `${old.present} of ${old.total}` : `${totals.present} of ${totals.total}`}
              <br />
              target {target}%
            </p>
          </div>
        </div>
        {old ? (
          <Hall key={old.key} marked={sem.finished?.key === old.key ? data.sessions : NONE} present={old.present} total={old.total} left={0} target={target} over />
        ) : totals.total > 0 || left ? (
          <Hall key="now" marked={marked} present={totals.present} total={totals.total} left={left} target={target} over={over} />
        ) : null}
      </header>

      <div className="cp-sheet space-y-6 pb-4">
        {old ? (
          <section>
            <H2>{old.label} subjects</H2>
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
        ) : (
          <>
            <Seg label="Attendance view" value={view} onChange={setView} options={VIEWS} className="mx-5" />
            {!camu && native && (
              <div className="px-5">
                <ConnectCamu />
              </div>
            )}

            {(sem.stale || over) && camu && (
              <div className="mx-5 rounded-3xl bg-run-soft px-5 py-4">
                <p className="text-[16px] font-bold text-run">{over ? `${sem.next.name} starts ${fmtDay(sem.next.start)} at zero` : `${sem.name} has begun at zero`}</p>
                <p className="mt-0.5 text-[14.5px] leading-snug">
                  {over ? `${sem.name} stays here with its final numbers.` : "MyCamu is still showing last semester. This page moves over when it does."}
                </p>
                {sem.stale && (
                  <button type="button" disabled={busy} onClick={() => void check(false)} className="btn-leather mt-3 inline-flex h-11 items-center gap-2 rounded-full px-5 text-[14.5px] disabled:opacity-60">
                    <RefreshCw size={16} className={busy ? "animate-spin" : ""} /> {busy ? "Checking" : "Check now"}
                  </button>
                )}
              </div>
            )}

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
                  <Link href="/timetable?view=calendar" className="mx-5 flex items-center gap-3 rounded-3xl bg-violet-soft px-5 py-3.5 text-violet">
                    <PartyPopper size={21} className="shrink-0" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[16px] font-bold">{holiday.title}</span>
                      <span className="block text-[14px]">{holiday.line}</span>
                    </span>
                    <ChevronRight size={18} className="shrink-0" />
                  </Link>
                )}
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

            {view === "history" && <AttendanceLog sessions={data.sessions} subjects={data.stats.map((s) => s.subject)} />}

            {camu && <CamuStatus camu={camu} />}
          </>
        )}
      </div>

      <EndSheet key={sem.now.key + sem.now.end} open={ends} sem={sem} today={today} own={profile.semEnds} onClose={() => setEnds(false)} />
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

function Empty({ camu, stale, name }: { camu: boolean; stale: boolean; name: string }) {
  return (
    <div className="mx-5 rounded-3xl bg-card px-5 py-6">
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
