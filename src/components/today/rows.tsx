"use client";

import { useState } from "react";
import { Check, ChevronRight, Minus, X } from "lucide-react";
import Link from "next/link";
import { BookTile, PaperCheck } from "@/components/Paper";
import { clock } from "@/components/today/cards";
import { cx, useToast } from "@/components/ui";
import type { ViewSession } from "@/lib/college";
import { setSessionStatus, setTaskDone } from "@/lib/repo";
import { bucketOf, dueLabel } from "@/lib/tasks";
import type { Session, SessionStatus, Subject, Task } from "@/lib/types";

// ---------- schedule timeline ----------

export function ScheduleRow({
  session,
  subject,
  camu,
  live,
  past,
}: {
  session: ViewSession;
  subject: Subject | undefined;
  camu: boolean;
  live: boolean;
  past: boolean;
}) {
  const name = subject?.name ?? "Class";
  return (
    <li className="relative mb-3 last:mb-0">
      {/* the dot on the line */}
      <span
        className={cx(
          "absolute top-6 -left-[26px] size-3 rounded-full border-2 border-card",
          live ? "bg-orange shadow-[0_0_0_3px_rgb(242_135_31/0.3)]" : past ? "bg-accent" : "bg-card-edge",
        )}
        aria-hidden
      />
      <div className={cx("lift flex items-center gap-3 rounded-2xl p-2.5", live && "bg-accent-soft")}>
        <BookTile size={44} />
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-[14.5px] leading-snug font-bold [overflow-wrap:anywhere]">
            {name}
            {session.kind === "practical" && (
              <span className="ml-1.5 inline-block rounded-md bg-accent-soft px-1.5 py-0.5 align-middle text-[9.5px] font-extrabold tracking-[0.08em] text-accent">
                LAB
              </span>
            )}
          </p>
          <p className="mt-0.5 text-[12.5px] font-semibold text-muted tnum">
            {clock(session.start)} – {clock(session.end)}
            {live && <span className="ml-1.5 font-extrabold text-accent">· Now</span>}
          </p>
          {!camu && <MarkRow session={session} name={subject?.code || name} />}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          {session.room && (
            <span className="rounded-full border-[1.5px] border-card-edge bg-card px-2.5 py-1 text-[11.5px] font-bold text-muted tnum">
              {session.room}
            </span>
          )}
          {camu &&
            (session.status === "present" ? (
              <span className="stamp text-safe">Present</span>
            ) : session.status === "absent" ? (
              <span className="stamp text-danger">Absent</span>
            ) : past ? (
              <span className="text-[10.5px] font-semibold text-muted">Not marked</span>
            ) : null)}
        </div>
      </div>
    </li>
  );
}

const ACTIONS: { status: SessionStatus; label: string; icon: typeof Check; on: string }[] = [
  { status: "present", label: "Present", icon: Check, on: "bg-safe text-white border-safe" },
  { status: "absent", label: "Absent", icon: X, on: "bg-danger text-white border-danger" },
  { status: "cancelled", label: "Cancelled", icon: Minus, on: "bg-text text-bg border-text" },
];

function MarkRow({ session, name }: { session: Session; name: string }) {
  const toast = useToast();
  async function mark(next: SessionStatus) {
    const prev = session.status;
    const status = prev === next ? "unmarked" : next;
    await setSessionStatus(session.id, status);
    toast.show(
      status === "unmarked" ? "Cleared" : `${name}: ${status === "cancelled" ? "class cancelled" : `marked ${status}`}`,
      () => setSessionStatus(session.id, prev),
    );
  }
  return (
    <div className="mt-2 flex gap-1.5" role="group" aria-label={`Mark ${name}`}>
      {ACTIONS.map(({ status, label, icon: Icon, on }) => {
        const selected = session.status === status;
        return (
          <button
            key={status}
            onClick={(e) => {
              e.preventDefault();
              void mark(status);
            }}
            aria-pressed={selected}
            aria-label={label}
            className={cx(
              "grid size-8 place-items-center rounded-lg border-[1.5px] shadow-[0_1.5px_0_var(--pbtn-lip)] transition active:translate-y-[1.5px] active:shadow-none",
              selected ? on : "border-card-edge bg-card text-muted",
            )}
          >
            <Icon size={15} strokeWidth={2.75} />
          </button>
        );
      })}
    </div>
  );
}

// ---------- tasks ----------

export function TaskLine({ task, today }: { task: Task; today: string }) {
  const toast = useToast();
  const [ticked, setTicked] = useState(false);
  const done = task.done || ticked;
  const bucket = bucketOf(task, today);
  const due = task.done
    ? { text: "Done", tone: "text-safe" }
    : bucket === "overdue"
      ? { text: "Overdue", tone: "text-danger" }
      : bucket === "today"
        ? { text: "Due Today", tone: "text-orange" }
        : bucket === "tomorrow"
          ? { text: "Due Tomorrow", tone: "text-accent" }
          : { text: dueLabel(task, today), tone: "text-muted" };

  function tick() {
    // Tapping a done one brings it back; tapping an open one marks it done after
    // a beat, so the strike-through is seen before it settles.
    if (task.done) {
      void setTaskDone(task.id, false);
      return;
    }
    if (ticked) return;
    setTicked(true);
    setTimeout(() => {
      void setTaskDone(task.id, true);
      toast.show(`Done: ${task.title}`, () => void setTaskDone(task.id, false));
    }, 450);
  }

  return (
    <li className="ruled-row">
      <Link href="/tasks" className="flex items-center gap-2.5 py-3 pr-3 pl-3">
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            tick();
          }}
          aria-label={`Mark "${task.title}" done`}
          className="shrink-0"
        >
          <PaperCheck checked={done} />
        </button>
        <span className="min-w-0 flex-1">
          <span className={cx("block truncate text-[14px] font-bold", done && "text-muted line-through")}>{task.title}</span>
          <span className={cx("block text-[12px] font-semibold", due.tone)}>{due.text}</span>
        </span>
        <ChevronRight size={16} className="shrink-0 text-muted" />
      </Link>
    </li>
  );
}
