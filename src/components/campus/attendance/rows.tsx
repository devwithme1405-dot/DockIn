"use client";

import { memo } from "react";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { Ring } from "@/components/campus/Ring";
import { Pic3D } from "@/components/campus/View";
import { pctText } from "@/components/campus/bits";
import { cx } from "@/components/ui";
import type { AttendanceState } from "@/lib/types";

export interface Row {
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

export const TEXT: Record<AttendanceState, string> = { none: "text-muted", safe: "text-safe", warn: "text-warn", danger: "text-danger" };

export function stateOf(present: number, total: number, target: number, skips: number, over: boolean): AttendanceState {
  if (!total) return "none";
  if ((present / total) * 100 + 1e-9 < target) return "danger";
  return !over && skips === 0 ? "warn" : "safe";
}

// ---------- one subject ----------

export const SubjectRow = memo(function SubjectRow({ r, target, open, camu, detail }: { r: Row; target: number; open?: (id: string) => void; camu: boolean; detail?: boolean }) {
  const pct = r.total ? (r.present / r.total) * 100 : null;
  const body = (
    <>
      <span className="flex items-center gap-4">
        <Ring pct={pct} target={target} tone={r.state} size={62} width={7}>
          <span className={cx("cp-num text-[15.5px]", TEXT[r.state])}>{pctText(pct, target)}</span>
        </Ring>
        <span className="min-w-0 flex-1">
          {detail && r.code && <span className="block text-[13px] font-semibold text-muted">{r.code}</span>}
          <span className="line-clamp-2 text-[16.5px] leading-tight font-bold [overflow-wrap:anywhere]">{r.name}</span>
          <span className={cx("mt-1 block text-[14.5px] leading-snug font-semibold", TEXT[r.state])}>{r.line}</span>
          {r.total > 0 && <span className="block text-[14px] text-muted tnum">{detail ? `${r.present} present, ${r.total - r.present} absent${!camu && r.cancelled ? `, ${r.cancelled} cancelled` : ""}` : `${r.present} of ${r.total}, missed ${r.total - r.present}`}</span>}
        </span>
        {open && <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden />}
      </span>
    </>
  );
  const cls = "ruled-row block w-full py-3.5 text-left [content-visibility:auto] [contain-intrinsic-size:auto_96px]";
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

export function Fact({ k, v, tone }: { k: string; v: string; tone?: string }) {
  return (
    <div className="flex flex-col-reverse rounded-3xl bg-card px-3.5 py-3">
      <dt className="text-[13px] text-muted">{k}</dt>
      <dd className={cx("cp-num pb-1 text-[23px]", tone)}>{v}</dd>
    </div>
  );
}

export function Empty({ camu, stale, name }: { camu: boolean; stale: boolean; name: string }) {
  return (
    <div className="mx-5 rounded-3xl bg-card px-5 py-5">
      {stale && <Pic3D pic="todo" size={64} className="mb-2" />}
      <p className="text-[17px] font-bold">{stale ? `No ${name} classes yet` : camu ? "MyCamu shows no subjects yet" : "No subjects yet"}</p>
      <p className="mt-1 text-[15px] text-muted">
        {stale ? "Your subjects show up after the first marked class." : camu ? "They appear here by themselves once your semester is up on MyCamu." : "Add your subjects and weekly classes in the timetable."}
      </p>
      {!camu && (
        <Link href="/attendance/timetable" className="btn-leather mt-4 inline-flex h-11 items-center rounded-full px-5 text-[15px]">
          Open timetable
        </Link>
      )}
    </div>
  );
}
