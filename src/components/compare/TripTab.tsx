"use client";

import { type CSSProperties, useMemo, useState } from "react";
import { CalendarRange } from "lucide-react";
import { Empty, fmtPct, type Person, tone, TONE_TEXT } from "@/components/compare/parts";
import { Avatar, cx } from "@/components/ui";
import { dayClosure } from "@/lib/calendar";
import { addDays, toDateStr } from "@/lib/dates";
import { pct } from "@/lib/friendStats";
import { useEvents } from "@/lib/hooks";

// ---------------------------------------------------------------------------
// Trip planner

export function TripTab({ people }: { people: Person[] }) {
  const today = toDateStr();
  const events = useEvents();
  const [from, setFrom] = useState(addDays(today, 1));
  const [to, setTo] = useState(addDays(today, 3));
  const able = people.filter((p) => p.s?.days && p.s.attendance && p.s.attendance.total > 0);
  const [going, setGoing] = useState<Set<string> | null>(null);
  const chosen = going ?? new Set(able.map((p) => p.id));

  const days = useMemo(() => {
    const out: string[] = [];
    if (!from || !to || to < from) return out;
    for (let d = from; d <= to && out.length < 45; d = addDays(d, 1)) if (!dayClosure(events ?? [], d)) out.push(d);
    return out;
  }, [from, to, events]);

  const quick: [string, string, string][] = [
    ["Tomorrow", addDays(today, 1), addDays(today, 1)],
    ["Next 3 days", addDays(today, 1), addDays(today, 3)],
    ["Next week", addDays(today, 1), addDays(today, 7)],
  ];

  if (!able.length) return <Empty>Planning a trip needs everyone&apos;s timetable. Turn on “Timetable” above and ask your friends to do the same.</Empty>;

  return (
    <div className="space-y-3">
      <section className="form-card">
        <p className="form-label">
          <CalendarRange size={14} /> When is the trip?
        </p>
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
          {quick.map(([label, a, b]) => (
            <button
              key={label}
              aria-pressed={from === a && to === b}
              onClick={() => {
                setFrom(a);
                setTo(b);
              }}
              className="chip"
            >
              {label}
            </button>
          ))}
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <label className="block">
            <span className="mb-1 block text-[11.5px] font-bold text-muted">From</span>
            <input type="date" value={from} min={today} onChange={(e) => setFrom(e.target.value)} className="field h-11 w-full px-3 text-[14.5px]" />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11.5px] font-bold text-muted">To</span>
            <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className="field h-11 w-full px-3 text-[14.5px]" />
          </label>
        </div>
        <p className="mt-2 text-[12px] text-muted">{days.length} college day{days.length === 1 ? "" : "s"} (holidays skipped)</p>
        <p className="mt-3 mb-1.5 text-[11.5px] font-bold text-muted">Who&apos;s going</p>
        <div className="flex flex-wrap gap-1.5">
          {able.map((p) => {
            const on = chosen.has(p.id);
            return (
              <button
                key={p.id}
                aria-pressed={on}
                onClick={() => {
                  const n = new Set(chosen);
                  if (on) n.delete(p.id);
                  else n.add(p.id);
                  setGoing(n);
                }}
                className="chip inline-flex items-center gap-1.5 pl-1"
              >
                <Avatar name={p.name} avatar={p.avatar} size={24} />
                {p.name.split(" ")[0]}
              </button>
            );
          })}
        </div>
      </section>

      <ul className="space-y-2">
        {able
          .filter((p) => chosen.has(p.id))
          .map((p, i) => {
            const s = p.s!;
            const missed = new Map<number, number>();
            for (const d of days) for (const ix of s.days![d] ?? []) missed.set(ix, (missed.get(ix) ?? 0) + 1);
            const a = s.attendance!;
            const totalMissed = [...missed.values()].reduce((n, x) => n + x, 0);
            const now = pct(a.present, a.total);
            const after = pct(a.present, a.total + totalMissed);
            const subs = a.subjects.map((sub, ix) => {
              const m = missed.get(ix) ?? 0;
              return { sub, m, before: pct(sub.present, sub.total), after: pct(sub.present, sub.total + m) };
            });
            const below = subs.filter((x) => x.m > 0 && x.after !== null && x.after < s.target);
            const verdict = below.length ? "risky" : after !== null && after < s.target ? "risky" : "safe";
            return (
              <li key={p.id} className="account-card anim-pop overflow-hidden rounded-3xl" style={{ "--d": `${i * 50}ms` } as CSSProperties}>
                <div className="flex items-center gap-3 p-3">
                  <Avatar name={p.name} avatar={p.avatar} size={40} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-bold">{p.name}</span>
                    <span className="block text-[12px] text-muted">
                      Misses {totalMissed} class{totalMissed === 1 ? "" : "es"} · overall {fmtPct(now)} → <b className={TONE_TEXT[tone(after, s.target)]}>{fmtPct(after)}</b>
                    </span>
                  </span>
                  <span className={cx("shrink-0 rounded-full px-2.5 py-1 text-[12px] font-extrabold", verdict === "safe" ? "bg-safe-soft text-safe" : "bg-danger-soft text-danger")}>
                    {verdict === "safe" ? "Safe to go ✓" : `${below.length || 1} subject${(below.length || 1) === 1 ? "" : "s"} below ${s.target}%`}
                  </span>
                </div>
                <ul className="space-y-1.5 border-t border-card-edge/50 px-4 py-3">
                  {subs
                    .filter((x) => x.m > 0 || x.before !== null)
                    .sort((x, y) => (x.after ?? 100) - (y.after ?? 100))
                    .map((x) => {
                      const t = tone(x.after, s.target);
                      return (
                        <li key={x.sub.key} className="flex items-center gap-2 text-[13px]">
                          <span className="min-w-0 flex-1 truncate font-semibold">{x.sub.name}</span>
                          <span className="w-8 shrink-0 text-right text-[11.5px] text-muted">{x.m ? `−${x.m}` : ""}</span>
                          <span className="w-12 shrink-0 text-right text-muted tabular-nums">{fmtPct(x.before)}</span>
                          <span className="text-muted">→</span>
                          <span className={cx("w-12 shrink-0 text-right font-extrabold tabular-nums", TONE_TEXT[t])}>{fmtPct(x.after)}</span>
                        </li>
                      );
                    })}
                </ul>
              </li>
            );
          })}
      </ul>
    </div>
  );
}
