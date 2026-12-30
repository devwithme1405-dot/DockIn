import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

const db = { user: null as string | null, rate: [] as unknown[], rateAnswer: { data: true as unknown, error: null as { code: string; message: string } | null } };
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    auth: { getUser: async () => ({ data: { user: db.user ? { id: db.user } : null } }) },
    rpc: async (name: string, args: unknown) => (db.rate.push([name, args]), db.rateAnswer),
  }),
}));
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://x.supabase.co";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
process.env.SUPABASE_SERVICE_ROLE_KEY = "service";
process.env.CAMU_ENC_KEY = "ab".repeat(32);

const { endpoint, Refusal, wording } = await import("@/server/http");
const { allowHere } = await import("@/server/limits");
const { redact } = await import("@/server/log");
const { seal, open } = await import("@/server/vault");
const { isPushService } = await import("@/server/push/web");
const { jsonIn } = await import("@/server/ai");

const post = (body: string, headers: Record<string, string> = {}) => new Request("http://x/api", { method: "POST", body, headers: { authorization: "Bearer good", ...headers } });
const quiet = vi.spyOn(console, "error").mockImplementation(() => {});

describe("every API route", () => {
  beforeEach(() => {
    db.user = "me";
    db.rateAnswer = { data: true, error: null };
    quiet.mockClear();
  });
  const route = endpoint({ name: "t", who: "student", say: wording.text, body: z.object({ n: z.number() }), maxBytes: 100 }, async ({ me, body }) => ({ ok: true, me, n: body.n }));

  it("knows who is calling", async () => {
    expect(await (await route(post('{"n":1}'))).json()).toEqual({ ok: true, me: "me", n: 1 });
  });
  it("turns nobody away with 401, before reading anything", async () => {
    db.user = null;
    expect((await route(post("not json"))).status).toBe(401);
    expect((await route(new Request("http://x/api", { method: "POST", body: '{"n":1}' }))).status).toBe(401);
  });
  it("refuses the wrong shape, broken JSON and too much of it", async () => {
    expect((await route(post('{"n":"1"}'))).status).toBe(400);
    expect((await route(post("{"))).status).toBe(400);
    expect((await route(post(JSON.stringify({ n: 1, pad: "x".repeat(200) })))).status).toBe(413);
  });
  it("counts a body that lies about its length", async () => {
    const stream = new ReadableStream({ pull: (c) => c.enqueue(new Uint8Array(64)) });
    const req = new Request("http://x/api", { method: "POST", body: stream, headers: { authorization: "Bearer good" }, duplex: "half" } as RequestInit);
    expect((await route(req)).status).toBe(413);
  });
  it("never repeats an inner error to the caller, but logs it with the same id and no secrets", async () => {
    const bad = endpoint({ name: "bad", who: "student", say: wording.text }, async () => {
      throw new Error('relation "camu_creds" password=hunter2 Bearer abc.def');
    });
    const res = await bad(post(""));
    const text = JSON.stringify(await res.json());
    expect(res.status).toBe(500);
    expect(text).not.toMatch(/camu_creds|hunter2/);
    const logged = String(quiet.mock.calls[0][0]);
    expect(logged).toContain(/\((\w{8})\)/.exec(text)![1]);
    expect(logged).not.toMatch(/hunter2|abc\.def/);
  });
  it("passes a refusal on as it is", async () => {
    const no = endpoint({ name: "no", who: "student", say: wording.text }, async () => {
      throw new Refusal(409, { ok: false, error: "x" });
    });
    const res = await no(post(""));
    expect([res.status, await res.json()]).toEqual([409, { ok: false, error: "x" }]);
  });
  it("stops at its limit, counted for all servers together", async () => {
    const few = endpoint({ name: "few", who: "student", say: wording.push, limit: { times: 5, secs: 60 } }, async () => ({ ok: true }));
    expect((await few(post(""))).status).toBe(200);
    expect(db.rate.at(-1)).toEqual(["rate_ok", { p_key: "few:me", p_limit: 5, p_secs: 60 }]);
    db.rateAnswer = { data: false, error: null };
    expect((await few(post(""))).status).toBe(429);
  });
  it("does not punish anyone when the counter itself is broken", async () => {
    db.rateAnswer = { data: null, error: { code: "PGRST202", message: "none" } };
    const f = endpoint({ name: "broken", who: "student", say: wording.push, limit: { times: 5, secs: 60 } }, async () => ({ ok: true }));
    expect((await f(post(""))).status).toBe(200);
  });
});

describe("limits on one machine", () => {
  it("let so many through, then none until the time is up", () => {
    const at = Date.now();
    expect([1, 2, 3].map(() => allowHere("k", 2, 10, at))).toEqual([true, true, false]);
    expect(allowHere("k", 2, 10, at + 10_001)).toBe(true);
  });
});

describe("the vault", () => {
  it("opens what it locked, never the same twice", () => {
    const [a, b] = [seal("p@ss"), seal("p@ss")];
    expect(a).not.toBe(b);
    expect([open(a), open(b)]).toEqual(["p@ss", "p@ss"]);
  });
  it("opens nothing that was changed", () => {
    const [iv, body, tag] = seal("p@ss").split(":");
    const other = Buffer.from(body, "base64");
    other[0] ^= 1;
    expect(open(`${iv}:${other.toString("base64")}:${tag}`)).toBeNull();
    // A shortened tag is easier to guess, and is not taken.
    expect(open(`${iv}:${body}:${Buffer.from(tag, "base64").subarray(0, 4).toString("base64")}`)).toBeNull();
    expect(open("junk")).toBeNull();
  });
});

describe("web push addresses", () => {
  it("are the browsers' own services and nothing else", () => {
    for (const ok of ["https://fcm.googleapis.com/fcm/send/x", "https://web.push.apple.com/x", "https://updates.push.services.mozilla.com/wpush/v2/x", "https://wns2-pn1p.notify.windows.com/w/?token=x"]) expect(isPushService(ok), ok).toBe(true);
    for (const no of ["http://fcm.googleapis.com/x", "https://169.254.169.254/latest/meta-data", "https://localhost/x", "https://fcm.googleapis.com.evil.com/x", "https://evil.com/fcm.googleapis.com", "https://a@fcm.googleapis.com/x", "https://fcm.googleapis.com:8080/x", "x"]) expect(isPushService(no), no).toBe(false);
  });
});

describe("small things", () => {
  it("hides secrets in logs", () => {
    expect(redact('token: "abcdef" password=xyz eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig')).not.toMatch(/abcdef|xyz|eyJ/);
  });
  it("finds the JSON in whatever the model wrapped it in", () => {
    expect(jsonIn({ content: '```json\n{"a":1}\n```' })).toEqual({ a: 1 });
    expect(jsonIn({ content: "no" })).toBeNull();
  });
});
