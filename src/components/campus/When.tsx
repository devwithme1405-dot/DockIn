"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarDays, Minus, Plus } from "lucide-react";
import { cx } from "@/components/ui";
import { addDays, fmtTime, fromDateStr } from "@/lib/dates";
import { DAYOUT_END, PASS_START, type PassDraft } from "@/lib/outpass";

const pad = (n: number) => String(n).padStart(2, "0");
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const toHM = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const OPEN = toMin(PASS_START);
const SHUT = toMin(DAYOUT_END);
const HOURS = Array.from({ length: SHUT / 60 - OPEN / 60 + 1 }, (_, i) => OPEN / 60 + i);
const hour = (h: number) => `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;
const short = (s: string) => fromDateStr(s).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });

type Which = "from" | "to";

/**
 * When you go and when you are back, without the phone's clock dial: tap the
 * time, tap the hour, tap the minutes. Only what MyCamu takes can be tapped
 * (6 AM to 7 PM, back after out).
 */
export function When({ d, today, patch, ask }: { d: PassDraft; today: string; patch: (p: Partial<PassDraft>) => void; /** Bumped to open the going-out time. */ ask: number }) {
  const [open, setOpen] = useState<Which | null>(null);
  const [asked, setAsked] = useState(ask);
  if (ask !== asked) {
    setAsked(ask);
    setOpen("from");
  }
  const leave = d.kind === "leave";
  const days = Array.from({ length: 6 }, (_, i) => addDays(today, i));
  const toggle = (w: Which) => setOpen((o) => (o === w ? null : w));
  const time = (w: Which) => (
    <button type="button" onClick={() => toggle(w)} aria-expanded={open === w} aria-label={`${w === "from" ? "Going out" : "Back by"}, ${fmtTime(w === "from" ? d.fromTime : d.toTime)}. Change`} className={cx("cp-when", open === w && "cp-when-on")}>
      <span className="block text-[13px] text-muted">{w === "from" ? "Going out" : "Back by"}</span>
      <span className="cp-num block pt-1.5 text-[23px]">{fmtTime(w === "from" ? d.fromTime : d.toTime).toUpperCase()}</span>
    </button>
  );
  return (
    <section aria-label="When" className="space-y-3">
      {!leave ? (
        <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-0.5 [scrollbar-width:none]" role="radiogroup" aria-label="Day">
          {(days.includes(d.fromDate) ? days : [d.fromDate, ...days]).map((s) => (
            <button key={s} type="button" role="radio" aria-checked={d.fromDate === s} onClick={() => patch({ fromDate: s })} className={cx("cp-pick", d.fromDate === s && "cp-pick-on")}>
              {s === today ? "Today" : s === addDays(today, 1) ? "Tomorrow" : short(s)}
            </button>
          ))}
          <DateButton value={d.fromDate} min={today} onPick={(v) => patch({ fromDate: v })} label="Pick a date" className="cp-pick">
            <CalendarDays size={16} /> Other
          </DateButton>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <DateButton value={d.fromDate} min={today} onPick={(v) => patch({ fromDate: v })} label="From date" className="cp-when">
            <span className="block text-[13px] text-muted">Leaving</span>
            <span className="block pt-0.5 text-[17px] font-bold">{short(d.fromDate)}</span>
          </DateButton>
          <DateButton value={d.toDate} min={d.fromDate} onPick={(v) => patch({ toDate: v })} label="To date" className="cp-when">
            <span className="block text-[13px] text-muted">Coming back</span>
            <span className="block pt-0.5 text-[17px] font-bold">{short(d.toDate)}</span>
          </DateButton>
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        {time("from")}
        {time("to")}
      </div>
      {open && <Pick key={open} which={open} d={d} today={today} patch={patch} onDone={() => setOpen(null)} />}
    </section>
  );
}

function Pick({ which, d, today, patch, onDone }: { which: Which; d: PassDraft; today: string; patch: (p: Partial<PassDraft>) => void; onDone: () => void }) {
  const grid = useRef<HTMLDivElement>(null);
  // The buttons at the bottom would cover it.
  useEffect(() => {
    // Braces matter: newer Chrome returns a promise here, which React would take for a cleanup.
    grid.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, []);
  const cur = toMin(which === "from" ? d.fromTime : d.toTime);
  const same = d.fromDate === d.toDate;
  const now = new Date();
  // Earliest and latest this end can be, to the minute.
  const lo = which === "to" && same ? toMin(d.fromTime) + 5 : which === "from" && d.fromDate === today ? Math.max(OPEN, now.getHours() * 60 + now.getMinutes()) : OPEN;
  const hi = which === "from" ? SHUT - 10 : SHUT;
  const set = (m: number) => {
    const v = Math.min(hi, Math.max(Math.min(lo, hi), m));
    if (which === "to") return patch({ toTime: toHM(v) });
    // Going out later than you are back: move back to the end of the day.
    patch(same && v >= toMin(d.toTime) ? { fromTime: toHM(v), toTime: DAYOUT_END } : { fromTime: toHM(v) });
  };
  const h = Math.floor(cur / 60);
  const mm = cur % 60;
  return (
    <div ref={grid} className="ask-in rounded-3xl bg-card p-3.5" role="group" aria-label={which === "from" ? "Going out time" : "Back by time"}>
      <div className="grid grid-cols-5 gap-1.5">
        {HOURS.map((x) => {
          const off = x * 60 + 59 < lo || x * 60 > hi;
          return (
            <button key={x} type="button" disabled={off} aria-pressed={h === x} onClick={() => set(x * 60 + (x * 60 + mm > hi ? 0 : mm))} className={cx("cp-hour", h === x && "cp-pick-on")}>
              {hour(x)}
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex items-center gap-1.5">
        {[0, 15, 30, 45].map((x) => (
          <button key={x} type="button" disabled={h * 60 + x < lo || h * 60 + x > hi} aria-pressed={mm === x} onClick={() => set(h * 60 + x)} className={cx("cp-hour min-w-0 flex-1", mm === x && "cp-pick-on")}>
            :{pad(x)}
          </button>
        ))}
        <button type="button" aria-label="5 minutes earlier" disabled={cur - 5 < lo} onClick={() => set(cur - 5)} className="cp-hour w-11 shrink-0">
          <Minus size={16} className="mx-auto" />
        </button>
        <button type="button" aria-label="5 minutes later" disabled={cur + 5 > hi} onClick={() => set(cur + 5)} className="cp-hour w-11 shrink-0">
          <Plus size={16} className="mx-auto" />
        </button>
      </div>
      <button type="button" onClick={onDone} className="btn-leather mt-3 h-11 w-full rounded-full text-[15px]">
        Set {fmtTime(toHM(cur)).toUpperCase()}
      </button>
    </div>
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
