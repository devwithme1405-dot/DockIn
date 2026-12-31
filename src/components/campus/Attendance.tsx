"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronRight, RefreshCw, Search } from "lucide-react";
import { AttendanceLog } from "@/components/AttendanceViews";
import { BunkCalculator } from "@/components/Calendar";
import { CamuStatus, ConnectCamu } from "@/components/College";
import { SceneBar } from "@/components/campus/Scene";
import { SubjectSheet, type SubjectView } from "@/components/campus/SubjectSheet";
import { Pic3D } from "@/components/campus/View";
import { Planner } from "@/components/campus/attendance/Planner";
import { Empty, type Row, stateOf, SubjectRow } from "@/components/campus/attendance/rows";
import { EndSheet, TypeSheet } from "@/components/campus/attendance/sheets";
import { pctText, Seg } from "@/components/campus/bits";
import type { Sem } from "@/components/campus/useSem";
import { Chip, useToast } from "@/components/ui";
import { dayClosure } from "@/lib/calendar";
import { after, outlook, outlookLine, type PastSemester, type Term, termsBefore } from "@/lib/campus/semester";
import { type AttendanceData, refreshSemester } from "@/lib/college";
import { fmtDay } from "@/lib/dates";
import { useEvents } from "@/lib/hooks";
import { type CamuState } from "@/lib/native";
import { saveProfile } from "@/lib/repo";
import type { AttendanceState, Profile } from "@/lib/types";
import { SubjectsView } from "@/components/campus/attendance/SubjectsView";
import { OldTerm } from "@/components/campus/attendance/OldTerm";
import { Overall } from "@/components/campus/attendance/Overall";

type View = "overview" | "planner" | "subjects" | "history";
const VIEWS = [
  ["overview", "Overview"],
  ["planner", "Planner"],
  ["subjects", "Subjects"],
  ["history", "History"],
] as const;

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
  const [look, setLook] = useState<SubjectView | null>(null);
  const fromCamu = native && !!camu;

  const over = sem.phase === "over";
  // The college is still showing last semester: this one is at zero.
  const rows = useMemo<Row[]>(() => {
    const zero = { attended: 0, total: 0 };
    // On the timetable, and nothing marked in them yet: they belong on the list too, at zero.
    const known = new Set(sem.stale ? [] : data.stats.map((s) => s.subject.id));
    const coming = (data.coming ?? []).filter((s) => !known.has(s.id)).map((subject) => ({ subject, summary: zero, counts: { cancelled: 0 } }));
    const list = sem.stale ? coming : [...data.stats, ...coming];
    return list.map(({ subject, summary, counts }) => {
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
  }, [data.stats, data.coming, sem, target, over]);

  const totals = sem.stale ? { present: 0, total: 0 } : { present: data.overall.attended, total: data.overall.total };
  const left = sem.left ? sem.left.total : null;
  const o = outlook(totals.present, totals.total, left, target);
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
  // Once a day while the college is still on the old semester, or has no subjects yet, look by itself.
  const waiting = !!camu && !sem.soon && (sem.stale || (!!camu.syncedAt && !camu.subjects?.length));
  useEffect(() => {
    if (!waiting) return;
    try {
      if (localStorage.getItem("dockin-sem-check") === today) return;
      localStorage.setItem("dockin-sem-check", today);
    } catch {
      return;
    }
    const id = window.setTimeout(() => void check(true), 1500);
    return () => window.clearTimeout(id);
  }, [waiting, today, check]);

  const classesByDate = useMemo(() => {
    const m = new Map((sem.left?.days ?? []).map((d) => [d.date, d.ids]));
    return (d: string) => m.get(d) ?? [];
  }, [sem.left]);
  const closedOn = useCallback((d: string) => dayClosure(events ?? [], d), [events]);
  const standings = useMemo(() => rows.map((r) => ({ id: r.id, name: r.name, color: r.color, present: r.present, total: r.total })), [rows]);
  const tomorrowN = [...tomorrow.values()].reduce((a, b) => a + b, 0);
  const skipTomorrow = tomorrowN && totals.total && !sem.stale && !over ? after(totals.present, totals.total, tomorrowN, "skip") : null;

  /** Every class of a subject this semester: MyCamu's own record, or what was marked by hand. */
  const openNow = (id: string) => {
      const r = rows.find((x) => x.id === id);
      if (!r) return;
      const marks = data.sessions.filter((x) => x.subjectId === id && (x.status === "present" || x.status === "absent")).map((x) => ({ date: x.date, from: x.start, present: x.status === "present" }));
      setLook({ name: r.name, code: r.code, present: r.present, total: r.total, marks, state: r.state, line: r.line, where: sem.name });
  };

  const headline = missing
    ? { pct: null, line: `${missing.label} is not in DockIn yet` }
    : old
    ? { pct: old.total ? (old.present / old.total) * 100 : null, line: `${old.label} is finished` }
    : totals.total === 0
      ? { pct: null, line: sem.soon ? `${sem.name} starts ${fmtDay(sem.soon)}` : sem.stale || sem.phase === "fresh" ? `${sem.name} has begun, nothing marked yet` : "No classes marked yet" }
      : { pct: o.pct, line: over ? `Final for ${sem.name}` : outlookLine(o, target, sem.phase) };

  const shownN = old ?? totals;
  const tone: AttendanceState = headline.pct === null ? "none" : old ? stateOf(old.present, old.total, target, 1, true) : stateOf(totals.present, totals.total, target, o.skips, over);

  return (
    <div className="cd-page cd-attend">
      <SceneBar path="/attendance" title={<>Attendance {headline.pct !== null && <span className="text-muted">{pctText(headline.pct, target)}</span>}</>} />
      <Overall fromCamu={fromCamu} headline={headline} left={left} missing={missing} old={old} onTarget={onTarget} over={over} picked={picked} sem={sem} setPicked={setPicked} setTyping={setTyping} shownN={shownN} tabs={tabs} target={target} toast={toast} tone={tone} totals={totals} />

      <div className="cp-sheet space-y-6 pb-4">
        {missing ? null : old ? <OldTerm data={data} old={old} sem={sem} setLook={setLook} setTyping={setTyping} target={target} /> : (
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

            {view === "overview" && <SubjectsView camu={camu} counts={counts} holiday={holiday} monthly={monthly} o={o} onOpen={onOpen} openNow={openNow} over={over} past={past} rows={rows} sem={sem} setEnds={setEnds} setPicked={setPicked} skipTomorrow={skipTomorrow} target={target} tomorrowN={tomorrowN} totals={totals} trend={trend} />}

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
                      <SubjectRow key={r.id} r={r} target={target} open={camu ? openNow : onOpen} camu={!!camu} detail />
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

      {look && <SubjectSheet s={look} target={target} onClose={() => setLook(null)} />}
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

const lastOf = (c: CamuState) => {
  let m = "";
  for (const p of c.periods ?? []) if (p.date && p.date > m) m = p.date;
  return m || null;
};
