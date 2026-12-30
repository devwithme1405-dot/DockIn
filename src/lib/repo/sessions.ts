import { addDays, weekdayOf } from "@/lib/dates";
import { db } from "@/lib/db";
import { now } from "@/lib/repo/base";
import type { Session, SessionStatus, Slot } from "@/lib/types";

// ---------- sessions (one real class on one real date) ----------

/**
 * Make sure a Session row exists for every class scheduled on `date`.
 * Safe to call repeatedly: ids are deterministic, existing rows are untouched.
 */
/** Whether a slot is part of the timetable on a given date. */
export function appliesOn(slot: Pick<Slot, "from" | "until">, date: string): boolean {
  if (slot.from && date < slot.from) return false;
  if (slot.until && date > slot.until) return false;
  return true;
}

export async function ensureSessionsForDate(date: string): Promise<void> {
  const weekday = weekdayOf(date);
  const slots = await db.slots
    .where("weekday")
    .equals(weekday)
    .filter((s) => !s.deletedAt && appliesOn(s, date))
    .toArray();
  if (slots.length === 0) return;

  const ids = slots.map((s) => `${s.id}:${date}`);
  const existing = await db.sessions.bulkGet(ids);
  const t = now();
  const missing: Session[] = [];
  const holiday = existing.some((e) => !e) ? await isHoliday(date) : false;
  slots.forEach((slot, i) => {
    if (existing[i]) return;
    missing.push({
      id: ids[i],
      slotId: slot.id,
      subjectId: slot.subjectId,
      date,
      start: slot.start,
      end: slot.end,
      kind: slot.kind,
      weight: slot.weight,
      status: holiday ? "holiday" : "unmarked",
      createdAt: t,
      updatedAt: t,
      deletedAt: null,
    });
  });
  if (missing.length) {
    try {
      await db.sessions.bulkAdd(missing);
    } catch (e) {
      // Two screens can generate the same day at once. The id is deterministic,
      // so "already exists" just means someone else got there first.
      const errs = (e as { failures?: { name?: string }[] }).failures;
      if (!errs || errs.some((f) => f.name !== "ConstraintError")) throw e;
    }
  }
}

/** Create unmarked sessions for every day from `from` up to and including `to`. */
export async function ensureSessionsSince(
  from: string,
  to: string,
): Promise<void> {
  for (let d = from; d <= to; d = addDays(d, 1)) {
    await ensureSessionsForDate(d);
  }
}

export async function setSessionStatus(
  id: string,
  status: SessionStatus,
): Promise<void> {
  await db.sessions.update(id, { status, updatedAt: now() });
}

/**
 * Copy a task to another day: a fresh, not-done task with the same contents
 * (its checklist reset), so an unfinished task can be carried forward or a
 * repeating one set up again in a tap. An LMS task copies as a plain one.
 */
/** The stable key for a note on a particular class. */
export function classKey(date: string, from: string, subId: string): string {
  return `${date}|${from}|${subId}`;
}

/** Note (or clear) what happened to a class Camu left unmarked. */
export async function setClassNote(id: string, status: "cancelled" | "pending" | null): Promise<void> {
  if (status === null) await db.classNotes.delete(id);
  else await db.classNotes.put({ id, status, setAt: now() });
}

export async function isHoliday(date: string): Promise<boolean> {
  const list = await db.events.filter((e) => !e.deletedAt && e.kind === "holiday").toArray();
  return list.some((e) => e.date <= date && date <= e.endDate);
}
