import { beforeEach, describe, expect, it, vi } from "vitest";

/** A pretend database: who may write where, and what was written. */
const [A, B] = ["00000000-0000-4000-8000-00000000000a", "00000000-0000-4000-8000-00000000000b"];
const dm = `d:${A}:${B}`;
const world = { friends: true, banned: false, messages: new Map<string, Record<string, unknown>>(), reads: new Map<string, string>(), pushed: [] as { token: string; message: { data?: Record<string, string> } }[] };
const later: (() => unknown)[] = [];

vi.mock("next/server", async (o) => ({ ...(await o<typeof import("next/server")>()), after: (f: () => unknown) => void later.push(f) }));
vi.mock("@/server/push/fcm", async (o) => ({
  ...(await o<typeof import("@/server/push/fcm")>()),
  account: () => ({ project_id: "p", client_email: "e", private_key: "k" }),
  phonesOf: async (_sb: unknown, people: string[]) => people.map((u) => ({ token: `phone-${u}`, user_id: u, caps: "data1,act1" })),
  sendToPhones: async (_sb: unknown, _a: unknown, list: typeof world.pushed) => (world.pushed.push(...list), { sent: list.map((l) => l.token), errors: {} }),
}));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    rpc: async (f: string) => ({ data: f === "can_use_thread" ? world.friends : f === "is_banned" ? world.banned : true, error: null }),
    from: (t: string) => {
      const q: Record<string, unknown> = {};
      const where: Record<string, unknown> = {};
      const answer = () =>
        t === "messages"
          ? { ...world.messages.get(where.id as string), created_at: new Date().toISOString() }
          : t === "thread_reads"
            ? world.reads.has(`${where.user_id}|${where.thread}`)
              ? { read_at: world.reads.get(`${where.user_id}|${where.thread}`) }
              : null
            : { name: "Yash", avatar: "p:abcdefghij12" };
      Object.assign(q, {
        select: () => q,
        eq: (k: string, v: unknown) => ((where[k] = v), q),
        in: () => q,
        maybeSingle: async () => ({ data: answer(), error: null }),
        then: (ok: (v: unknown) => unknown) => ok({ data: [], error: null }),
        upsert: (row: Record<string, string>) => {
          if (t === "thread_reads") world.reads.set(`${row.user_id}|${row.thread}`, row.read_at);
          const made = t === "messages" && !world.messages.has(row.id);
          if (made) world.messages.set(row.id, row);
          const done = { data: made ? [{ id: row.id, created_at: new Date().toISOString() }] : [], error: null };
          return { select: async () => done, then: (ok: (v: unknown) => unknown) => ok(done) };
        },
      });
      return q;
    },
  }),
}));
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://x.supabase.co";
process.env.SUPABASE_SERVICE_ROLE_KEY = "service-secret";
const { POST } = await import("@/app/api/push/act/route");
const { actionTicket, deliveryTicket } = await import("@/server/push/ticket");

const id = (n: number) => `00000000-0000-4000-8000-0000000001${String(n).padStart(2, "0")}`;
const ask = (b: Record<string, unknown>) => POST(new Request("http://x/api/push/act", { method: "POST", body: JSON.stringify(b) }));
const ticket = (over: Record<string, unknown> = {}) => {
  const at = (over.at as string) ?? new Date().toISOString();
  return { uid: A, thread: dm, at, act: actionTicket("service-secret", A, dm, at), ...over };
};
beforeEach(() => {
  Object.assign(world, { friends: true, banned: false, messages: new Map(), reads: new Map(), pushed: [] });
  later.length = 0;
});

describe("answering a chat from its notification", () => {
  it("a reply is written as that person, marks the chat read and tells the friend, who can answer too", async () => {
    expect((await ask({ do: "reply", ...ticket(), id: id(1), text: "  aa raha hu " })).status).toBe(200);
    expect(world.messages.get(id(1))).toMatchObject({ author: A, thread: dm, body: "aa raha hu", kind: "text" });
    expect(world.reads.has(`${A}|${dm}`)).toBe(true);
    for (const f of later) await f();
    expect(world.pushed.map((p) => p.token)).toEqual([`phone-${B}`]);
    const d = world.pushed[0].message.data!;
    expect(d).toMatchObject({ who: "Yash", words: "aa raha hu", pic: "https://x.supabase.co/storage/v1/object/public/avatars/a/abcdefghij12.jpg" });
    expect(d.act).toBe(actionTicket("service-secret", B, dm, d.at));
  });

  it("the same reply tried again is one message, and rings nobody twice", async () => {
    const t = ticket();
    await ask({ do: "reply", ...t, id: id(2), text: "ok" });
    const told = later.length;
    expect(await (await ask({ do: "reply", ...t, id: id(2), text: "ok" })).json()).toEqual({ ok: true, again: true });
    expect(world.messages.size).toBe(1);
    expect(later.length).toBe(told);
  });

  it("no longer friends, or suspended: nothing is sent", async () => {
    world.friends = false;
    expect((await ask({ do: "reply", ...ticket(), id: id(3), text: "hi" })).status).toBe(403);
    Object.assign(world, { friends: true, banned: true });
    expect((await ask({ do: "reply", ...ticket(), id: id(3), text: "hi" })).status).toBe(403);
    expect(world.messages.size).toBe(0);
  });

  it("only its own ticket works: not another chat's, not a delivery receipt, not an old one", async () => {
    const at = new Date().toISOString();
    expect((await ask({ do: "read", ...ticket({ thread: "g:other" }) })).status).toBe(403);
    expect((await ask({ do: "read", ...ticket({ uid: B }) })).status).toBe(403);
    expect((await ask({ do: "read", ...ticket({ at, act: deliveryTicket("service-secret", A, dm, at) }) })).status).toBe(403);
    expect((await ask({ do: "read", ...ticket({ at: new Date(Date.now() - 4 * 86400_000).toISOString() }) })).status).toBe(410);
    expect(world.reads.size).toBe(0);
  });

  it("mark as read never moves the mark back", async () => {
    const now = new Date().toISOString();
    world.reads.set(`${A}|${dm}`, now);
    expect((await ask({ do: "read", ...ticket({ at: new Date(Date.now() - 3600_000).toISOString() }) })).status).toBe(200);
    expect(world.reads.get(`${A}|${dm}`)).toBe(now);
  });
});
