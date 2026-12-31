import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.stubEnv("CAMU_ENC_KEY", Buffer.alloc(32, 7).toString("base64"));
const { attendance, createDayOut, createLeave, enrollmentIn, login } = await import("@/server/camu/client");
const { prove, readTicket } = await import("@/server/camu/proof");
const { whoIn, plan, ClaimBody } = await import("@/server/identity");

const s = { cookie: "connect.sid=1", ids: { loggedInId: "l", stuId: "a".repeat(24), inId: "i", cmProgId: "p", prId: "", crId: "", deptId: "", semId: "", acYr: "", isFE: false, name: "SACHIN KUMAR", semName: "" } };
const json = (output: unknown) => new Response(JSON.stringify({ output }), { headers: { "content-type": "application/json" } });
const pass = (more = {}) => ({ _id: "x", passTyCode: "DOP", frdt: "2026-12-31T15:00:00.000Z", todt: "2026-12-31T18:00:00.000Z", status: "ACT", prntAp: "PNDNG", ...more });
const out = { day: "2026-12-31", from: "15:00", to: "18:00", reason: "Market" };

/** MyCamu, answering each path in turn. */
const camu = vi.fn<(path: string, init: RequestInit) => Response>();
beforeEach(() => {
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => camu(url.replace("https://student.bennetterp.camu.in", ""), init));
  vi.useFakeTimers({ toFake: ["setTimeout"], shouldAdvanceTime: true, advanceTimeDelta: 500 });
});
afterEach(() => {
  camu.mockReset();
  vi.useRealTimers();
});
const sends = () => camu.mock.calls.filter(([p]) => p === "/api/Leave/crtLv").length;

describe("a MyCamu session that has ended", () => {
  it("is noticed however MyCamu says it, never taken for an empty answer", async () => {
    for (const r of [() => new Response(null, { status: 302, headers: { location: "/login" } }), () => new Response("<!DOCTYPE html><html>login</html>"), () => new Response("", { status: 401 })]) {
      camu.mockImplementation(r);
      await expect(attendance(s)).rejects.toMatchObject({ kind: "expired" });
      await expect(createDayOut(s, out)).rejects.toMatchObject({ kind: "expired" });
    }
    expect(sends()).toBe(0);
  });
});

describe("making a pass", () => {
  it("is made only when MyCamu lists it, even if the answer said duplicate", async () => {
    let listed: unknown[] = [];
    camu.mockImplementation((p) => {
      if (p !== "/api/Leave/crtLv") return json({ data: listed });
      listed = [pass()];
      return json({ data: { code: "DUP_GATEPASS_EXISTS" } });
    });
    expect(await createDayOut(s, out)).toMatchObject({ made: true, already: false, record: { _id: "x" } });
  });

  it("is not sent twice", async () => {
    camu.mockImplementation(() => json({ data: [pass()] }));
    expect(await createDayOut(s, out)).toMatchObject({ made: true, already: true });
    expect(sends()).toBe(0);
  });

  it("a cancelled one does not count, and MyCamu's no comes back in its words", async () => {
    camu.mockImplementation((p) => (p === "/api/Leave/crtLv" ? json({ data: null, errors: { message: "31-Dec-2026" } }) : json({ data: [pass({ status: "CNCL" })] })));
    expect(await createDayOut(s, out)).toEqual({ made: false, code: "ERRORS", message: "31-Dec-2026" });
    expect(sends()).toBe(1);
  });

  it("a leave uploads its screenshot twice, each id in its own list", async () => {
    let n = 0;
    camu.mockImplementation((p) => (p === "/camuattchment/getappfile" ? json({ data: { _id: `f${++n}` } }) : json({ data: [] })));
    await createLeave(s, { fromDay: "2026-12-31", from: "10:00", toDay: "2027-01-03", to: "18:00", reason: "Home", file: { name: "my mail.jpg", type: "image/jpeg", data: new Uint8Array([1, 2]) } });
    const body = JSON.parse(String(camu.mock.calls.find(([p]) => p === "/api/Leave/crtLv")![1].body));
    expect(body).toMatchObject({ passTy: "LEAVE_OUT_PASS", Attachments: [{ AttchName: "my_mail.jpg", AttchID: "f1" }], atcmnt: [{ atchNm: "my_mail.jpg", atchId: "f2" }] });
    const up = camu.mock.calls.find(([p]) => p === "/camuattchment/getappfile")![1];
    expect((up.headers as Record<string, string>)["Content-Type"]).toBeUndefined();
  });

  it("a leave without one never leaves the server", async () => {
    await expect(createLeave(s, { fromDay: "2026-12-31", from: "10:00", toDay: "2027-01-03", to: "18:00", reason: "Home", file: { name: "", type: "image/jpeg", data: new Uint8Array() } })).rejects.toThrow(/screenshot/);
    expect(camu).not.toHaveBeenCalled();
  });
});

describe("who MyCamu says it is", () => {
  it("reads the enrollment from a named field, an email, or the only one there is", () => {
    expect(enrollmentIn({}, { RollNo: "s25cseu0155" })).toBe("S25CSEU0155");
    expect(enrollmentIn({}, { Email: "parent@gmail.com" }, { EmailId: "S25CSEU0155@bennett.edu.in" })).toBe("S25CSEU0155");
    expect(enrollmentIn({ a: { b: ["S25CSEU0155"] }, c: "s25cseu0155@bennett.edu.in" })).toBe("S25CSEU0155");
    expect(enrollmentIn({ a: "S25CSEU0155", b: "S25CSEU0156" })).toBe("");
    expect(enrollmentIn({ course: "CSET207" })).toBe("");
  });

  const signIn = () =>
    new Response(JSON.stringify({ output: { data: { logindetails: { _id: "l", Student: [{ StuID: "a".repeat(24), EnrollmentNo: "S25CSEU0155" }] }, progressionData: [{ StuID: "a".repeat(24), FNa: "SACHIN", LNa: "KUMAR" }] } } }), { headers: { "set-cookie": "connect.sid=abc; Path=/" } });

  it("a wrong password is a wrong password", async () => {
    camu.mockImplementation(() => new Response(JSON.stringify({ output: { errors: "Invalid credentials" } }), { headers: { "set-cookie": "connect.sid=abc" } }));
    await expect(login("a@b.c", "x")).rejects.toMatchObject({ kind: "credentials", message: "Invalid credentials" });
  });

  it("the slip carries it, hides the password, wears out and cannot be written by a phone", async () => {
    camu.mockImplementation(signIn);
    const w = (await prove("p@x.in", "secret-pass"))!;
    expect(w).toMatchObject({ enrollment: "S25CSEU0155", stuId: "a".repeat(24), name: "SACHIN KUMAR" });
    expect(w.ticket).not.toContain("secret-pass");
    expect(readTicket(w.ticket)?.enrollment).toBe("S25CSEU0155");
    expect(readTicket(w.ticket, Date.now() + 21 * 60_000)).toBeNull();
    expect(readTicket(`${w.ticket.slice(0, -6)}AAAAA=`)).toBeNull();
    // With a slip, what the message itself claims does not count.
    expect(whoIn(ClaimBody.parse({ enrollment: "S25CSEU9999", stuId: "b".repeat(24), ticket: w.ticket }))?.claim.enrollment).toBe("S25CSEU0155");
    expect(whoIn(ClaimBody.parse({ enrollment: "S25CSEU9999", stuId: "b".repeat(24), ticket: "made-up" }))).toBeNull();
  });

  it("only what MyCamu told the server moves an account that is in use", () => {
    const f = { byStu: null, byEnr: null, nameHolder: "other", holderActive: true };
    expect(plan(f, "me", false)).toMatchObject({ do: "refuse", code: "conflict" });
    expect(plan(f, "me", false, true)).toEqual({ do: "take", renameHolder: "other" });
  });
});

describe("between two semesters", () => {
  const signedIn = (data: unknown) => new Response(JSON.stringify({ output: { data } }), { headers: { "set-cookie": "connect.sid=abc; Path=/" } });
  it("a student without a semester is still let in, and can use what needs none", async () => {
    camu.mockImplementation(() => signedIn({ logindetails: { _id: "l", Student: [{ StuID: "a".repeat(24), FNa: "SACHIN", LNa: "KUMAR", EnrollmentNo: "S25CSEU0155" }] }, progressionData: [] }));
    const r = await login("a@b.c", "x");
    expect(r.ids).toMatchObject({ stuId: "a".repeat(24), name: "SACHIN KUMAR", semId: "" });
    expect(r.enrollment).toBe("S25CSEU0155");
  });
  it("a wrong password is still a wrong password", async () => {
    camu.mockImplementation(() => signedIn({}));
    await expect(login("a@b.c", "x")).rejects.toMatchObject({ kind: "credentials" });
  });
});
