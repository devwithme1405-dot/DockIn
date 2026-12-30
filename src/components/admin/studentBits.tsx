"use client";

import { Flag, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/admin/parts";
import { Avatar, cx } from "@/components/ui";
import { ago, type Student, within } from "@/lib/adminApi";

export function Who({ u }: { u: Pick<Student, "name" | "username" | "avatar" | "banned" | "reports" | "branch" | "year" | "enrollment"> }) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <Avatar name={u.name || u.username} avatar={u.avatar ?? undefined} size={36} />
      <span className="min-w-0">
        <span className="flex items-center gap-1.5">
          <span className="truncate font-semibold">{u.name || u.username}</span>
          {u.banned && <Badge tone="bad">Suspended</Badge>}
          {u.reports > 0 && !u.banned && (
            <Badge tone="warn">
              <Flag size={10} /> {u.reports}
            </Badge>
          )}
        </span>
        <span className="block truncate text-[12px] text-muted">
          @{u.username}
          {u.enrollment ? ` · ${u.enrollment}` : ""}
          {u.branch ? ` · ${u.branch}` : ""}
          {u.year ? ` · Y${u.year}` : ""}
        </span>
      </span>
    </span>
  );
}

export function Seen({ iso }: { iso: string | null }) {
  const fresh = within(iso, 5);
  const old = !within(iso, 7 * 24 * 60);
  return (
    <span className={cx("inline-flex items-center gap-1.5 text-[12.5px]", old ? "text-muted" : "")}>
      <span className={cx("size-2 rounded-full", fresh ? "bg-safe" : old ? "bg-line" : "bg-warn")} />
      {fresh ? "Online" : ago(iso)}
    </span>
  );
}

export function SetupDots({ u }: { u: Pick<Student, "camu" | "push" | "lms"> }) {
  const dot = (on: boolean | null, label: string) => (
    <span title={`${label}: ${on ? "yes" : "no"}`} className={cx("rounded-md px-1.5 py-0.5 text-[10.5px] font-bold", on ? "bg-safe-soft text-safe" : "bg-surface-2 text-muted line-through")}>
      {label}
    </span>
  );
  return (
    <span className="inline-flex gap-1">
      {dot(u.camu, "Camu")}
      {dot(u.push, "Push")}
      {dot(u.lms, "LMS")}
    </span>
  );
}

export function RiskPill({ score }: { score: number }) {
  if (score < 25) return <span className="text-[12px] text-muted">—</span>;
  return (
    <span className={cx("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums", score >= 50 ? "bg-danger-soft text-danger" : "bg-warn-soft text-warn")}>
      <ShieldAlert size={11} /> {score}
    </span>
  );
}
