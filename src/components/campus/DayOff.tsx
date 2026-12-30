"use client";

import { ChevronRight } from "lucide-react";
import type { DayOff } from "@/lib/campus/dayoff";
import { addDays, fmtDay, WEEKDAYS_SHORT, weekdayOf } from "@/lib/dates";
import { Pic3D } from "./View";

/** Why there is no class today, as something nice to see instead of an empty list. */
export function DayOffCard({ off, tomorrow, onClick }: { off: DayOff | null; tomorrow?: string | null; onClick?: () => void }) {
  const pic = off?.pic ?? "sun";
  const body = (
    <>
      <span className="flex items-center gap-4">
        <Pic3D pic={pic} size={84} className="-my-1 -ml-1" />
        <span className="min-w-0 flex-1">
          <span className="block text-[20px] leading-tight font-bold tracking-[-0.02em]">{off ? off.title : "No classes today"}</span>
          <span className="mt-1 block text-[15px] leading-snug opacity-80">{off?.kind === "break" ? off.line : (tomorrow ?? off?.line ?? "A free day")}</span>
        </span>
        {onClick && <ChevronRight size={20} className="shrink-0 opacity-60" />}
      </span>
      {off?.kind === "break" && off.back && off.left ? <Countdown left={off.left} back={off.back} /> : null}
    </>
  );
  const cls = `cp-off cp-off-${pic} mx-5 mt-3 block w-[calc(100%-2.5rem)] text-left`;
  return onClick ? (
    <button type="button" className={cls} onClick={onClick}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** The last week of a break, a day at a time, up to the day classes begin. */
function Countdown({ left, back }: { left: number; back: string }) {
  if (left > 7)
    return (
      <span className="mt-3 block text-[15px] font-bold">
        {left} days left
      </span>
    );
  return (
    <span className="mt-3.5 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${left + 1}, minmax(0, 1fr))` }} aria-label={`${left} ${left === 1 ? "day" : "days"} left, classes start ${fmtDay(back)}`}>
      {Array.from({ length: left + 1 }, (_, i) => {
        const d = addDays(back, i - left);
        const last = i === left;
        return (
          <span key={d} className={last ? "cp-daybox cp-daybox-on" : "cp-daybox"}>
            <small>{i ? WEEKDAYS_SHORT[weekdayOf(d)] : "Today"}</small>
            <b>{Number(d.slice(8))}</b>
          </span>
        );
      })}
    </span>
  );
}
