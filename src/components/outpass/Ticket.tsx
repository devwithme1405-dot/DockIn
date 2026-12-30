"use client";

import { DoorOpen, House, Sun } from "lucide-react";
import { PassTicket } from "@/components/campus/PassTicket";
import { dayShort } from "@/components/outpass/words";
import { cx } from "@/components/ui";
import { PassStatusChip, STATUS_LABEL } from "@/components/v3/passParts";
import { useCampus } from "@/lib/campus/flag";
import { fmtTime } from "@/lib/dates";
import type { PassRecord } from "@/lib/v3/store";

export function Ticket({ p, onClick }: { p: PassRecord; onClick?: () => void }) {
  const campus = useCampus();
  const Body = onClick ? "button" : "div";
  if (campus)
    return (
      <PassTicket
        onClick={onClick}
        p={{
          ...p,
          title: p.kind === "dayout" ? "Day out" : p.leaveType === "Leave" ? "Leave" : `${p.leaveType} leave`,
          status: p.status === "applied" ? "Waiting" : p.status === "saved" ? "Not sent" : STATUS_LABEL[p.status],
          tone: p.status === "approved" ? "ok" : p.status === "cancelled" || p.status === "rejected" ? "off" : "wait",
          note: p.sentByDockIn ? "Sent by DockIn" : p.proof ? "Mail attached" : undefined,
        }}
      />
    );
  return (
    <Body
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className="pass-ticket relative block w-full overflow-hidden rounded-2xl border-[1.5px] border-card-edge bg-card text-left shadow-[0_3px_0_var(--pbtn-lip)] transition active:scale-[0.99]"
    >
      <span
        aria-hidden
        className={cx(
          "absolute inset-y-0 left-0 w-1.5",
          p.status === "approved" ? "bg-safe" : p.status === "cancelled" || p.status === "rejected" ? "bg-danger" : p.status === "applied" ? "bg-warn" : "bg-line",
        )}
      />
      <div className="flex items-center gap-3 px-4 pt-3.5 pb-3">
        <span
          className={cx(
            "grid size-11 shrink-0 place-items-center rounded-xl text-white",
            p.kind === "dayout" ? "bg-[linear-gradient(135deg,#ffb347,#e8772e)]" : "bg-[linear-gradient(135deg,#3fb6a8,#227a8a)]",
          )}
        >
          {p.kind === "dayout" ? <Sun size={21} /> : <House size={21} />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-extrabold">{p.kind === "dayout" ? "Day Out Pass" : p.leaveType === "Leave" ? "Leave Out Pass" : `Leave · ${p.leaveType}`}</p>
          <p className="truncate text-[12.5px] text-muted">{p.reason}</p>
        </div>
      </div>
      <div className="mx-4 border-t-2 border-dashed border-line" />
      <div className="flex items-center gap-3 px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold tracking-[0.08em] text-muted uppercase">From</p>
          <p className="text-[13.5px] font-bold">{dayShort(p.fromDate)}</p>
          <p className="text-[12.5px] text-muted">{fmtTime(p.fromTime)}</p>
        </div>
        <DoorOpen size={18} className="text-muted" />
        <div className="min-w-0 flex-1 text-right">
          <p className="text-[11px] font-bold tracking-[0.08em] text-muted uppercase">To</p>
          <p className="text-[13.5px] font-bold">{dayShort(p.toDate)}</p>
          <p className="text-[12.5px] text-muted">{fmtTime(p.toTime)}</p>
        </div>
      </div>
      <div className="flex items-center justify-between border-t border-line bg-surface px-4 py-2">
        <PassStatusChip status={p.status} />
        <span className="text-[11.5px] text-muted">{p.sentByDockIn ? "sent by DockIn" : p.proof ? "with mail screenshot" : p.via === "assistant" ? "via DockBot" : "made in DockIn"}</span>
      </div>
    </Body>
  );
}
