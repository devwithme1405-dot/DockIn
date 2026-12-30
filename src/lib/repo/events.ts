import { addDays } from "@/lib/dates";
import { db } from "@/lib/db";
import { now, uid } from "@/lib/repo/base";
import { ensureSessionsForDate, isHoliday } from "@/lib/repo/sessions";
import type { CalEvent, EventKind } from "@/lib/types";

// ---------- calendar events and holidays ----------

const MAX_RANGE_DAYS = 120;

function rangeDates(start: string, end: string): string[] {
  const out: string[] = [];
  for (let d = start, n = 0; d <= end && n < MAX_RANGE_DAYS; d = addDays(d, 1), n++) out.push(d);
  return out;
}

/** Classes on holiday dates stop counting towards attendance. */
async function markHolidayRange(start: string, end: string): Promise<void> {
  for (const date of rangeDates(start, end)) {
    await ensureSessionsForDate(date);
    const rows = await db.sessions.where("date").equals(date).toArray();
    const toChange = rows.filter((r) => r.status === "unmarked");
    if (toChange.length)
      await db.sessions.bulkPut(toChange.map((r) => ({ ...r, status: "holiday" as const, updatedAt: now() })));
  }
}

/** Undo the above for days no longer covered by any holiday. */
async function unmarkHolidayRange(start: string, end: string): Promise<void> {
  for (const date of rangeDates(start, end)) {
    if (await isHoliday(date)) continue;
    const rows = await db.sessions.where("date").equals(date).toArray();
    const toChange = rows.filter((r) => r.status === "holiday");
    if (toChange.length)
      await db.sessions.bulkPut(toChange.map((r) => ({ ...r, status: "unmarked" as const, updatedAt: now() })));
  }
}

export interface EventInput {
  title: string;
  kind: EventKind;
  date: string;
  endDate?: string;
  note?: string;
}

export async function addEvent(input: EventInput): Promise<CalEvent> {
  const t = now();
  const end = input.endDate && input.endDate > input.date ? input.endDate : input.date;
  const e: CalEvent = {
    id: uid(),
    title: input.title.trim(),
    kind: input.kind,
    date: input.date,
    endDate: end,
    note: (input.note ?? "").trim(),
    createdAt: t,
    updatedAt: t,
    deletedAt: null,
  };
  await db.events.put(e);
  if (e.kind === "holiday") await markHolidayRange(e.date, e.endDate);
  return e;
}

export async function updateEvent(id: string, input: EventInput): Promise<void> {
  const old = await db.events.get(id);
  if (!old) return;
  const end = input.endDate && input.endDate > input.date ? input.endDate : input.date;
  await db.events.update(id, {
    title: input.title.trim(),
    kind: input.kind,
    date: input.date,
    endDate: end,
    note: (input.note ?? "").trim(),
    updatedAt: now(),
  });
  await unmarkHolidayRange(old.date, old.endDate);
  if (input.kind === "holiday") await markHolidayRange(input.date, end);
}

export async function deleteEvent(id: string): Promise<void> {
  const old = await db.events.get(id);
  if (!old) return;
  await db.events.update(id, { deletedAt: now(), updatedAt: now() });
  if (old.kind === "holiday") await unmarkHolidayRange(old.date, old.endDate);
}

export async function restoreEvent(id: string): Promise<void> {
  const old = await db.events.get(id);
  if (!old) return;
  await db.events.update(id, { deletedAt: null, updatedAt: now() });
  if (old.kind === "holiday") await markHolidayRange(old.date, old.endDate);
}
