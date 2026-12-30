import { db } from "@/lib/db";
import { now } from "@/lib/repo/base";
import type { Profile } from "@/lib/types";

// ---------- backup / reset ----------

export async function exportAll(): Promise<string> {
  const [profile, subjects, slots, sessions, expenses, tasks, events, dues, incomes] = await Promise.all([
    db.profile.toArray(),
    db.subjects.toArray(),
    db.slots.toArray(),
    db.sessions.toArray(),
    db.expenses.toArray(),
    db.tasks.toArray(),
    db.events.toArray(),
    db.dues.toArray(),
    db.incomes.toArray(),
  ]);
  return JSON.stringify(
    { app: "dockin", version: 4, exportedAt: now(), profile, subjects, slots, sessions, expenses, tasks, events, dues, incomes },
    null,
    2,
  );
}

/** Result of reading a backup file. */
export interface ImportSummary {
  subjects: number;
  slots: number;
  sessions: number;
  expenses: number;
  tasks: number;
  events: number;
}

const asRows = (v: unknown): Record<string, unknown>[] =>
  Array.isArray(v)
    ? v.filter(
        (r): r is Record<string, unknown> =>
          !!r && typeof r === "object" && typeof (r as { id?: unknown }).id === "string",
      )
    : [];

/**
 * Replaces everything on this phone with the contents of a DockIn backup file.
 * Rows are stamped as just-edited so they also upload on the next sync.
 * Throws an Error with a readable message when the file is not a DockIn backup.
 */
export async function importAll(text: string): Promise<ImportSummary> {
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("That file is not a valid backup.");
  }
  if (!data || typeof data !== "object" || data.app !== "dockin") {
    throw new Error("That file is not a DockIn backup.");
  }
  const t = now();
  const stamp = (rows: Record<string, unknown>[]) => rows.map((r) => ({ ...r, updatedAt: t }));
  const subjects = stamp(asRows(data.subjects));
  const slots = stamp(asRows(data.slots));
  const sessions = stamp(asRows(data.sessions));
  const expenses = stamp(asRows(data.expenses));
  const tasks = stamp(asRows(data.tasks));
  const events = stamp(asRows(data.events));
  const dues = stamp(asRows(data.dues));
  const incomes = stamp(asRows(data.incomes));
  const oldProfile = Array.isArray(data.profile) ? (data.profile[0] as Partial<Profile> | undefined) : undefined;
  const profile: Profile = {
    id: "me",
    name: typeof oldProfile?.name === "string" ? oldProfile.name : "",
    target: typeof oldProfile?.target === "number" ? oldProfile.target : 75,
    theme: oldProfile?.theme === "light" || oldProfile?.theme === "dark" ? oldProfile.theme : "system",
    onboarded: true,
    budget: typeof oldProfile?.budget === "number" ? oldProfile.budget : undefined,
    createdAt: typeof oldProfile?.createdAt === "number" ? oldProfile.createdAt : t,
    updatedAt: t,
  };
  await db.transaction(
    "rw",
    [db.profile, db.subjects, db.slots, db.sessions, db.expenses, db.tasks, db.events, db.dues, db.incomes],
    async () => {
      await Promise.all([
        db.profile.clear(),
        db.subjects.clear(),
        db.slots.clear(),
        db.sessions.clear(),
        db.expenses.clear(),
        db.tasks.clear(),
        db.events.clear(),
        db.dues.clear(),
        db.incomes.clear(),
      ]);
      await db.profile.put(profile);
      await db.dues.bulkPut(dues as never[]);
      await db.incomes.bulkPut(incomes as never[]);
      await db.subjects.bulkPut(subjects as never[]);
      await db.slots.bulkPut(slots as never[]);
      await db.sessions.bulkPut(sessions as never[]);
      await db.expenses.bulkPut(expenses as never[]);
      await db.tasks.bulkPut(tasks as never[]);
      await db.events.bulkPut(events as never[]);
    },
  );
  return {
    subjects: subjects.length,
    slots: slots.length,
    sessions: sessions.length,
    expenses: expenses.length,
    tasks: tasks.length,
    events: events.length,
  };
}

export async function resetAll(): Promise<void> {
  await db.transaction(
    "rw",
    [db.profile, db.subjects, db.slots, db.sessions, db.expenses, db.tasks, db.events, db.dues, db.incomes],
    async () => {
      await Promise.all([
        db.profile.clear(),
        db.subjects.clear(),
        db.slots.clear(),
        db.sessions.clear(),
        db.expenses.clear(),
        db.tasks.clear(),
        db.events.clear(),
        db.dues.clear(),
        db.incomes.clear(),
      ]);
    },
  );
}
