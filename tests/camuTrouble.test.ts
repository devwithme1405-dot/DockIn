import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CamuState } from "@/lib/native";

vi.stubEnv("CAMU_ENC_KEY", Buffer.alloc(32, 7).toString("base64"));
const { seal } = await import("@/server/vault");

// ---- the server: one student's row, and MyCamu ------------------------------------

const row: Record<string, unknown> = {};
const db = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { ...row } }) }) }), update: (v: object) => ({ eq: async () => void Object.assign(row, v) }) }) };
vi.mock("@/server/db", () => ({ serviceDb: () => db }));

const ids = { loggedInId: "l", stuId: "a".repeat(24), inId: "", cmProgId: "p", prId: "", crId: "", deptId: "", semId: "S3", acYr: "", isFE: false, name: "S", semName: "" };
const HOUR = 3600_000;
let live = "connect.sid=1";
let sem = "S3";
let logins = 0;
let answer: (path: string, body: string) => Response | null = () => null;
const calls: string[] = [];
const json = (output: unknown, headers = {}) => new Response(JSON.stringify({ output }), { headers });

async function camu(url: string, init: RequestInit): Promise<Response> {
  const path = url.replace("https://student.bennetterp.camu.in", "");
  calls.push(path);
  const special = answer(path, String(init.body ?? ""));
  if (special) return special;
  if (path === "/login/validate") {
    await new Promise((r) => setTimeout(r, 20));
    live = `connect.sid=n${++logins}`;
    return json({ data: { logindetails: { _id: "l", Student: [{ StuID: ids.stuId }] }, progressionData: [{ StuID: ids.stuId, SemID: sem }] } }, { "set-cookie": `${live}; Path=/` });
  }
  if ((init.headers as Record<string, string>).Cookie !== live) return new Response("", { status: 401 });
  if (path.includes("getDtaForStupage")) return json({ data: { aSubjectList: String(init.body).includes(sem) ? [{ SubjId: "s1" }] : [] } });
  return json({ data: [] });
}

/** Fresh modules each time: how often MyCamu has been silent is remembered between requests. */
async function server() {
  vi.resetModules();
  return { ...(await import("@/server/camu/session")), ...(await import("@/server/camu/client")) };
}
beforeEach(() => {
  live = "connect.sid=1";
  sem = "S3";
  logins = 0;
  calls.length = 0;
  answer = () => null;
  Object.assign(row, { user_id: "u", email: "p", pwd_enc: seal("x"), ids, session_enc: seal(live), session_at: new Date(Date.now() - HOUR).toISOString(), last_ok: "2026-12-01" });
  vi.stubGlobal("fetch", camu);
});
afterEach(() => vi.unstubAllGlobals());

describe("the server, when MyCamu misbehaves", () => {
  it("three questions on an ended session: one sign-in, three answers", async () => {
    const s = await server();
    live = "gone";
    const all = await Promise.all([s.semesterAttendance("u"), s.withCamu("u", s.passes), s.withCamu("u", s.messMenu)]);
    expect(all[0]).toMatchObject({ aSubjectList: [{ SubjId: "s1" }] });
    expect(logins).toBe(1);
  });

  it("a new semester is found by signing in again, but not on every request", async () => {
    const s = await server();
    sem = "S4";
    expect(await s.semesterAttendance("u")).toEqual({ aSubjectList: [] });
    expect(logins).toBe(0);
    row.session_at = new Date(Date.now() - 13 * HOUR).toISOString();
    expect(await s.semesterAttendance("u")).toMatchObject({ aSubjectList: [{ SubjId: "s1" }] });
    expect(logins).toBe(1);
  });

  it("reads are asked twice, a pass is sent once", async () => {
    const s = await server();
    let n = 0;
    answer = () => (n++ === 0 ? new Response("", { status: 502 }) : null);
    expect(await s.withCamu("u", s.attendance)).toMatchObject({ aSubjectList: [{ SubjId: "s1" }] });
    answer = (p) => {
      if (p === "/api/Leave/crtLv") throw new Error("reset");
      return null;
    };
    await expect(s.withCamu("u", (x) => s.createDayOut(x, { day: "2027-01-05", from: "15:00", to: "18:00", reason: "Market" }))).rejects.toMatchObject({ kind: "network" });
    expect(calls.filter((p) => p === "/api/Leave/crtLv").length).toBe(1);
  }, 15_000);

  it("when MyCamu is down, the crowd is answered at once, and it is noticed when it is back", async () => {
    const s = await server();
    answer = () => {
      throw new Error("no route");
    };
    for (let i = 0; i < 8; i++) await s.withCamu("u", s.passes).catch(() => {});
    const before = calls.length;
    for (let i = 0; i < 500; i++) await expect(s.withCamu("u", s.passes)).rejects.toMatchObject({ kind: "network" });
    expect(calls.length - before).toBeLessThanOrEqual(2);
    answer = () => null;
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 11_000);
    expect(await s.withCamu("u", s.passes)).toEqual([]);
    vi.restoreAllMocks();
  }, 30_000);
});

// ---- the iPhone and the browser -----------------------------------------------------

const web = vi.hoisted(() => ({ attendance: vi.fn(), timetable: vi.fn(), mess: vi.fn(), history: vi.fn() }));
vi.mock("@/lib/camu/web", () => {
  class CamuWebError extends Error {
    constructor(
      m: string,
      readonly kind = "camu",
      readonly needsLink = false,
    ) {
      super(m);
    }
  }
  return { camuWeb: web, CamuWebError };
});
const { fetchWebCamu } = await import("@/lib/camu/webSync");
const { CamuWebError } = await import("@/lib/camu/web");

const HERE: CamuState = {
  connected: true,
  syncedAt: 1,
  overall: { pct: 80, present: 8, total: 10 },
  subjects: [{ id: "s1", code: "C", name: "DBMS", present: 8, total: 10, absent: 2, leave: 0, duty: 0, pct: 80 }],
  history: { s1: [{ date: "2026-12-01", from: "09:25", to: "10:20", present: true, leave: "" }] },
  historyAt: Date.now(),
  cafeteria: { qr: "QR-1", meals: [] },
};
const kept = (s: CamuState) => {
  expect(s.subjects).toHaveLength(1);
  expect(s.overall?.total).toBe(10);
  expect(s.cafeteria?.qr).toBe("QR-1");
  expect(s.history?.s1).toHaveLength(1);
};

describe("the web app, when MyCamu misbehaves", () => {
  beforeEach(() => {
    web.attendance.mockResolvedValue(null);
    web.timetable.mockResolvedValue([[], null, []]);
    web.mess.mockResolvedValue({ menu: null, qr: null });
    web.history.mockResolvedValue([]);
  });

  it("no subjects between semesters: last ones stay, no error", async () => {
    for (const none of [null, {}, { aSubjectList: [] }, [], "x"]) {
      web.attendance.mockResolvedValue(none);
      const s = await fetchWebCamu(HERE, true);
      kept(s);
      expect(s.error).toBeUndefined();
    }
  });
  it("one refused, or unreachable, does not hold back the rest", async () => {
    for (const kind of ["camu", "network", "server"]) {
      web.attendance.mockRejectedValue(new CamuWebError("no", kind));
      web.mess.mockResolvedValue({ menu: null, qr: { prQrCd: "QR-2" } });
      const s = await fetchWebCamu(undefined, true);
      expect(s).toMatchObject({ connected: true, expired: false, cafeteria: { qr: "QR-2" } });
      expect(s.error).toMatch(/attendance/);
    }
  });
  it("nothing came: it throws, so what is here is left alone", async () => {
    for (const f of [web.attendance, web.timetable, web.mess]) f.mockRejectedValue(new CamuWebError("no", "network"));
    await expect(fetchWebCamu(HERE, true)).rejects.toThrow();
  });
  it("the password was changed: asked to connect again, with the figures still there", async () => {
    web.attendance.mockRejectedValue(new CamuWebError("Connect MyCamu again.", "credentials", true));
    const s = await fetchWebCamu(HERE, true);
    kept(s);
    expect(s.expired).toBe(true);
    expect(await fetchWebCamu(undefined, true)).toEqual({ connected: false });
  });
  it("a thousand random answers: never a crash, never a loss", async () => {
    const junk = [null, undefined, 0, 3, "", "x", [], {}, [null, null, null], [[null, 3, "x", {}]], [{ Periods: [null], Holiday: [{}] }], { aSubjectList: [null, 3, {}] }, { aSubjectList: "x" }, { menu: 3, qr: "x" }, { menu: { oMealList: [null, {}] }, qr: {} }, { menu: [], qr: null }];
    let seed = 7;
    const pick = () => junk[(seed = (seed * 16807) % 2147483647) % junk.length];
    for (let i = 0; i < 1000; i++) {
      for (const f of [web.attendance, web.timetable, web.mess, web.history]) f.mockImplementation(async () => pick());
      const s = await fetchWebCamu(HERE, i % 2 === 0);
      expect(s.connected).toBe(true);
      expect(s.subjects?.length).toBeGreaterThan(0);
      expect(s.cafeteria?.qr).toBeTruthy();
    }
  });
});
