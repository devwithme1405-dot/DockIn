"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Copy, Settings2 } from "lucide-react";
import { BackHeader } from "@/components/PageHeader";
import { ListSkeleton } from "@/components/Skeleton";
import { ClassSheet, GridSheet, type Placed, WEEK } from "@/components/timetable/sheets";
import { ConfirmSheet, cx, Sheet, useToast } from "@/components/ui";
import { toDateStr, WEEKDAYS_LONG, WEEKDAYS_SHORT } from "@/lib/dates";
import { useSlots, useSubjects } from "@/lib/hooks";
import { DEFAULT_GRID, inferGrid, periodAt, type PeriodGrid, periodsOf, sanitiseGrid, spanOf, spanTimes } from "@/lib/periods";
import { addSlot, appliesOn, deleteSubject, getProfile, retireSlot, reviseSlot, saveProfile } from "@/lib/repo";
import type { ClassKind, Slot, Subject } from "@/lib/types";
import { Copying } from "@/components/timetable/Copying";
import { DayClasses } from "@/components/timetable/DayClasses";
import { LiveNotice } from "@/components/timetable/LiveNotice";

export default function TimetablePage() {
  const subjects = useSubjects();
  const slots = useSlots();
  const profile = useLiveQuery(() => getProfile(), []);
  const toast = useToast();

  const [day, setDay] = useState(() => {
    const d = new Date().getDay();
    return d === 0 || d === 6 ? 1 : d;
  });
  const [sheet, setSheet] = useState<"class" | "grid" | "copy" | null>(null);
  // Adding subjects and laying out the week are two different jobs. Doing both on
  // one screen meant the "add a subject" box disappeared the moment the first one
  // went in, which is exactly when you want to type the next four.
  const [onSubjects, setOnSubjects] = useState(false);
  const [editing, setEditing] = useState<{ slot?: Slot; period: number } | null>(null);
  const [removingSubject, setRemovingSubject] = useState<Subject | null>(null);

  const today = toDateStr();
  const live = useMemo(
    () => (slots ?? []).filter((s) => appliesOn(s, today)),
    [slots, today],
  );

  // Someone who set their week up before this screen existed still sees it laid
  // out correctly: the grid is worked out from their own classes.
  // Work the grid out once for someone who set their week up before this screen
  // existed, then keep it. Re-deriving it on every change let the day drift: add
  // a 9:25 class and the morning period quietly disappeared.
  const pinned = useRef(false);
  useEffect(() => {
    if (pinned.current || profile === undefined || !slots) return;
    pinned.current = true;
    if (profile?.grid) return;
    const usable = slots.filter((x) => !x.deletedAt);
    void saveProfile({ grid: usable.length > 0 ? inferGrid(usable) : DEFAULT_GRID });
  }, [profile, slots]);

  const saved = profile?.grid;
  const grid: PeriodGrid = useMemo(() => {
    if (saved) return sanitiseGrid(saved);
    if (live.length > 0) return inferGrid(live);
    return DEFAULT_GRID;
  }, [saved, live]);
  const periods = useMemo(() => periodsOf(grid), [grid]);

  const byId = useMemo(() => new Map((subjects ?? []).map((s) => [s.id, s])), [subjects]);

  const placed: Placed[] = useMemo(
    () =>
      live
        .filter((s) => s.weekday === day)
        .map((slot) => ({
          slot,
          subject: byId.get(slot.subjectId),
          period: periodAt(grid, slot.start),
          span: spanOf(grid, slot.start, slot.end),
        }))
        .sort((a, b) => a.slot.start.localeCompare(b.slot.start)),
    [live, day, byId, grid],
  );

  /** period number -> what sits there, including the periods a lab covers. */
  const occupied = useMemo(() => {
    const m = new Map<number, Placed>();
    for (const p of placed) {
      if (p.period === null) continue;
      for (let i = 0; i < p.span; i++) m.set(p.period + i, p);
    }
    return m;
  }, [placed]);

  const offGrid = placed.filter((p) => p.period === null);
  const daysWithClasses = WEEK.filter((d) => live.some((s) => s.weekday === d));

  if (!subjects || !slots || profile === undefined) {
    return (
      <>
        <BackHeader href="/attendance" backLabel="Attendance" title="Timetable" />
        <ListSkeleton n={5} />
      </>
    );
  }

  async function saveClass(input: {
    subjectId: string;
    kind: ClassKind;
    span: number;
    room: string;
    period: number;
  }) {
    const { start, end } = spanTimes(grid, input.period, input.span);
    if (editing?.slot) {
      await reviseSlot(editing.slot.id, {
        subjectId: input.subjectId,
        kind: input.kind,
        start,
        end,
        room: input.room,
      });
    } else {
      await addSlot({
        subjectId: input.subjectId,
        weekday: day,
        start,
        end,
        kind: input.kind,
        room: input.room,
        from: null,
      });
    }
    setSheet(null);
    setEditing(null);
  }

  async function removeClass() {
    if (!editing?.slot) return;
    await retireSlot(editing.slot.id);
    setSheet(null);
    setEditing(null);
    toast.show("Class removed");
  }

  async function copyDay(from: number) {
    const source = live.filter((s) => s.weekday === from);
    for (const s of live.filter((x) => x.weekday === day)) await retireSlot(s.id);
    for (const s of source) {
      await addSlot({
        subjectId: s.subjectId,
        weekday: day,
        start: s.start,
        end: s.end,
        kind: s.kind,
        room: s.room,
        from: null,
      });
    }
    setSheet(null);
    toast.show(`Copied ${WEEKDAYS_LONG[from]}`);
  }

  const empty = subjects.length === 0;
  const showSubjects = empty || onSubjects;

  return (
    <>
      <BackHeader
        href="/attendance"
        backLabel="Attendance"
        title="Timetable"
        right={
          !showSubjects && (
            <button
              onClick={() => setSheet("grid")}
              aria-label="Class timings"
              className="grid size-10 place-items-center rounded-full text-muted"
            >
              <Settings2 size={19} />
            </button>
          )
        }
      />

      {showSubjects ? <LiveNotice empty={empty} live={live} setOnSubjects={setOnSubjects} setRemovingSubject={setRemovingSubject} subjects={subjects} toast={toast} /> : (
        <>
          {/* subjects */}
          <section className="px-5">
            <div className="flex items-center justify-between">
              <h2 className="text-[13px] font-semibold tracking-wide text-muted uppercase">Subjects</h2>
              <button onClick={() => setOnSubjects(true)} className="text-[13px] font-medium text-accent">
                Edit
              </button>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {subjects.map((s) => (
                <span
                  key={s.id}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full bg-surface-2 pr-3 pl-1.5 text-[13px] font-medium"
                >
                  <span className="size-4 rounded-full" style={{ background: s.color }} />
                  {s.code || s.name}
                </span>
              ))}
            </div>
          </section>

          {/* day picker */}
          <div className="mt-5 flex gap-1.5 overflow-x-auto px-5 pb-1" role="tablist">
            {WEEK.filter((d) => d !== 0 || live.some((s) => s.weekday === 0)).map((d) => {
              const n = live.filter((s) => s.weekday === d).length;
              return (
                <button
                  key={d}
                  role="tab"
                  aria-selected={day === d}
                  onClick={() => setDay(d)}
                  className={cx(
                    "flex h-11 shrink-0 flex-col items-center justify-center rounded-xl px-3.5 text-[13px] font-medium transition",
                    day === d ? "bg-text text-bg" : "bg-surface-2 text-text",
                  )}
                >
                  {WEEKDAYS_SHORT[d]}
                  <span className={cx("text-[10px]", day === d ? "text-bg/70" : "text-muted")}>
                    {n === 0 ? "free" : n}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex items-center justify-between px-5">
            <h2 className="text-[15px] font-semibold">{WEEKDAYS_LONG[day]}</h2>
            {daysWithClasses.some((d) => d !== day) && (
              <button
                onClick={() => setSheet("copy")}
                className="inline-flex items-center gap-1.5 text-[13px] font-medium text-accent"
              >
                <Copy size={14} /> Copy another day
              </button>
            )}
          </div>

          {/* the day, period by period */}
          <DayClasses occupied={occupied} periods={periods} setEditing={setEditing} setSheet={setSheet} />

          {offGrid.length > 0 && <Copying offGrid={offGrid} />}

          <div className="h-8" />
        </>
      )}

      {/* ---------- sheets ---------- */}

      <Sheet
        open={sheet === "class"}
        onClose={() => {
          setSheet(null);
          setEditing(null);
        }}
        title={editing?.slot ? "Edit class" : `Period ${editing?.period ?? ""}`}
      >
        {editing && (
          <ClassSheet
            key={`${editing.period}-${editing.slot?.id ?? "new"}`}
            subjects={subjects}
            grid={grid}
            period={editing.period}
            slot={editing.slot}
            onSave={saveClass}
            onRemove={editing.slot ? removeClass : undefined}
          />
        )}
      </Sheet>

      <Sheet open={sheet === "grid"} onClose={() => setSheet(null)} title="Class timings">
        <GridSheet
          grid={grid}
          onSave={async (g) => {
            await saveProfile({ grid: g });
            setSheet(null);
            toast.show("Timings saved");
          }}
        />
      </Sheet>

      <Sheet open={sheet === "copy"} onClose={() => setSheet(null)} title={`Copy into ${WEEKDAYS_LONG[day]}`}>
        <p className="mb-3 text-[14px] text-muted">
          Whatever is on {WEEKDAYS_LONG[day]} now will be replaced.
        </p>
        <ul className="divide-y divide-line">
          {daysWithClasses
            .filter((d) => d !== day)
            .map((d) => (
              <li key={d}>
                <button onClick={() => copyDay(d)} className="flex w-full items-center gap-3 py-3 text-left">
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-medium">{WEEKDAYS_LONG[d]}</span>
                    <span className="block text-[12.5px] text-muted">
                      {live.filter((s) => s.weekday === d).length} classes
                    </span>
                  </span>
                  <Copy size={16} className="text-muted" />
                </button>
              </li>
            ))}
        </ul>
      </Sheet>

      <ConfirmSheet
        open={!!removingSubject}
        title={`Remove ${removingSubject?.name ?? ""}?`}
        confirmLabel="Remove"
        onConfirm={async () => {
          if (removingSubject) await deleteSubject(removingSubject.id);
          setRemovingSubject(null);
          toast.show("Subject removed");
        }}
        onClose={() => setRemovingSubject(null)}
      >
        <p>Its classes go too. Attendance you have already marked stays on record.</p>
      </ConfirmSheet>
    </>
  );
}
