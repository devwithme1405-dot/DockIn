/**
 * Server-side MyCamu client — the whole MyCamu conversation from DockIn's own
 * server instead of the phone. This is what lets iPhone (and any browser) do
 * outpass, attendance, timetable, mess and self-approval: the phone asks DockIn,
 * DockIn's server talks to MyCamu (no CORS, no native plugin needed).
 *
 * MyCamu's student account signs in only with Microsoft; its *second* login —
 * a username/password account MyCamu labels "parent" — does everything a student
 * needs (make a pass, approve it, read attendance) and signs in with an email +
 * password, so a server can replay it. That is the login used here.
 *
 * Nothing is guessed: the login request and every API body were captured from
 * MyCamu's own site (28 Nov 2026) and mirror the native app's working calls.
 * Server-only — never import into a client component.
 */

import { logNote } from "../log";

const BASE = "https://student.bennetterp.camu.in";
/** MyCamu can hang; a request held open for minutes costs every other student. */
const PATIENCE = 20_000;
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36";

export interface CamuIds {
  /** The signed-in login's own id — sent as loggedInId with a pass / approval. */
  loggedInId: string;
  /** The student this login belongs to — PerId on a pass, PerId on an approval. */
  stuId: string;
  inId: string;
  cmProgId: string;
  prId: string;
  crId: string;
  deptId: string;
  semId: string;
  acYr: string;
  isFE: boolean;
  /** The student's display name (not the login/parent name). */
  name: string;
  /** "Semester - 3", for showing which term the data is from. */
  semName: string;
}

export interface CamuSession {
  /** The Cookie header value to send with every follow-up call. */
  cookie: string;
  ids: CamuIds;
}

const ENROLLMENT = /^([A-Za-z]{1,2}\d{2}[A-Za-z]{2,6}\d{2,6})(@[A-Za-z0-9.-]+)?$/;
const ENROLLMENT_FIELDS = ["EnrollmentNo", "EnrNo", "EnrlNo", "RollNo", "RegNo", "AdmNo", "StudentId", "Email", "EmailID", "EmailId", "email", "UserName", "LoginID", "LoginId"];

/**
 * The enrollment number in MyCamu's answer to a sign-in: a named field first,
 * else the college email's local part, else the only value anywhere in it that
 * is one. The same rule the Android app uses on MyCamu's own page
 * (CamuLoginActivity READ_IDS). "" when there is none, or more than one.
 */
export function enrollmentIn(data: Record<string, unknown>, ...people: (Record<string, unknown> | undefined)[]): string {
  for (const field of ENROLLMENT_FIELDS)
    for (const who of people) {
      const m = ENROLLMENT.exec(String(who?.[field] ?? "").trim());
      if (m) return m[1].toUpperCase();
    }
  const seen = new Set<string>();
  for (const m of JSON.stringify(data).matchAll(/"([A-Za-z]{1,2}\d{2}[A-Za-z]{2,6}\d{2,6})(?:@[A-Za-z0-9.-]+)?"/g)) seen.add(m[1].toUpperCase());
  return seen.size === 1 ? [...seen][0] : "";
}

export class CamuError extends Error {
  constructor(
    message: string,
    readonly kind: "credentials" | "expired" | "network" | "camu" = "camu",
    /** What MyCamu answered with, when it did. */
    readonly status = 0,
  ) {
    super(message);
    this.name = "CamuError";
  }
}

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");

/** The one Cookie header built from a login response's Set-Cookie values. */
function cookieFrom(res: Response): string {
  const list: string[] =
    typeof (res.headers as { getSetCookie?: () => string[] }).getSetCookie === "function"
      ? (res.headers as { getSetCookie: () => string[] }).getSetCookie()
      : res.headers.get("set-cookie")
        ? [res.headers.get("set-cookie") as string]
        : [];
  const pairs: string[] = [];
  for (const raw of list) {
    const pair = raw.split(";", 1)[0]?.trim();
    if (pair && pair.includes("=")) pairs.push(pair);
  }
  return pairs.join("; ");
}

function baseHeaders(cookie?: string): Record<string, string> {
  const h: Record<string, string> = {
    "Content-Type": "application/json",
    appVersion: "v2",
    clientTzOfst: "330",
    Origin: BASE,
    Referer: `${BASE}/v2/`,
    "User-Agent": UA,
    Accept: "application/json, text/plain, */*",
  };
  if (cookie) h.Cookie = cookie;
  return h;
}

async function parseJson(res: Response): Promise<Record<string, unknown>> {
  const text = await res.text();
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    // Its login page instead of data: the session is over, whatever the status says.
    if (text.trimStart().startsWith("<")) throw new CamuError("MyCamu session ended.", "expired");
    throw new CamuError("MyCamu sent something DockIn couldn't read. Try again.", "camu");
  }
}

const SILENT = "MyCamu isn't answering right now. Try again in a moment.";
/**
 * When MyCamu is down, thousands of phones each holding a request open for 20 seconds
 * help nobody. After this many silences in a row the next ones are told so at once, and
 * one request every few seconds goes through to see whether it is back.
 */
const SILENCES = 8;
const REST_MS = 10_000;
let silences = 0;
let probeAt = 0;

async function reach(path: string, init: RequestInit): Promise<Response> {
  if (silences >= SILENCES) {
    if (Date.now() < probeAt) throw new CamuError(SILENT, "network");
    probeAt = Date.now() + REST_MS;
  }
  try {
    const res = await fetch(`${BASE}${path}`, { ...init, signal: AbortSignal.timeout(PATIENCE) });
    silences = 0;
    return res;
  } catch {
    if (++silences === SILENCES) {
      probeAt = Date.now() + REST_MS;
      logNote("camu.silent", { after: silences });
    }
    throw new CamuError(SILENT, "network");
  }
}

/** Something that only reads is asked once more when the line or MyCamu stumbles. What changes something is sent once. */
async function twice<T>(read: () => Promise<T>): Promise<T> {
  try {
    return await read();
  } catch (e) {
    if (!(e instanceof CamuError) || !(e.kind === "network" || e.status >= 500) || silences >= SILENCES) throw e;
    await wait(400 + Math.random() * 600);
    return read();
  }
}

/**
 * One request inside a session. An ended session does not always say 401: MyCamu
 * also answers with a redirect to its login page, or with that page itself. Taken
 * for an empty answer, that is a pass that was "made" but never was.
 */
async function ask(s: CamuSession, path: string, init: RequestInit): Promise<Record<string, unknown>> {
  const res = await reach(path, { ...init, redirect: "manual" });
  if (res.status === 401 || res.status === 403 || (res.status >= 300 && res.status < 400)) throw new CamuError("MyCamu session ended.", "expired");
  if (!res.ok) throw new CamuError(`MyCamu answered ${res.status}.`, "camu", res.status);
  const out = (await parseJson(res)).output;
  if (!out || typeof out !== "object") throw new CamuError("MyCamu sent something DockIn didn't expect. Try again.", "camu");
  return out as Record<string, unknown>;
}

/** MyCamu's own words for a refusal, out of whatever shape it used. */
function wordsOf(e: unknown): string {
  if (typeof e === "string") return e;
  if (Array.isArray(e)) return wordsOf(e[0]);
  return String((e as { message?: unknown } | null)?.message ?? "");
}

/** MyCamu wraps everything as {output:{data, errors}} — pull out data, raise on errors. */
function dataOf(out: { data?: unknown; errors?: unknown }): unknown {
  if (out.errors) throw new CamuError(wordsOf(out.errors) || "MyCamu refused the request.", "camu");
  return out.data;
}

// ---------------------------------------------------------------- login

/**
 * Signs in with the email + password MyCamu login and returns the session
 * cookie plus every id the other calls need. Email and password go base64-encoded
 * with isEncr:true, exactly as MyCamu's own page sends them.
 */
export async function login(email: string, password: string): Promise<CamuSession & { enrollment: string; /** The names (only) of what MyCamu sent about the student. */ fields: string[] }> {
  if (!email || !password) throw new CamuError("Enter your MyCamu email and password.", "credentials");
  const body = JSON.stringify({ dtype: "M", Email: b64(email.trim()), pwd: b64(password), isEncr: true });

  const res = await reach("/login/validate", { method: "POST", headers: { ...baseHeaders("X-App-Type=student"), "Content-Length": String(Buffer.byteLength(body)) }, body });
  if (res.status === 401 || res.status === 403) throw new CamuError("MyCamu rejected that email or password.", "credentials");
  if (!res.ok) throw new CamuError(`MyCamu answered ${res.status}.`, "camu");

  const cookie = cookieFrom(res);
  if (!cookie.includes("connect.sid")) throw new CamuError("MyCamu didn't start a session — check the email and password.", "credentials");

  const j = await parseJson(res).catch(() => {
    throw new CamuError("MyCamu isn't answering properly right now. Try again in a moment.", "network");
  });
  const data = (j as { output?: { data?: Record<string, unknown> } }).output?.data as Record<string, unknown> | undefined;
  const ld = data?.logindetails as Record<string, unknown> | undefined;
  const pd = (data?.progressionData as Record<string, unknown>[] | undefined)?.[0];
  const student = (ld?.Student as Record<string, unknown>[] | undefined)?.[0];
  // Between two semesters there can be no progression; who the student is still stands.
  if (!ld || (!pd && !student?.StuID)) {
    // A wrong password still returns 200 with an error in the body.
    const e = (j as { output?: { errors?: unknown } }).output?.errors;
    if (e) throw new CamuError(wordsOf(e) || "MyCamu rejected that email or password.", "credentials");
    throw new CamuError("MyCamu didn't return a profile — the login may be wrong.", "credentials");
  }

  if (!pd) logNote("camu.no_progression", { data: Object.keys(data ?? {}), student: Object.keys(student ?? {}) });
  const ids: CamuIds = {
    loggedInId: String(ld._id ?? ""),
    stuId: String(student?.StuID ?? pd?.StuID ?? ""),
    inId: String(pd?.InId ?? ld.InId ?? ""),
    cmProgId: String(pd?.CmProgID ?? ""),
    prId: String(pd?.PrID ?? ""),
    crId: String(pd?.CrID ?? ""),
    deptId: String(pd?.DeptID ?? ""),
    semId: String(pd?.SemID ?? ""),
    acYr: String(pd?.AcYr ?? ""),
    isFE: !!pd?.isFE,
    name: `${pd?.FNa ?? student?.FNa ?? ""} ${pd?.LNa ?? student?.LNa ?? ""}`.trim(),
    semName: String(pd?.SemName ?? ""),
  };
  if (!ids.loggedInId || !ids.stuId) throw new CamuError("MyCamu didn't return the ids a pass needs.", "camu");
  return { cookie, ids, enrollment: enrollmentIn(data ?? {}, student, pd, ld), fields: [...new Set([student, pd, ld].flatMap((o) => Object.keys(o ?? {})))] };
}

// ---------------------------------------------------------------- calls

const send = (s: CamuSession, path: string, body: unknown) => ask(s, path, { method: "POST", headers: baseHeaders(s.cookie), body: JSON.stringify(body) });
const post = async (s: CamuSession, path: string, body: unknown): Promise<unknown> => dataOf(await send(s, path, body));
const read = (s: CamuSession, path: string, body: unknown): Promise<unknown> => twice(() => post(s, path, body));
const get = async (s: CamuSession, path: string): Promise<unknown> => dataOf(await ask(s, path, { headers: baseHeaders(s.cookie) }));

const OBJECT_ID = /^[a-f0-9]{24}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;

// ---------------------------------------------------------------- outpass

type Pass = Record<string, unknown>;
/** What became of a pass: in MyCamu's own list (`record`), or refused in MyCamu's words. */
export type Made = { made: true; already: boolean; record: Pass } | { made: false; code: string; message: string };

/** MyCamu's words for "no longer counts", wherever it writes them. */
const over = (p: Pass) => /REJ|CANC|CNCL/.test(`${p.status ?? ""} ${p.prntAp ?? ""} ${p.stfAp ?? ""}`.toUpperCase());
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * The same careful path as the Android app: not again if MyCamu already has it;
 * send; then MyCamu's list decides, because its answer to the sending can say
 * "duplicate" for a pass it has just made, or be lost on the way.
 */
async function makePass(s: CamuSession, type: string, start: string, end: string, body: () => Promise<unknown>): Promise<Made> {
  const find = async () => ((await passes(s)) as Pass[] | null)?.find?.((p) => p.passTyCode === type && String(p.frdt ?? "").startsWith(start) && String(p.todt ?? "").startsWith(end) && !over(p));
  const had = await find();
  if (had) return { made: true, already: true, record: had };

  let code = "";
  let message = "";
  let lost: CamuError | null = null;
  const form = await body();
  try {
    const out = await send(s, "/api/Leave/crtLv", form);
    code = String((out.data as { code?: unknown } | null)?.code ?? "");
    if (out.errors) {
      message = wordsOf(out.errors);
      code ||= "ERRORS";
    }
  } catch (e) {
    // It may still have reached MyCamu: the list decides.
    if (!(e instanceof CamuError) || e.kind === "expired") throw e;
    lost = e;
  }
  for (let i = 0; i < 4; i++) {
    if (i) await wait(1200);
    const now = await find().catch((e) => {
      if (e instanceof CamuError && e.kind === "expired") throw e;
      return undefined;
    });
    if (now) return { made: true, already: false, record: now };
    // MyCamu said why not: no use asking its list again and again.
    if (i && code) break;
  }
  if (lost && !code) throw lost;
  return { made: false, code: code || "NOT_IN_LIST", message };
}

export interface DayOutInput {
  day: string; // YYYY-MM-DD
  from: string; // HH:MM (>= 06:00)
  to: string; // HH:MM (<= 19:00)
  reason: string;
}

/** Makes a day-out gate pass (mirrors Camu.dayOutBody). */
export async function createDayOut(s: CamuSession, { day, from, to, reason }: DayOutInput): Promise<Made> {
  if (!DAY.test(day) || !TIME.test(from) || !TIME.test(to)) throw new CamuError("Pick a date and both times.", "credentials");
  if (from < "06:00" || to > "19:00" || from >= to) throw new CamuError("A day out runs between 6:00 am and 7:00 pm.", "credentials");
  const why = (reason || "").trim();
  if (!why || why.length > 200) throw new CamuError("Give a reason.", "credentials");
  const midnight = `${day}T00:00:00.000Z`;
  return makePass(s, "DOP", `${day}T${from}`, `${day}T${to}`, async () => ({
    PerTy: "Student",
    PerId: s.ids.stuId,
    PerNm: s.ids.name,
    InId: s.ids.inId,
    HstleReq: "true",
    LvTy: "Leave",
    Rson: why,
    PtAb: "",
    Sson: "",
    ToDt: midnight,
    FrDt: midnight,
    periods: [],
    Attachments: [],
    GateOutPass: true,
    passTy: "DOP",
    loggedInId: s.ids.loggedInId,
    frdt: `${day}T${from}:00Z`,
    todt: `${day}T${to}:00Z`,
    rson: why,
    atcmnt: [],
    timezoneOffSet: 330,
  }));
}

export interface LeaveInput {
  fromDay: string;
  from: string;
  toDay: string;
  to: string;
  reason: string;
  /** The mail screenshot MyCamu asks for with a leave. */
  file: { name: string; type: string; data: Uint8Array<ArrayBuffer> };
}

/** Uploads a file the way MyCamu's leave form does, and returns the id MyCamu gives it. */
async function uploadFile(s: CamuSession, f: LeaveInput["file"]): Promise<string> {
  const form = new FormData();
  form.append("file", new Blob([f.data], { type: f.type }), f.name);
  const headers = baseHeaders(s.cookie);
  delete headers["Content-Type"]; // the form writes its own, with its boundary
  const d = dataOf(await ask(s, "/camuattchment/getappfile", { method: "POST", headers, body: form })) as { _id?: unknown } | null;
  const id = String(d?._id ?? "");
  if (!id) throw new CamuError("MyCamu didn't take the screenshot. Try again.", "camu");
  return id;
}

/** Makes a multi-day leave gate pass with the required mail-screenshot attachment. */
export async function createLeave(s: CamuSession, i: LeaveInput): Promise<Made> {
  if (!DAY.test(i.fromDay) || !DAY.test(i.toDay) || !TIME.test(i.from) || !TIME.test(i.to)) throw new CamuError("Pick both dates and both times.", "credentials");
  if (i.from < "06:00" || i.from > "19:00" || i.to < "06:00" || i.to > "19:00") throw new CamuError("Leave times are between 6:00 am and 7:00 pm.", "credentials");
  if (i.toDay + i.to <= i.fromDay + i.from) throw new CamuError("It ends before it starts.", "credentials");
  const why = (i.reason || "").trim();
  if (!why || why.length > 200) throw new CamuError("Give a reason.", "credentials");
  if (!i.file.data.length) throw new CamuError("A leave needs the mail screenshot.", "credentials");
  const name = i.file.name.replace(/[^A-Za-z0-9._-]/g, "_").slice(-80) || "mail-screenshot.jpg";
  return makePass(s, "LEAVE_OUT_PASS", `${i.fromDay}T${i.from}`, `${i.toDay}T${i.to}`, async () => {
    // MyCamu's form uploads it twice and puts each copy's id in its own list.
    const [attId, atchId] = await Promise.all([uploadFile(s, { ...i.file, name }), uploadFile(s, { ...i.file, name })]);
    return {
      PerTy: "Student",
      PerId: s.ids.stuId,
      PerNm: s.ids.name,
      InId: s.ids.inId,
      HstleReq: "true",
      LvTy: "Leave",
      Rson: why,
      PtAb: "",
      Sson: "",
      ToDt: `${i.toDay}T00:00:00.000Z`,
      FrDt: `${i.fromDay}T00:00:00.000Z`,
      periods: [],
      Attachments: [{ AttchName: name, AttchID: attId }],
      GateOutPass: true,
      passTy: "LEAVE_OUT_PASS",
      loggedInId: s.ids.loggedInId,
      frdt: `${i.fromDay}T${i.from}:00Z`,
      todt: `${i.toDay}T${i.to}:00Z`,
      rson: why,
      atcmnt: [{ atchNm: name, atchId }],
      timezoneOffSet: 330,
    };
  });
}

/** Approves a pass the way MyCamu's own Approve button does (roll:parent). */
export async function approvePass(s: CamuSession, passId: string): Promise<string> {
  if (!OBJECT_ID.test(passId)) throw new CamuError("That pass can't be approved.", "credentials");
  const data = (await post(s, "/api/gatepasses/change-gatepasses-status", {
    id: passId,
    roll: "parent",
    action: "Approve",
    PerId: s.ids.stuId,
    loggedInId: s.ids.loggedInId,
  })) as { code?: string } | undefined;
  return data?.code ?? "approved";
}

/** Cancels a pass by its id. */
export async function cancelPass(s: CamuSession, passId: string): Promise<unknown> {
  if (!OBJECT_ID.test(passId)) throw new CamuError("That pass can't be cancelled.", "credentials");
  return get(s, `/api/gatepasses/cancelstatus/${passId}`);
}

/** Every gate pass / leave for this student, as MyCamu lists them. */
export async function passes(s: CamuSession): Promise<unknown> {
  return read(s, "/api/Leave/getAllleave/", { StuID: s.ids.stuId, isFrmReact: true });
}

// ---------------------------------------------------------------- read-only

/** Overall and per-subject attendance. */
export async function attendance(s: CamuSession): Promise<unknown> {
  return read(s, "/api/Attendance/getDtaForStupage", {
    InId: s.ids.inId,
    PrID: s.ids.prId,
    CrID: s.ids.crId,
    DeptID: s.ids.deptId,
    SemID: s.ids.semId,
    AcYr: s.ids.acYr,
    CmProgID: s.ids.cmProgId,
    StuID: s.ids.stuId,
    isFE: s.ids.isFE,
    isForWeb: true,
    isFrAbLg: true,
  });
}

/** Every class of one subject this semester. */
export async function subjectHistory(s: CamuSession, subjectId: string, attTypes: string[] = ["PerAtt"]): Promise<unknown> {
  return read(s, "/api/getAttendanceByAttTypAndSubj", {
    CmProgID: s.ids.cmProgId,
    isFE: s.ids.isFE,
    AttenTy: attTypes,
    SubID: subjectId,
  });
}

/** The week's timetable between two ISO datetimes. */
export async function timetable(s: CamuSession, from: string, to: string): Promise<unknown> {
  return read(s, "/api/Timetable/get", {
    PrID: s.ids.prId,
    CrID: s.ids.crId,
    AcYr: s.ids.acYr,
    DeptID: s.ids.deptId,
    SemID: s.ids.semId,
    start: from,
    end: to,
    schdlTyp: "showCurWeek",
    isShowCancelledPeriod: true,
    isFromTt: true,
  });
}

/** Today's mess menu (no body — the session identifies the student). */
export async function messMenu(s: CamuSession): Promise<unknown> {
  return read(s, "/api/mess-management/get-student-menu-list", {});
}

/** The student's reusable cafeteria QR. */
export async function messQr(s: CamuSession): Promise<unknown> {
  return read(s, "/api/mess-management/generate-permanent-qr-code", {});
}
