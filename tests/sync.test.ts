import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { addSubject, addTask, deleteTask, resetAll, saveProfile, updateTask } from "@/lib/repo";
import { SYNC_KINDS, clearSyncState, resetSyncStatus, syncOnce, type Remote, type RemoteRow } from "@/lib/sync";

// Money kept by early versions still backs up.
const old = { createdAt: 1, updatedAt: 1, deletedAt: null };
const addExpense = (e: { amount: number; category: string; date: string }) => db.expenses.put({ ...old, id: `e${e.date}`, note: "", ...e });
const addDue = (d: { person: string; amount: number; dir: "owed" | "owe"; date: string }) => db.dues.put({ ...old, id: `d${d.date}`, note: "", paid: 0, settledAt: null, ...d });

// localStorage is not available in the node test environment
const store = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
} as Storage;

/** In-memory stand-in for the Supabase table, with the same "newer wins" rule. */
class FakeRemote implements Remote {
  rows = new Map<string, RemoteRow>();
  pushes = 0;
  tick = 0;
  async pull(since: string | null, limit: number) {
    return [...this.rows.values()]
      .filter((r) => !since || (r.synced_at as string) > since)
      .sort((a, b) => (a.synced_at as string).localeCompare(b.synced_at as string))
      .slice(0, limit);
  }
  async push(rows: RemoteRow[]) {
    this.pushes += rows.length;
    for (const r of rows) {
      const key = `${r.kind}/${r.id}`;
      const old = this.rows.get(key);
      if (old && r.updated_at <= old.updated_at) continue;
      this.tick += 1;
      this.rows.set(key, { ...r, synced_at: new Date(1_700_000_000_000 + this.tick * 1000).toISOString() });
    }
  }
}

interface Snapshot {
  tables: Record<string, Record<string, unknown>[]>;
  state: string | null;
}
async function snapshot(): Promise<Snapshot> {
  const tables: Snapshot["tables"] = {};
  for (const k of SYNC_KINDS) tables[k] = await db.table(k).toArray();
  return { tables, state: store.get("dockin-sync") ?? null };
}
async function restore(s: Snapshot) {
  await resetAll();
  for (const k of SYNC_KINDS) if (s.tables[k].length) await db.table(k).bulkPut(s.tables[k]);
  if (s.state) store.set("dockin-sync", s.state);
  else store.delete("dockin-sync");
}
const emptyPhone = (): Snapshot => ({ tables: Object.fromEntries(SYNC_KINDS.map((k) => [k, []])), state: null });

beforeEach(async () => {
  await resetAll();
  clearSyncState();
  resetSyncStatus();
});

describe("sync", () => {
  it("uploads everything the first time a phone signs in", async () => {
    await saveProfile({ name: "Sachin", onboarded: true });
    const sub = await addSubject({ name: "Data Structures", code: "DSA" });
    await addTask({ title: "Lab record", subjectId: sub.id });
    await addExpense({ amount: 50, category: "food", date: "2026-10-02" });
    const remote = new FakeRemote();
    await syncOnce(remote, "u1");
    expect([...remote.rows.keys()].sort()).toEqual(
      expect.arrayContaining(["profile/me", `subjects/${sub.id}`]),
    );
    expect(remote.rows.size).toBe(4);
  });

  it("restores the account on a fresh phone", async () => {
    const remote = new FakeRemote();
    await addSubject({ name: "DBMS", code: "DBMS" });
    await addTask({ title: "Assignment 3" });
    await syncOnce(remote, "u1");

    await restore(emptyPhone());
    await syncOnce(remote, "u1");
    expect((await db.tasks.toArray())[0].title).toBe("Assignment 3");
    expect(await db.subjects.count()).toBe(1);
  });

  it("only pushes what changed since the last sync", async () => {
    const remote = new FakeRemote();
    const t = await addTask({ title: "One" });
    await addTask({ title: "Two" });
    await syncOnce(remote, "u1");
    const first = remote.pushes;
    await syncOnce(remote, "u1");
    expect(remote.pushes).toBe(first); // nothing new
    await new Promise((r) => setTimeout(r, 5));
    await updateTask(t.id, { title: "One (edited)" });
    await syncOnce(remote, "u1");
    expect(remote.pushes).toBe(first + 1);
  });

  it("keeps the newest edit when two phones disagree", async () => {
    const remote = new FakeRemote();
    const t = await addTask({ title: "Original" });
    await syncOnce(remote, "u1");
    const phoneA = await snapshot();

    // phone B (a copy) edits later
    await new Promise((r) => setTimeout(r, 5));
    await updateTask(t.id, { title: "Edited on B" });
    await syncOnce(remote, "u1");

    // phone A, still on the old copy, edits earlier than B and syncs afterwards
    await restore(phoneA);
    await db.tasks.update(t.id, { title: "Stale on A", updatedAt: (await db.tasks.get(t.id))!.updatedAt + 1 });
    await syncOnce(remote, "u1");
    expect((await db.tasks.get(t.id))?.title).toBe("Edited on B");
    expect(remote.rows.get(`tasks/${t.id}`)?.data.title).toBe("Edited on B");
  });

  it("carries deletions to other phones", async () => {
    const remote = new FakeRemote();
    const t = await addTask({ title: "Remove me" });
    await syncOnce(remote, "u1");
    const other = await snapshot();
    await new Promise((r) => setTimeout(r, 5));
    await deleteTask(t.id);
    await syncOnce(remote, "u1");
    await restore(other);
    await syncOnce(remote, "u1");
    expect((await db.tasks.get(t.id))?.deletedAt).toBeTruthy();
  });

  it("never mixes in another student's data on a shared phone", async () => {
    const remote = new FakeRemote();
    await addTask({ title: "Student one's task" });
    await syncOnce(remote, "u1");
    await syncOnce(new FakeRemote(), "u2"); // a different, empty account signs in
    expect(await db.tasks.count()).toBe(0);
  });

  it("pulls more than one page", async () => {
    const remote = new FakeRemote();
    for (let i = 0; i < 1500; i++) {
      remote.rows.set(`expenses/e${i}`, {
        kind: "expenses",
        id: `e${i}`,
        updated_at: 1000 + i,
        deleted_at: null,
        data: { amount: 1, category: "food", note: "", date: "2026-10-01", createdAt: 1, deletedAt: null },
        synced_at: new Date(1_700_000_000_000 + i * 1000).toISOString(),
      });
    }
    await syncOnce(remote, "u1");
    expect(await db.expenses.count()).toBe(1500);
  });

  it("reports an error and keeps local data when the network fails", async () => {
    const bad: Remote = {
      pull: async () => {
        throw new Error("offline");
      },
      push: async () => {},
    };
    await addTask({ title: "Still here" });
    await syncOnce(bad, "u1");
    const { getSyncStatus } = await import("@/lib/sync");
    expect(getSyncStatus().state).toBe("error");
    expect(await db.tasks.count()).toBe(1);
  });
});

describe("a server that does not know a new kind yet", () => {
  /** Refuses dues, like a database the udhaar migration has not run on. */
  class OldServer extends FakeRemote {
    async push(rows: RemoteRow[]) {
      if (rows.some((r) => r.kind === "dues")) throw new Error('violates check constraint "sync_records_kind_check"');
      return super.push(rows);
    }
  }

  it("still backs up everything else, and tries the new kind again later", async () => {
    const { getSyncStatus } = await import("@/lib/sync");
    const old = new OldServer();
    await addExpense({ amount: 60, category: "food", date: "2026-11-07" });
    await addDue({ person: "Rahul", amount: 100, dir: "owed", date: "2026-11-07" });
    await syncOnce(old, "u1");
    expect(getSyncStatus().state).toBe("idle");
    expect([...old.rows.values()].some((r) => r.kind === "expenses")).toBe(true);

    // The migration runs; the next sync sends the udhaar that was held back.
    const upgraded = new FakeRemote();
    upgraded.rows = old.rows;
    await syncOnce(upgraded, "u1");
    expect([...upgraded.rows.values()].some((r) => r.kind === "dues")).toBe(true);
  });
});

describe("background sync spacing", () => {
  it("spreads phones ±20% around the base so they never sync in lockstep", async () => {
    const { nextDelay } = await import("@/lib/sync");
    expect(nextDelay(300_000, 0)).toBe(240_000);
    expect(nextDelay(300_000, 0.5)).toBe(300_000);
    expect(nextDelay(300_000, 0.999)).toBeLessThan(360_000);
  });
});

describe("tasks that make themselves (LMS) after a logout", () => {
  const item = { id: 70, instance: 7, module: "assign", name: "Lab 7: Joins", course: "DBMS (CSET200)", due: Math.floor(Date.now() / 1000) + 3 * 86400, url: "", overdue: false, action: "" };

  it("a deleted or finished LMS task stays deleted/finished on the next login, even if the LMS answers first", async () => {
    const { importLms, resetImportMemo } = await import("@/lib/college");
    const remote = new FakeRemote();
    // Phone 1: the LMS adds it, I delete one and tick one off, it syncs.
    resetImportMemo();
    await importLms({ lms: { connected: true, syncedAt: 1, items: [item, { ...item, id: 71, instance: 8, name: "Quiz 2" }] } });
    await deleteTask("lms-assign-7");
    await updateTask("lms-assign-8", { done: true, doneAt: Date.now() });
    await syncOnce(remote, "u1");

    // Logout wipes the phone; on login the LMS answers BEFORE the cloud pull.
    await restore(emptyPhone());
    clearSyncState();
    resetSyncStatus();
    resetImportMemo();
    await importLms({ lms: { connected: true, syncedAt: 2, items: [item, { ...item, id: 71, instance: 8, name: "Quiz 2" }] } });
    await syncOnce(remote, "u1");

    const a = await db.tasks.get("lms-assign-7");
    const b = await db.tasks.get("lms-assign-8");
    expect(a?.deletedAt).toBeTruthy();
    expect(b?.done).toBe(true);
    // and the cloud still says so
    expect(remote.rows.get("tasks/lms-assign-7")?.deleted_at).toBeTruthy();
  });

  it("an untouched LMS task is not uploaded as if I had changed it", async () => {
    const { importLms, resetImportMemo } = await import("@/lib/college");
    resetImportMemo();
    await importLms({ lms: { connected: true, syncedAt: 3, items: [item] } });
    const remote = new FakeRemote();
    await syncOnce(remote, "u1");
    expect(remote.rows.has("tasks/lms-assign-7")).toBe(false);
  });
});
