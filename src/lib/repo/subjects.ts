import { addDays, toDateStr } from "@/lib/dates";
import { db } from "@/lib/db";
import { now, uid } from "@/lib/repo/base";
import type { ClassKind, Slot, Subject } from "@/lib/types";

const SUBJECT_COLORS = [
  "#3B6FD4",
  "#7A5BC7",
  "#C2517E",
  "#1F8A94",
  "#5F6B7A",
  "#8C6A4F",
  "#7F8A2E",
  "#4F5BD5",
];

// ---------- subjects ----------

export async function addSubject(input: {
  name: string;
  code?: string;
  color?: string;
}): Promise<Subject> {
  const t = now();
  const count = await db.subjects.filter((s) => !s.deletedAt).count();
  const subject: Subject = {
    id: uid(),
    name: input.name.trim(),
    code: (input.code ?? "").trim(),
    color: input.color ?? SUBJECT_COLORS[count % SUBJECT_COLORS.length],
    createdAt: t,
    updatedAt: t,
    deletedAt: null,
  };
  await db.subjects.add(subject);
  return subject;
}

export async function setSubjectBase(
  id: string,
  attended: number,
  total: number,
): Promise<void> {
  const t = Math.max(0, Math.floor(total));
  const a = Math.min(Math.max(0, Math.floor(attended)), t);
  await db.subjects.update(id, {
    baseAttended: a,
    baseTotal: t,
    updatedAt: now(),
  });
}

export async function deleteSubject(id: string): Promise<void> {
  const t = now();
  await db.transaction("rw", db.subjects, db.slots, async () => {
    await db.subjects.update(id, { deletedAt: t, updatedAt: t });
    await db.slots
      .where("subjectId")
      .equals(id)
      .modify({ deletedAt: t, updatedAt: t });
  });
}

// ---------- slots (weekly timetable) ----------

export async function addSlot(input: {
  subjectId: string;
  weekday: number;
  start: string;
  end: string;
  kind: ClassKind;
  weight?: number;
  room?: string;
  from?: string | null;
  until?: string | null;
}): Promise<Slot> {
  const t = now();
  const slot: Slot = {
    id: uid(),
    subjectId: input.subjectId,
    weekday: input.weekday,
    start: input.start,
    end: input.end,
    kind: input.kind,
    room: input.room,
    weight: input.weight ?? 1,
    from: input.from ?? null,
    until: input.until ?? null,
    createdAt: t,
    updatedAt: t,
    deletedAt: null,
  };
  await db.slots.add(slot);
  return slot;
}

// ---------- sample data ----------

type SampleSlot = [
  subject: string,
  weekday: number,
  start: string,
  end: string,
  kind: ClassKind,
];

const SAMPLE_SUBJECTS: { name: string; code: string }[] = [
  { name: "Data Structures", code: "DSA" },
  { name: "Probability & Statistics", code: "P&S" },
  { name: "Microprocessors & Computer Architecture", code: "MPCA" },
  { name: "Full Stack Development", code: "FSD" },
  { name: "Database Management Systems", code: "DBMS" },
];

// End times for lectures are assumed to be 60 minutes; edit them in the timetable.
const SAMPLE_SLOTS: SampleSlot[] = [
  ["DSA", 1, "09:25", "10:25", "lecture"],
  ["P&S", 1, "12:40", "14:45", "practical"],
  ["MPCA", 1, "15:55", "18:00", "practical"],
  ["FSD", 2, "08:20", "12:35", "practical"],
  ["FSD", 2, "13:45", "14:45", "lecture"],
  ["MPCA", 2, "14:50", "15:50", "lecture"],
  ["DSA", 3, "08:20", "10:25", "practical"],
  ["DSA", 3, "11:35", "12:35", "lecture"],
  ["FSD", 3, "13:45", "14:45", "lecture"],
  ["P&S", 3, "14:50", "15:50", "lecture"],
  ["DBMS", 4, "08:20", "10:25", "practical"],
  ["MPCA", 4, "10:30", "11:30", "lecture"],
  ["DBMS", 4, "13:45", "14:45", "lecture"],
  ["DSA", 4, "14:50", "15:50", "lecture"],
  ["P&S", 4, "15:55", "16:55", "lecture"],
  ["DBMS", 5, "09:25", "10:25", "lecture"],
  ["FSD", 5, "13:45", "14:45", "lecture"],
];

/**
 * Changing a class that already has attendance against it.
 *
 * Editing the slot in place would quietly re-explain what was recorded: mark
 * yourself present for a 9:25 lecture, move it to 1:45, and the old record now
 * claims you attended a class that never ran at that hour. So once a slot has
 * been marked even once, a change ends it yesterday and starts a new one today.
 * Before that it is just a typo being fixed, and it edits in place.
 */
export async function reviseSlot(
  id: string,
  patch: Partial<Pick<Slot, "weekday" | "start" | "end" | "kind" | "room" | "weight" | "subjectId">>,
): Promise<void> {
  const slot = await db.slots.get(id);
  if (!slot || slot.deletedAt) return;
  const t = now();
  const today = toDateStr();

  const marked = await db.sessions
    .filter((s) => s.slotId === id && (s.status === "present" || s.status === "absent") && s.date < today)
    .count();

  if (marked === 0) {
    await db.transaction("rw", db.slots, db.sessions, async () => {
      await db.slots.update(id, { ...patch, updatedAt: t });
      await db.sessions.filter((s) => s.slotId === id && s.status === "unmarked").delete();
    });
    return;
  }

  await db.transaction("rw", db.slots, db.sessions, async () => {
    await db.slots.update(id, { until: addDays(today, -1), updatedAt: t });
    await db.sessions.filter((s) => s.slotId === id && s.date >= today).delete();
    const next: Slot = {
      ...slot,
      ...patch,
      id: uid(),
      from: today,
      until: null,
      createdAt: t,
      updatedAt: t,
      deletedAt: null,
    };
    await db.slots.add(next);
  });
}

/** Removing a class, keeping whatever it already explains. */
export async function retireSlot(id: string): Promise<void> {
  const slot = await db.slots.get(id);
  if (!slot || slot.deletedAt) return;
  const t = now();
  const today = toDateStr();
  const marked = await db.sessions
    .filter((s) => s.slotId === id && (s.status === "present" || s.status === "absent"))
    .count();

  await db.transaction("rw", db.slots, db.sessions, async () => {
    await db.sessions.filter((s) => s.slotId === id && s.date >= today && s.status === "unmarked").delete();
    if (marked === 0) await db.slots.update(id, { deletedAt: t, updatedAt: t });
    else await db.slots.update(id, { until: addDays(today, -1), updatedAt: t });
  });
}

export async function seedSampleTimetable(): Promise<void> {
  const byCode = new Map<string, string>();
  for (const s of SAMPLE_SUBJECTS) {
    const sub = await addSubject(s);
    byCode.set(s.code, sub.id);
  }
  for (const [code, weekday, start, end, kind] of SAMPLE_SLOTS) {
    await addSlot({
      subjectId: byCode.get(code)!,
      weekday,
      start,
      end,
      kind,
    });
  }
}
