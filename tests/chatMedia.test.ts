import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const server = { upload: null as string | null, files: [] as string[], removed: [] as string[][], rows: new Map<string, Record<string, unknown>>() };
vi.mock("@/lib/supabase", () => ({
  signedInId: async () => "me",
  getSupabase: () => ({
    storage: {
      from: () => ({
        upload: async (path: string) => {
          if (server.upload) return { error: { message: server.upload } };
          if (server.files.includes(path)) return { error: { message: "The resource already exists" } };
          server.files.push(path);
          return { error: null };
        },
        remove: async (p: string[]) => (server.removed.push(p), { error: null }),
      }),
    },
    from: (t: string) =>
      t !== "messages"
        ? { upsert: async () => ({ error: null }) }
        : {
            upsert: (row: Record<string, unknown>) => ({ abortSignal: async () => (server.rows.set(row.id as string, { ...row, author: "me", created_at: new Date().toISOString(), deleted_at: null }), { error: null }) }),
            update: () => ({ eq: async () => ({ error: null }) }),
            select: () => ({ eq: (_k: string, id: string) => ({ abortSignal: () => ({ maybeSingle: async () => ({ data: server.rows.get(id) ?? null }) }) }) }),
          },
    rpc: () => ({ abortSignal: async () => ({ error: null }) }),
  }),
}));
vi.mock("@/lib/push", () => ({ notifyPush: vi.fn() }));
vi.stubGlobal("window", new EventTarget());
vi.stubGlobal("document", Object.assign(new EventTarget(), { visibilityState: "visible" }));
const { db } = await import("@/lib/db");
const chat = await import("@/lib/chat");
const { barsOf } = await import("@/lib/chat/media");
const { gist, listTime } = await import("@/components/chat/words");

const photo = { blob: new Blob(["x"], { type: "image/jpeg" }), w: 4, h: 3, tiny: "data:image/jpeg;base64,x" };
const all = () => db.messages.toArray();
beforeEach(async () => {
  await db.messages.clear();
  Object.assign(server, { upload: null, files: [], removed: [], rows: new Map() });
});

describe("photos and voice messages", () => {
  it("the file goes into the chat's own folder before the message does", async () => {
    await chat.sendPhoto("d:a:me", photo, "dekh");
    await chat.flushOutbox();
    const [m] = await all();
    expect(server.files).toEqual([m.data!.path]);
    expect(m.data!.path).toMatch(/^d_a_me\/[0-9a-f-]{36}\/photo\.jpg$/);
    expect([...server.rows.values()][0]).toMatchObject({ kind: "file", body: "dekh", data: { type: "image/jpeg", w: 4, h: 3 } });
    expect(m.pending).toBeFalsy();
  });

  it("no network for the photo: it waits, and words typed after it do not", async () => {
    server.upload = "Failed to fetch";
    await chat.sendPhoto("d:a:me", photo);
    await chat.sendMessage("d:a:me", "net slow hai");
    await chat.flushOutbox();
    expect([...server.rows.values()].map((r) => r.body)).toEqual(["net slow hai"]);
    expect((await all()).find((m) => m.kind === "file")).toMatchObject({ pending: true, upload: true });
    server.upload = null;
    await chat.flushOutbox();
    expect(server.rows.size).toBe(2);
  });

  it("a server that takes no photos yet: not sent, and sending again works once it does", async () => {
    server.upload = "mime type image/jpeg is not supported";
    await chat.sendPhoto("d:a:me", photo);
    await chat.flushOutbox();
    const [m] = await all();
    expect(m.failed).toBe(true);
    server.upload = null;
    await chat.retryMessage(m);
    expect(server.files.length).toBe(1);
  });

  it("deleted for everyone: the file goes as well", async () => {
    await chat.sendPhoto("d:a:me", photo);
    await chat.flushOutbox();
    const [m] = await all();
    await chat.unsendMessage(m.id);
    expect(server.removed).toEqual([[m.data!.path]]);
  });

  it("a recording becomes 44 bars, the loudest one full", () => {
    const bars = barsOf(Array.from({ length: 300 }, (_, i) => (i === 150 ? 60 : 20)));
    expect(bars).toHaveLength(44);
    expect(Math.max(...bars)).toBe(99);
    expect(barsOf([])).toHaveLength(44);
    // A silent one is flat, not blown up to look loud.
    expect(Math.max(...barsOf([1, 1, 1]))).toBeLessThan(15);
  });
});

it("a list says what was sent, and when", () => {
  const m = (data: object, body = "") => ({ id: "1", thread: "t", author: "a", body, kind: "file", createdAt: 0, data }) as never;
  expect(gist(m({ type: "image/jpeg" }))).toBe("Photo");
  expect(gist(m({ type: "image/jpeg" }, "sunset"))).toBe("sunset");
  expect(gist(m({ type: "audio/webm" }))).toBe("Voice message");
  const now = new Date(2027, 0, 5, 9, 0).getTime();
  expect(listTime(new Date(2027, 0, 5, 0, 5).getTime(), now)).toMatch(/12:05/);
  expect(listTime(new Date(2027, 0, 4, 23, 59).getTime(), now)).toBe("Yesterday");
  expect(listTime(new Date(2027, 0, 1, 9).getTime(), now)).toBe("Fri");
  expect(listTime(new Date(2026, 11, 20).getTime(), now)).toMatch(/20 Dec.*26/);
});
