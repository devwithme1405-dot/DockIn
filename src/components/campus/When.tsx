"use client";

import { CalendarDays } from "lucide-react";
import { cx } from "@/components/ui";
import { addDays, fromDateStr } from "@/lib/dates";
import { DAYOUT_END, PASS_START, type PassDraft } from "@/lib/outpass";
import { TimeBox } from "./TimeBox";

const short = (s: string) => fromDateStr(s).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });

/** When you go and when you are back: tap the day, type the time. */
export function When({ d, today, patch, ask }: { d: PassDraft; today: string; patch: (p: Partial<PassDraft>) => void; /** Bumped to put the cursor in the going-out time. */ ask: number }) {
  const leave = d.kind === "leave";
  const tomorrow = addDays(today, 1);
  const same = d.fromDate === d.toDate;
  const wrong =
    d.fromTime < PASS_START || d.fromTime > DAYOUT_END || d.toTime < PASS_START || d.toTime > DAYOUT_END
      ? "The gate is open for passes from 6 AM to 7 PM"
      : same && d.toTime <= d.fromTime
        ? "Back has to be after going out"
        : null;
  return (
    <section aria-label="When" className="space-y-2.5">
      {leave ? (
        <div className="grid grid-cols-2 gap-2.5">
          <DateButton value={d.fromDate} min={today} onPick={(v) => patch({ fromDate: v })} label="From date" className="cp-timebox">
            <span>
              <span className="block text-[13px] text-muted">Leaving</span>
              <span className="mt-0.5 block text-[17px] font-bold">{short(d.fromDate)}</span>
            </span>
          </DateButton>
          <DateButton value={d.toDate} min={d.fromDate} onPick={(v) => patch({ toDate: v })} label="To date" className="cp-timebox">
            <span>
              <span className="block text-[13px] text-muted">Coming back</span>
              <span className="mt-0.5 block text-[17px] font-bold">{short(d.toDate)}</span>
            </span>
          </DateButton>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Day">
          {[today, tomorrow].map((s) => (
            <button key={s} type="button" role="radio" aria-checked={d.fromDate === s} onClick={() => patch({ fromDate: s })} className={cx("cp-pick", d.fromDate === s && "cp-pick-on")}>
              {s === today ? "Today" : "Tomorrow"}
            </button>
          ))}
          <DateButton value={d.fromDate} min={today} onPick={(v) => patch({ fromDate: v })} label="Pick a date" className={cx("cp-pick", d.fromDate !== today && d.fromDate !== tomorrow && "cp-pick-on")}>
            {d.fromDate !== today && d.fromDate !== tomorrow ? (
              short(d.fromDate)
            ) : (
              <>
                <CalendarDays size={16} /> Date
              </>
            )}
          </DateButton>
        </div>
      )}
      <div className="grid grid-cols-2 gap-2.5">
        <TimeBox label="Going out" value={d.fromTime} onChange={(v) => patch({ fromTime: v })} focus={ask} />
        <TimeBox label="Back by" value={d.toTime} onChange={(v) => patch({ toTime: v })} />
      </div>
      {wrong && (
        <p role="alert" className="text-[14px] font-semibold text-danger">
          {wrong}
        </p>
      )}
    </section>
  );
}

/** The phone's own calendar, behind a button that shows the day in words. */
function DateButton({ value, min, onPick, label, className, children }: { value: string; min: string; onPick: (v: string) => void; label: string; className: string; children: React.ReactNode }) {
  return (
    <label className={cx(className, "relative cursor-pointer")}>
      {children}
      <input
        type="date"
        value={value}
        min={min}
        aria-label={label}
        onClick={(e) => {
          try {
            e.currentTarget.showPicker?.();
          } catch {
            /* the tap itself opens it */
          }
        }}
        onChange={(e) => e.target.value && e.target.value >= min && onPick(e.target.value)}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </label>
  );
}
