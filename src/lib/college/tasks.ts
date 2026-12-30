import { cleanName } from "@/lib/college/names";
import { toDateStr } from "@/lib/dates";
import { db } from "@/lib/db";
import type { CollegeState, LmsItem } from "@/lib/native";
import { isPracticeTask } from "@/lib/practiceLms";
import { getSupabase } from "@/lib/supabase";
import { afterFirstSync } from "@/lib/sync";
import type { Task } from "@/lib/types";

// ---------------------------------------------------------------------------
// LMS deadlines as tasks

export const lmsTaskId = (i: Pick<LmsItem, "module" | "instance">) => `lms-${i.module}-${i.instance}`;

/** One LMS item as the task it becomes. Done-ness is left to whoever calls this. */
export function lmsTask(i: LmsItem): Pick<Task, "title" | "notes" | "kind" | "dueDate" | "dueTime"> & { url: string; source: "lms" } {
  const due = new Date(i.due * 1000);
  const hh = String(due.getHours()).padStart(2, "0");
  const mm = String(due.getMinutes()).padStart(2, "0");
  return {
    title: i.name.trim() || "LMS item",
    notes: cleanName(i.course),
    kind: i.module === "quiz" ? "quiz" : "assignment",
    dueDate: i.due ? toDateStr(due) : null,
    dueTime: i.due ? `${hh}:${mm}` : null,
    url: i.url,
    source: "lms",
  };
}

let lastImported = "";

/**
 * Keeps Tasks in step with the LMS: a new item appears as a task, a changed
 * deadline moves, and one that drops off the LMS's to-do list (submitted) is
 * ticked off. A task ticked by hand stays ticked.
 */
async function signedIn(): Promise<boolean> {
  try {
    return !!(await getSupabase()?.auth.getSession())?.data.session;
  } catch {
    return false;
  }
}

export async function importLms(state: CollegeState, nowMs = Date.now()): Promise<void> {
  const lms = state.lms;
  if (!lms?.connected || !lms.items || !lms.syncedAt) return;
  const stamp = `${lms.syncedAt}:${lms.items.length}`;
  if (stamp === lastImported) return;
  lastImported = stamp;

  // Signed in: let the cloud copy land first, so an assignment deleted or
  // ticked off before a logout is known and is not made again.
  if (await signedIn()) await afterFirstSync();

  const t = nowMs;
  const live = new Set(lms.items.map(lmsTaskId));
  for (const item of lms.items) {
    const id = lmsTaskId(item);
    const want = lmsTask(item);
    const have = await db.tasks.get(id);
    if (!have) {
      // updatedAt 0: an untouched LMS task is the LMS's, not a change of mine.
      // Any copy in the cloud (deleted, done, edited) is newer and wins; it
      // only syncs up once I actually do something with it.
      await db.tasks.put({
        id,
        ...want,
        subjectId: null,
        room: "",
        priority: "med",
        done: false,
        doneAt: null,
        subtasks: [],
        createdAt: t,
        updatedAt: 0,
        deletedAt: null,
      });
      continue;
    }
    if (have.deletedAt) continue;
    const changed =
      have.title !== want.title || have.dueDate !== want.dueDate || have.dueTime !== want.dueTime || have.notes !== want.notes;
    if (changed) await db.tasks.update(id, { ...want, updatedAt: have.updatedAt ? t : 0 });
  }

  // Gone from the to-do list while its deadline is still inside the window the
  // phone asks about: Moodle removes an item once it is submitted.
  const window = nowMs - 13 * 24 * 3600 * 1000;
  // The practice LMS's assignments are never on the real to-do list: leave them be.
  const mine = await db.tasks.filter((x) => x.id.startsWith("lms-") && !isPracticeTask(x.id) && !x.deletedAt && !x.done).toArray();
  for (const task of mine) {
    if (live.has(task.id)) continue;
    const due = task.dueDate ? new Date(`${task.dueDate}T${task.dueTime ?? "23:59"}`).getTime() : 0;
    if (due && due < window) continue;
    await db.tasks.update(task.id, { done: true, doneAt: t, updatedAt: task.updatedAt ? t : 0 });
  }
}

/** For tests: forget what was imported last. */
export function resetImportMemo() {
  lastImported = "";
}
