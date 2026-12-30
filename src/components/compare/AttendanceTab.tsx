"use client";

import { type CSSProperties, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Empty, fmtPct, type Person, Podium, tone, TONE_BAR, TONE_TEXT } from "@/components/compare/parts";
import { Avatar, cx } from "@/components/ui";
import { pct, subjectKey } from "@/lib/friendStats";

// ---------------------------------------------------------------------------
// Attendance

export function AttendanceTab({ people, target: myTarget }: { people: Person[]; target: number }) {
  const [open, setOpen] = useState<string | null>(null);
  const [subject, setSubject] = useState<string | null>(null);
  const withAtt = people.filter((p) => p.s?.attendance && p.s.attendance.total > 0);
  const ranked = [...withAtt].sort((a, b) => (pct(b.s!.attendance!.present, b.s!.attendance!.total) ?? 0) - (pct(a.s!.attendance!.present, a.s!.attendance!.total) ?? 0));

  // Subjects anyone shares, matched by code / name.
  const subjectMap = new Map<string, string>();
  for (const p of withAtt) for (const s of p.s!.attendance!.subjects) if (!subjectMap.has(subjectKey(s))) subjectMap.set(subjectKey(s), s.code || s.name);
  const subjects = [...subjectMap];

  if (!withAtt.length) return <Empty>No attendance to compare yet. Turn on “Attendance” above and ask a friend to do the same.</Empty>;

  return (
    <div className="space-y-4">
      {ranked.length >= 2 && <Podium people={ranked} target={myTarget} />}
      <section>
        <h2 className="mb-2 text-[12.5px] font-extrabold tracking-wide text-muted uppercase">Everyone, ranked · tap to see subjects</h2>
        <ol className="space-y-2">
          {ranked.map((p, i) => {
            const a = p.s!.attendance!;
            const v = pct(a.present, a.total);
            const t = tone(v, p.s!.target ?? myTarget);
            const isOpen = open === p.id;
            return (
              <li key={p.id} className={cx("account-card anim-pop overflow-hidden rounded-3xl", p.me && "ring-2 ring-[#d9772b]/50")} style={{ "--d": `${i * 40}ms` } as CSSProperties}>
                <button onClick={() => setOpen(isOpen ? null : p.id)} className="flex w-full items-center gap-3 p-3 text-left">
                  <span className={cx("grid size-7 shrink-0 place-items-center rounded-full text-[12.5px] font-extrabold", i === 0 ? "bg-[#f5c542] text-[#5a3d00]" : i === 1 ? "bg-[#d9dde3] text-[#3a3f47]" : i === 2 ? "bg-[#e3b48a] text-[#5a3315]" : "bg-surface-2 text-muted")}>
                    {i + 1}
                  </span>
                  <Avatar name={p.name} avatar={p.avatar} size={40} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-[15px] font-bold">{p.name}</span>
                      <span className={cx("text-[18px] font-extrabold tabular-nums", TONE_TEXT[t])}>{fmtPct(v)}</span>
                    </span>
                    <span className="relative mt-1.5 block h-2 overflow-hidden rounded-full bg-surface-2">
                      <span className={cx("fill-grow absolute inset-y-0 left-0 rounded-full", TONE_BAR[t])} style={{ width: `${Math.min(100, v ?? 0)}%` }} />
                      <span className="absolute inset-y-0 w-[2px] bg-text/50" style={{ left: `${p.s!.target}%` }} />
                    </span>
                    <span className="mt-1 block text-[11.5px] text-muted">
                      {a.present}/{a.total} classes · target {p.s!.target}%
                    </span>
                  </span>
                  <ChevronDown size={18} className={cx("shrink-0 text-muted transition-transform", isOpen && "rotate-180")} />
                </button>
                {isOpen && (
                  <ul className="space-y-2 border-t border-card-edge/50 px-4 py-3">
                    {a.subjects.map((s) => {
                      const sv = pct(s.present, s.total);
                      const st = tone(sv, p.s!.target);
                      return (
                        <li key={s.key} className="flex items-center gap-3">
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13.5px] font-semibold">{s.name}</span>
                            <span className="relative mt-1 block h-1.5 overflow-hidden rounded-full bg-surface-2">
                              <span className={cx("fill-grow absolute inset-y-0 left-0 rounded-full", TONE_BAR[st])} style={{ width: `${Math.min(100, sv ?? 0)}%` }} />
                            </span>
                          </span>
                          <span className={cx("w-14 shrink-0 text-right text-[14px] font-extrabold tabular-nums", TONE_TEXT[st])}>{fmtPct(sv)}</span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            );
          })}
        </ol>
      </section>

      {subjects.length > 0 && (
        <section>
          <h2 className="mb-2 text-[12.5px] font-extrabold tracking-wide text-muted uppercase">Pick a subject</h2>
          <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-2 [scrollbar-width:none]">
            {subjects.map(([k, label]) => (
              <button key={k} onClick={() => setSubject(subject === k ? null : k)} aria-pressed={(subject ?? subjects[0][0]) === k} className="chip">
                {label}
              </button>
            ))}
          </div>
          {(() => {
            const k = subject ?? subjects[0][0];
            const rows = withAtt
              .map((p) => {
                const s = p.s!.attendance!.subjects.find((x) => subjectKey(x) === k);
                return s ? { p, s, v: pct(s.present, s.total) } : null;
              })
              .filter((x): x is NonNullable<typeof x> => !!x)
              .sort((a, b) => (b.v ?? 0) - (a.v ?? 0));
            return (
              <ul className="account-card space-y-2.5 rounded-3xl p-3.5">
                <li className="truncate text-[13px] font-bold text-muted">{rows[0]?.s.name}</li>
                {rows.map(({ p, s, v }) => {
                  const t = tone(v, p.s!.target);
                  return (
                    <li key={p.id} className="flex items-center gap-2.5">
                      <Avatar name={p.name} avatar={p.avatar} size={30} />
                      <span className="w-20 shrink-0 truncate text-[13.5px] font-semibold">{p.name.split(" ")[0]}</span>
                      <span className="relative h-2.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                        <span className={cx("fill-grow absolute inset-y-0 left-0 rounded-full", TONE_BAR[t])} style={{ width: `${Math.min(100, v ?? 0)}%` }} />
                      </span>
                      <span className={cx("w-14 shrink-0 text-right text-[13.5px] font-extrabold tabular-nums", TONE_TEXT[t])}>{fmtPct(v)}</span>
                      <span className="w-12 shrink-0 text-right text-[11px] text-muted tabular-nums">
                        {s.present}/{s.total}
                      </span>
                    </li>
                  );
                })}
              </ul>
            );
          })()}
        </section>
      )}
    </div>
  );
}
