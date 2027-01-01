"use client";

import { BellRing, GraduationCap, type LucideIcon, NotebookPen } from "lucide-react";
import { ago, type Student, within } from "@/lib/adminApi";
import { Avatar, cx } from "../ui";
import { LiveDot, Tag } from "./parts";

export function Who({ u }: { u: Pick<Student, "name" | "username" | "avatar" | "banned" | "reports" | "branch" | "year" | "enrollment"> }) {
  const about = [u.branch, u.year ? `Year ${u.year}` : "", u.enrollment ? "" : "not confirmed"].filter(Boolean).join(", ");
  return (
    <span className="flex min-w-0 items-center gap-3">
      <Avatar name={u.name || u.username} avatar={u.avatar ?? undefined} size={40} />
      <span className="min-w-0">
        <span className="flex items-center gap-1.5">
          <b className="truncate">{u.name || u.username}</b>
          {u.banned ? <Tag tone="bad">Suspended</Tag> : u.reports > 0 && <Tag tone="warn">{u.reports} reported</Tag>}
        </span>
        <span className="block truncate text-[13.5px] text-muted">
          {u.username}
          {about && ` · ${about}`}
        </span>
      </span>
    </span>
  );
}

export function Seen({ iso }: { iso: string | null }) {
  return within(iso, 5) ? (
    <span className="inline-flex items-center gap-2 font-semibold">
      <LiveDot /> Here now
    </span>
  ) : (
    <span className={cx(!within(iso, 7 * 24 * 60) && "text-muted")}>{iso ? ago(iso) : "never opened"}</span>
  );
}

const SET: [keyof Pick<Student, "camu" | "push" | "lms">, string, LucideIcon][] = [
  ["camu", "MyCamu", GraduationCap],
  ["push", "Notifications", BellRing],
  ["lms", "LMS", NotebookPen],
];
/** What is connected: a mark each, faint when it is not. */
export function SetUp({ u }: { u: Pick<Student, "camu" | "push" | "lms"> }) {
  return (
    <span className="inline-flex gap-1.5">
      {SET.map(([k, name, Icon]) => (
        <span key={k} role="img" title={`${name}: ${u[k] ? "yes" : "no"}`} aria-label={`${name}: ${u[k] ? "yes" : "no"}`} className={cx("grid size-7 place-items-center rounded-lg", u[k] ? "bg-accent-soft text-accent" : "text-muted opacity-35")}>
          <Icon size={16} />
        </span>
      ))}
    </span>
  );
}

export const riskTone = (score: number) => (score >= 50 ? "bad" : score >= 25 ? "warn" : undefined);
export const Risk = ({ score }: { score: number }) => (score >= 25 ? <Tag tone={riskTone(score)}>Risk {score}</Tag> : null);
