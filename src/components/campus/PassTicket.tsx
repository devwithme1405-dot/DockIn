"use client";

import { ArrowRight, House, LogIn, LogOut, Sun } from "lucide-react";
import { cx } from "@/components/ui";
import { fmtTime, fromDateStr } from "@/lib/dates";
import { howLong } from "@/lib/campus/passStats";

const day = (s: string) => (s ? fromDateStr(s).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" }) : "");
const clock = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).toUpperCase() : "");
const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

export interface TicketData {
  kind: string;
  title: string;
  reason: string;
  fromDate: string;
  fromTime: string;
  toDate: string;
  toTime: string;
  status: string;
  tone: "wait" | "ok" | "live" | "off";
  outAt?: string;
  inAt?: string;
  /** Minutes really spent out. */
  out?: number | null;
  note?: string;
}

/** A pass, laid out like a boarding pass: when out, when back, and what the gate recorded. */
export function PassTicket({ p, onClick }: { p: TicketData; onClick?: () => void }) {
  const Body = onClick ? "button" : "div";
  const one = p.fromDate === p.toDate;
  const nights = Math.max(0, Math.round((Date.parse(p.toDate) - Date.parse(p.fromDate)) / 864e5));
  const span = one ? (p.fromTime && p.toTime ? howLong(Math.max(0, mins(p.toTime) - mins(p.fromTime))) : "") : `${nights} ${nights === 1 ? "night" : "nights"}`;
  const Icon = p.kind === "dayout" ? Sun : House;
  return (
    <Body type={onClick ? "button" : undefined} onClick={onClick} className={cx("cp-pass", p.kind === "dayout" ? "cp-pass-day" : "cp-pass-leave", p.tone === "off" && "cp-pass-off")}>
      <span className="flex items-center gap-2 px-4 pt-3.5">
        <Icon size={17} strokeWidth={2.4} className="shrink-0 text-[var(--pass)]" />
        <span className="min-w-0 flex-1 truncate text-[14.5px] font-bold">{p.title}</span>
        <span className={cx("cp-pass-tag", `cp-pass-${p.tone}`)}>{p.status}</span>
      </span>
      <span className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 pt-3 pb-3.5">
        <span className="min-w-0">
          <span className="cp-pass-time">{p.fromTime ? fmtTime(p.fromTime).toUpperCase() : "All day"}</span>
          <span className="block truncate text-[13.5px] text-muted">{day(p.fromDate)}</span>
        </span>
        <span className="flex flex-col items-center px-1 text-muted">
          <span className="text-[12.5px] font-semibold">{span}</span>
          <ArrowRight size={18} />
        </span>
        <span className="min-w-0 text-right">
          <span className="cp-pass-time">{p.toTime ? fmtTime(p.toTime).toUpperCase() : "All day"}</span>
          <span className="block truncate text-[13.5px] text-muted">{one ? "same day" : day(p.toDate)}</span>
        </span>
      </span>
      <span className="cp-pass-cut" aria-hidden />
      <span className="flex items-center gap-3 px-4 pt-3 pb-3.5 text-[14px]">
        <span className="min-w-0 flex-1 truncate font-semibold">{p.reason && p.reason !== "." ? p.reason : "No reason written"}</span>
        {p.outAt ? (
          <span className="flex shrink-0 items-center gap-2.5 text-[13px] text-muted tnum">
            <span className="inline-flex items-center gap-1">
              <LogOut size={14} aria-label="Out" /> {clock(p.outAt)}
            </span>
            {p.inAt && (
              <span className="inline-flex items-center gap-1">
                <LogIn size={14} aria-label="Back" /> {clock(p.inAt)}
              </span>
            )}
          </span>
        ) : (
          p.note && <span className="shrink-0 text-[13px] text-muted">{p.note}</span>
        )}
      </span>
      {!!p.out && one && <span className="sr-only">Out for {howLong(p.out)}</span>}
    </Body>
  );
}
