"use client";

import type { CSSProperties } from "react";
import { Check, Clock } from "lucide-react";
import { Empty, type Person } from "@/components/compare/parts";
import { Avatar, cx } from "@/components/ui";
import { fmtDay, toDateStr } from "@/lib/dates";

// ---------------------------------------------------------------------------
// Tasks

export function TasksTab({ people }: { people: Person[] }) {
  const today = toDateStr();
  const withTasks = people.filter((p) => p.s?.tasks);
  const byOrigin = new Map<string, { title: string; due: string | null; who: { p: Person; done: boolean }[] }>();
  for (const p of withTasks)
    for (const t of p.s!.tasks!.shared) {
      const row = byOrigin.get(t.origin) ?? { title: t.title, due: t.due, who: [] };
      row.who.push({ p, done: t.done });
      byOrigin.set(t.origin, row);
    }
  const shared = [...byOrigin.values()]
    .filter((r) => r.who.length > 1 || !r.who[0].p.me)
    .sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999"));

  if (!withTasks.length) return <Empty>No tasks shared yet. Turn on “Tasks &amp; deadlines” above — friends who do the same show up here.</Empty>;
  const ranked = [...withTasks].sort((a, b) => b.s!.tasks!.overdue - a.s!.tasks!.overdue || b.s!.tasks!.pending - a.s!.tasks!.pending);

  return (
    <div className="space-y-4">
      {shared.length > 0 && (
        <section>
          <h2 className="mb-2 text-[12.5px] font-extrabold tracking-wide text-muted uppercase">Shared tasks · who&apos;s finished</h2>
          <ul className="space-y-2">
            {shared.map((r, i) => {
              const done = r.who.filter((w) => w.done).length;
              const late = r.due && r.due < today;
              return (
                <li key={i} className="account-card anim-pop rounded-3xl p-3.5" style={{ "--d": `${Math.min(i, 6) * 40}ms` } as CSSProperties}>
                  <div className="flex items-start gap-2">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-bold">{r.title}</span>
                      <span className={cx("block text-[12px] font-semibold", late ? "text-danger" : "text-muted")}>{r.due ? `Due ${fmtDay(r.due)}` : "No due date"}</span>
                    </span>
                    <span className="shrink-0 rounded-full bg-safe-soft px-2.5 py-1 text-[12px] font-extrabold text-safe">
                      {done}/{r.who.length} done
                    </span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {r.who.map(({ p, done: d }) => (
                      <span
                        key={p.id}
                        className={cx(
                          "flex items-center gap-1.5 rounded-full py-1 pr-2.5 pl-1 text-[12.5px] font-bold",
                          d ? "bg-safe-soft text-safe" : late ? "bg-danger-soft text-danger" : "bg-surface-2 text-muted",
                        )}
                      >
                        <Avatar name={p.name} avatar={p.avatar} size={20} />
                        {p.name.split(" ")[0]}
                        {d ? <Check size={13} strokeWidth={3} /> : <Clock size={12} />}
                      </span>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section>
        <h2 className="mb-2 text-[12.5px] font-extrabold tracking-wide text-muted uppercase">How much work everyone has left</h2>
        <ul className="space-y-2">
          {ranked.map((p, i) => {
            const t = p.s!.tasks!;
            return (
              <li key={p.id} className={cx("account-card anim-pop rounded-3xl p-3", p.me && "ring-2 ring-[#d9772b]/50")} style={{ "--d": `${i * 40}ms` } as CSSProperties}>
                <div className="flex items-center gap-3">
                  <Avatar name={p.name} avatar={p.avatar} size={40} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-bold">{p.name}</span>
                    <span className="block truncate text-[12px] text-muted">
                      {t.next ? `Next: ${t.next.title} · ${fmtDay(t.next.due)}` : t.pending ? "Nothing with a date" : "All clear 🎉"}
                    </span>
                  </span>
                </div>
                <div className="mt-2.5 grid grid-cols-4 gap-1.5 text-center">
                  {(
                    [
                      [t.overdue, "Overdue", t.overdue ? "text-danger" : ""],
                      [t.dueThisWeek, "This week", ""],
                      [t.lmsPending, "LMS left", t.lmsPending ? "text-warn" : ""],
                      [t.doneThisWeek, "Done (7d)", "text-safe"],
                    ] as const
                  ).map(([n, label, ink]) => (
                    <span key={label} className="rounded-2xl bg-surface-2/70 py-1.5">
                      <span className={cx("block text-[17px] font-extrabold tabular-nums", ink)}>{n}</span>
                      <span className="block text-[10.5px] font-semibold text-muted">{label}</span>
                    </span>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
