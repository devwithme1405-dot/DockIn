"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useFlip } from "@/lib/flip";
import { HeroHeader, PageHeader } from "@/components/PageHeader";
import { ConnectLms, timeAgo } from "@/components/College";
import { syncCollege, useCollege } from "@/lib/college";
import { TasksSkeleton } from "@/components/Skeleton";
import { ShareTask } from "@/components/ShareTask";
import { ArrowUp, CalendarClock, ClipboardCheck, GraduationCap, MapPin, Plus, RefreshCw, Share2 } from "lucide-react";
import { useReactions, useShareState, useShares, useSubjects, useTasks } from "@/lib/hooks";
import { pullSocial } from "@/lib/social";
import { useAuth } from "@/lib/auth";
import { isCloudConfigured } from "@/lib/supabase";
import { addTask } from "@/lib/repo";
import { FRIENDS } from "@/lib/features";
import { isPreview } from "@/lib/v3/flags";
import { TAB_SHOWN } from "@/lib/tabs";
import {
  BUCKET_LABEL,
  KIND_BY_ID,
  bucketOf,
  compareTasks,
  countdownText,
  daysBetween,
  groupPending,
  parseQuick,
  subtaskProgress,
} from "@/lib/tasks";
import { fmtDay, fmtTime, toDateStr } from "@/lib/dates";
import type { Task } from "@/lib/types";
import { EmptyState, Sheet, SubjectTile, cx, useToast } from "@/components/ui";
import { TaskForm, TaskRow, KIND_ICON } from "@/components/TaskParts";
import { ShareRow } from "@/components/ShareParts";
import { TaskHistory } from "@/components/TaskHistory";
import { useCampus } from "@/lib/campus/flag";
import { DeskHead } from "@/components/campus/Desk";

type Tab = "todo" | "exams" | "done";

export default function TasksPage() {
  const campus = useCampus();
  const tasks = useTasks();
  const subjects = useSubjects();
  const toast = useToast();
  const today = toDateStr();
  const [tab, setTab] = useState<Tab>("todo");
  const [quick, setQuick] = useState("");
  const [sharing, setSharing] = useState<{ task: Task; mode: "new" | "send" | "update" } | null>(null);
  const [adding, setAdding] = useState(() =>
    typeof window !== "undefined" && new URLSearchParams(window.location.search).get("new") === "1",
  );
  const [editing, setEditing] = useState<Task | null>(null);

  // Today's "Add Task" opens the add sheet straight away. Tabs stay mounted, so
  // the ?new=1 is read whenever Tasks is shown, not only the first time.
  useEffect(() => {
    const strip = () => {
      const u = new URL(window.location.href);
      if (u.searchParams.get("new") !== "1") return false;
      u.searchParams.delete("new");
      window.history.replaceState(window.history.state, "", u.pathname + u.search);
      return true;
    };
    if (isPreview()) strip();
    const onShow = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== "/tasks" || !isPreview()) return;
      if (strip()) setAdding(true);
    };
    window.addEventListener(TAB_SHOWN, onShow);
    return () => window.removeEventListener(TAB_SHOWN, onShow);
  }, []);
  // Ticked a moment ago: kept in place so the list does not jump under a finger.
  const [justDone, setJustDone] = useState<ReadonlySet<string>>(() => new Set());

  const { session } = useAuth();
  const me = session?.user.id ?? null;
  const shares = useShares();
  const shareStates = useShareState();
  const reactions = useReactions();

  useEffect(() => {
    if (!FRIENDS || !isCloudConfigured || !me) return;
    void Promise.resolve().then(() => pullSocial().catch(() => {}));
  }, [me]);

  /** Shared with you and still open, soonest first. */
  const sharedOpen = useMemo(() => {
    if (!FRIENDS) return [];
    const st = shareStates;
    return (shares ?? [])
      .filter((s) => !st?.get(s.id)?.hidden && !st?.get(s.id)?.done)
      .sort((a, b) => (a.dueDate ?? "9999-99-99").localeCompare(b.dueDate ?? "9999-99-99") || b.createdAt - a.createdAt);
  }, [shares, shareStates]);

  const subjectById = useMemo(() => new Map((subjects ?? []).map((s) => [s.id, s])), [subjects]);
  const list = useMemo(() => tasks ?? [], [tasks]);

  const stats = useMemo(() => {
    const pending = list.filter((t) => !t.done);
    return {
      overdue: pending.filter((t) => bucketOf(t, today) === "overdue").length,
      today: pending.filter((t) => bucketOf(t, today) === "today").length,
      due: pending.filter((t) => t.dueDate).length,
      pending: pending.length,
    };
  }, [list, today]);

  const exams = useMemo(
    () => list.filter((t) => t.kind === "exam" && !t.done).sort(compareTasks),
    [list],
  );
  const upcomingExams = exams.filter((t) => !t.dueDate || t.dueDate >= today);
  const pastExams = exams.filter((t) => t.dueDate && t.dueDate < today);
  const nextExam = upcomingExams.find((t) => t.dueDate);

  // Assignments DockIn pulled from the LMS get their own section, so "what is
  // due on the LMS" is answerable at a glance; the rest group by when as before.
  const lmsPending = useMemo(
    () =>
      list
        .filter((t) => t.source === "lms" && !t.done)
        .sort((a, b) => (a.dueDate ?? "9999-99-99").localeCompare(b.dueDate ?? "9999-99-99")),
    [list],
  );
  const groups = useMemo(
    () => groupPending(list.filter((t) => t.source !== "lms"), today, justDone),
    [list, today, justDone],
  );
  // Ticking a task off (or back on) moves it; it glides there instead of jumping.
  const listBox = useRef<HTMLDivElement>(null);
  useFlip(listBox, `${tab}|${groups.map((g) => g.bucket + ":" + g.items.map((t) => t.id + (t.done ? "+" : "")).join(",")).join("|")}`);
  const doneList = useMemo(
    () => list.filter((t) => t.done).sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0)),
    [list],
  );

  const preview = quick.trim() ? parseQuick(quick, subjects ?? [], today) : null;

  async function submitQuick() {
    if (!preview || !preview.title) return;
    const t = await addTask(preview);
    setQuick("");
    toast.show(`Added: ${t.title}`, async () => {
      const { deleteTask } = await import("@/lib/repo");
      await deleteTask(t.id);
    });
  }

  if (!tasks || !subjects)
    return (
      <>
        <PageHeader title="Tasks" />
        <div className="h-4" />
        <TasksSkeleton />
      </>
    );

  const open = (t: Task) => setEditing(t);

  const body = (
    <>
      <LmsLine />

      {/* One surface. Three coloured panels made these look like three separate
          things; they are three readings of the same list, and the numbers
          themselves carry the colour that means something. */}
      <section
        className="mx-5 grid grid-cols-3 divide-x divide-line overflow-hidden rounded-2xl lift"
        aria-label="Summary"
      >
        <Stat label="Overdue" value={stats.overdue} ink={stats.overdue ? "text-danger" : undefined} />
        <Stat label="Due today" value={stats.today} ink={stats.today ? "text-orange" : undefined} />
        <Stat label="Total due" value={stats.due} />
      </section>

      {nextExam && nextExam.dueDate && (
        <button
          onClick={() => setTab("exams")}
          className="mx-5 mt-3 flex w-[calc(100%-2.5rem)] items-center gap-3 rounded-2xl bg-rose-soft px-4 py-3 text-left"
        >
          <GraduationCap size={20} className="shrink-0 text-rose" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-semibold">{nextExam.title}</span>
            <span className="text-[13px] text-muted">
              {countdownText(daysBetween(today, nextExam.dueDate))}
              {daysBetween(today, nextExam.dueDate) > 1 ? " to go" : ""} · {fmtDay(nextExam.dueDate)}
            </span>
          </span>
        </button>
      )}

      <div className="mt-4 px-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitQuick();
          }}
          className="flex items-center gap-2 rounded-2xl bg-surface px-3 shadow-[0_0_0_1px_var(--line)] focus-within:shadow-[0_0_0_2px_var(--accent)]"
        >
          <input
            value={quick}
            onChange={(e) => setQuick(e.target.value)}
            placeholder="Quick add: DSA quiz monday"
            aria-label="Quick add a task"
            enterKeyHint="done"
            className="h-12 min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted"
          />
          <button
            type="submit"
            aria-label="Add the task you typed"
            disabled={!preview?.title}
            className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent text-on-accent transition disabled:opacity-35"
          >
            <ArrowUp size={18} />
          </button>
        </form>
        {preview && preview.title && (
          <div className="mt-2 flex flex-wrap gap-1.5 text-[12px]" aria-live="polite">
            <span className={cx("rounded-full px-2.5 py-1 font-medium", KIND_BY_ID[preview.kind].tint, KIND_BY_ID[preview.kind].ink)}>
              {KIND_BY_ID[preview.kind].label}
            </span>
            {preview.subjectId && (
              <span className="rounded-full bg-surface-2 px-2.5 py-1 font-medium">
                {subjectById.get(preview.subjectId)?.code}
              </span>
            )}
            <span className="rounded-full bg-surface-2 px-2.5 py-1 font-medium">
              {preview.dueDate ? fmtDay(preview.dueDate) : "No date"}
            </span>
            {preview.priority === "high" && (
              <span className="rounded-full bg-danger-soft px-2.5 py-1 font-medium text-danger">High priority</span>
            )}
          </div>
        )}
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2.5 px-5" role="tablist">
        {([
          ["todo", "To do", stats.pending + sharedOpen.length],
          ["exams", "Exams", exams.length],
          ["done", "History", doneList.length],
        ] as [Tab, string, number][]).map(([id, label, n]) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cx(
              "h-11 rounded-full text-[14px]",
              tab === id ? "btn-leather" : "btn-paper",
            )}
          >
            {label} <span className="tabular-nums opacity-70">{n}</span>
          </button>
        ))}
      </div>

      {/* Room under the last task so the + button never sits on top of it. */}
      <div ref={listBox} className="mt-4 pb-28">
        {tab === "todo" && lmsPending.length > 0 && (
          <section className="mb-5 px-5">
            <h2 className="mb-1.5 flex items-center gap-2 text-[13px] font-semibold text-accent">
              <GraduationCap size={14} /> From your LMS
              <span className="font-normal tabular-nums">{lmsPending.length}</span>
            </h2>
            <ul className="divide-y divide-line overflow-hidden rounded-2xl lift">
              {lmsPending.map((t) => (
                <TaskRow
                  key={t.id}
                  task={t}
                  today={today}
                  subject={t.subjectId ? subjectById.get(t.subjectId) : undefined}
                  onOpen={() => open(t)}
                  onDone={(id) => setJustDone((cur) => new Set(cur).add(id))}
                />
              ))}
            </ul>
          </section>
        )}

        {tab === "todo" && (
          <>
            {sharedOpen.length > 0 && (
              <section className="mb-5 px-5">
                <h2 className="mb-1.5 flex items-center gap-2 text-[13px] font-semibold text-muted">
                  <Share2 size={14} /> Shared with you
                  <span className="font-normal tabular-nums">{sharedOpen.length}</span>
                </h2>
                <div className="divide-y divide-line overflow-hidden rounded-2xl lift">
                  {sharedOpen.map((s) => (
                    <ShareRow
                      key={s.id}
                      share={s}
                      state={shareStates?.get(s.id)}
                      mine={s.author === me}
                      reactions={reactions?.get(s.id) ?? []}
                      me={me}
                    />
                  ))}
                </div>
              </section>
            )}
          </>
        )}

        {tab === "todo" &&
          (groups.length === 0 ? (
            sharedOpen.length === 0 && lmsPending.length === 0 ? (
              <EmptyState title="All clear" body="Add an assignment, quiz or project and DockIn will keep track." />
            ) : null
          ) : (
            <div className="space-y-5 px-5">
              {groups.map((g) => (
                <section key={g.bucket}>
                  <h2
                    className={cx(
                      "mb-1.5 flex items-center gap-2 text-[13px] font-semibold",
                      g.bucket === "overdue" ? "text-danger" : "text-muted",
                    )}
                  >
                    {BUCKET_LABEL[g.bucket]}
                    <span className="font-normal tabular-nums">{g.items.length}</span>
                  </h2>
                  <ul className="divide-y divide-line overflow-hidden rounded-2xl lift">
                    {g.items.map((t) => (
                      <TaskRow
                        key={t.id}
                        task={t}
                        today={today}
                        subject={t.subjectId ? subjectById.get(t.subjectId) : undefined}
                        onOpen={() => open(t)}
                        onDone={(id) => setJustDone((cur) => new Set(cur).add(id))}
                      />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          ))}

        {tab === "exams" &&
          (exams.length === 0 ? (
            <EmptyState
              title="No exams added"
              body="Add an exam with its date and syllabus topics to get a countdown."
            />
          ) : (
            <div className="space-y-3 px-5">
              {upcomingExams.map((t) => (
                <ExamCard key={t.id} task={t} today={today} subject={t.subjectId ? subjectById.get(t.subjectId) : undefined} onOpen={() => open(t)} />
              ))}
              {pastExams.length > 0 && (
                <>
                  <h2 className="pt-2 text-[13px] font-semibold text-muted">Past, not marked done</h2>
                  {pastExams.map((t) => (
                    <ExamCard key={t.id} task={t} today={today} subject={t.subjectId ? subjectById.get(t.subjectId) : undefined} onOpen={() => open(t)} />
                  ))}
                </>
              )}
            </div>
          ))}

        {tab === "done" && <TaskHistory tasks={list} subjects={subjectById} today={today} onOpen={open} />}
      </div>
    </>
  );

  return (
    <>
    {campus ? (
      <div>
        <DeskHead
          pending={stats.pending}
          overdue={stats.overdue}
          today={stats.today}
          next={nextExam?.dueDate ? `${nextExam.title}, ${countdownText(daysBetween(today, nextExam.dueDate)).toLowerCase()}` : null}
        />
        <div className="cp-sheet">{body}</div>
      </div>
    ) : (
    <div className="page-wash stagger">
      <HeroHeader
        title="Tasks"
        icon={ClipboardCheck}
        subtitle={
          stats.pending === 0
            ? "Nothing pending. Enjoy it."
            : `${stats.pending} pending${stats.overdue ? `, ${stats.overdue} overdue` : ""}`
        }
      />
      {body}
      </div>
    )}

      {/* The button and the sheets sit outside the staggered page, so opening one
          never makes the browser restyle every task row behind it — that restyle
          was the flash on tapping +. */}
      <button
        onClick={() => setAdding(true)}
        aria-label="Add task"
        className="btn-leather no-rise fixed! right-[max(1.25rem,calc((100vw-28rem)/2+1.25rem))] bottom-[calc(6.5rem+var(--sab))] z-30 grid size-14 place-items-center rounded-2xl"
      >
        <Plus size={26} />
      </button>

      <Sheet open={adding} onClose={() => setAdding(false)} title="New task">
        <TaskForm
          subjects={subjects}
          defaultKind={tab === "exams" ? "exam" : "assignment"}
          onDone={() => setAdding(false)}
          onCreated={(t) => setSharing({ task: t, mode: "new" })}
        />
      </Sheet>
      <ShareTask task={sharing?.task ?? null} mode={sharing?.mode} onClose={() => setSharing(null)} />
      <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing ? KIND_BY_ID[editing.kind].label : "Task"}>
        {editing && (
          <TaskForm
            key={editing.id}
            task={editing}
            subjects={subjects}
            onDone={() => setEditing(null)}
            onShare={(t, mode) => setSharing({ task: t, mode })}
          />
        )}
      </Sheet>
    </>
  );
}

function Stat({ label, value, ink }: { label: string; value: number; ink?: string }) {
  return (
    <div className="min-w-0 px-3 py-3.5 text-center">
      <p className={cx("text-[22px] font-semibold leading-none tabular-nums", ink)}>{value}</p>
      <p className="mt-1.5 truncate text-[12px] text-muted">{label}</p>
    </div>
  );
}

function ExamCard({
  task,
  today,
  subject,
  onOpen,
}: {
  task: Task;
  today: string;
  subject?: { name: string; code: string; color: string };
  onOpen: () => void;
}) {
  const days = task.dueDate ? daysBetween(today, task.dueDate) : null;
  const prog = subtaskProgress(task);
  const Icon = KIND_ICON[task.kind];
  const urgent = days !== null && days >= 0 && days <= 3;
  const past = days !== null && days < 0;
  return (
    <button
      onClick={onOpen}
      className="flex w-full items-stretch gap-4 lift rounded-3xl bg-surface p-4 text-left transition active:scale-[0.99]"
    >
      <div
        className={cx(
          "grid w-[4.5rem] shrink-0 place-items-center rounded-2xl py-3 text-center",
          past ? "bg-surface-2 text-muted" : urgent ? "bg-danger-soft text-danger" : "bg-rose-soft text-rose",
        )}
      >
        {days === null ? (
          <Icon size={26} />
        ) : past ? (
          <div>
            <p className="text-[20px] font-semibold leading-none tabular-nums">{-days}</p>
            <p className="mt-1 text-[11px]">days ago</p>
          </div>
        ) : days <= 1 ? (
          <p className="text-[15px] font-semibold">{countdownText(days)}</p>
        ) : (
          <div>
            <p className="text-[28px] font-semibold leading-none tabular-nums">{days}</p>
            <p className="mt-1 text-[11px]">days</p>
          </div>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          {subject && <SubjectTile name={subject.name} code={subject.code} color={subject.color} size={26} />}
          <p className="line-clamp-2 min-w-0 text-[16px] font-semibold leading-snug [overflow-wrap:anywhere]">{task.title}</p>
        </div>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] text-muted">
          {task.dueDate && (
            <span className="inline-flex items-center gap-1">
              <CalendarClock size={14} />
              {fmtDay(task.dueDate)}
              {task.dueTime && ` · ${fmtTime(task.dueTime)}`}
            </span>
          )}
          {task.room && (
            <span className="inline-flex items-center gap-1">
              <MapPin size={14} />
              {task.room}
            </span>
          )}
        </p>
        {prog.total > 0 && (
          <div className="mt-2.5">
            <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
              <div className="h-full rounded-full bg-safe" style={{ width: `${(prog.done / prog.total) * 100}%` }} />
            </div>
            <p className="mt-1 text-xs text-muted tabular-nums">
              {prog.done} of {prog.total} topics revised
            </p>
          </div>
        )}
      </div>
    </button>
  );
}

/**
 * Where LMS deadlines come from. Not connected yet: the card to connect it.
 * Connected: one quiet line with how fresh the list is.
 */
function LmsLine() {
  const { state, native } = useCollege();
  const [spin, setSpin] = useState(false);
  if (!native) return <div className="h-4" />;
  const lms = state.lms;
  if (!lms?.connected)
    return (
      <div className="mx-5 mt-2 mb-4">
        <ConnectLms />
      </div>
    );
  return (
    <div className="mx-5 mt-1 mb-2 flex items-center gap-2 text-[12.5px] text-muted">
      <span className={cx("size-1.5 shrink-0 rounded-full", lms.error ? "bg-warn" : "bg-safe")} aria-hidden />
      <span className="min-w-0 flex-1 truncate">
        LMS deadlines added by themselves · {lms.error ? lms.error : `checked ${timeAgo(lms.syncedAt)}`}
      </span>
      <button
        onClick={async () => {
          setSpin(true);
          await syncCollege();
          setSpin(false);
        }}
        aria-label="Check the LMS now"
        className="grid size-8 shrink-0 place-items-center rounded-full"
      >
        <RefreshCw size={15} className={cx(spin && "animate-spin")} />
      </button>
    </div>
  );
}
