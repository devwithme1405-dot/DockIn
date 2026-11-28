/**
 * Server side of the LMS (Moodle) bridge — the "app door": a web-service token
 * from /login/token.php, then calls to /webservice/*. This is a faithful port of
 * the Android Lms.java app-door flow, so the iPhone/web path does exactly what
 * the phone does: fetch the to-do list and hand an assignment in.
 *
 * Some LMS logins only work through the website (app sign-in off / SSO-only):
 * there the token call is refused and we throw LmsError("webonly"), the same way
 * the phone falls back — the app tells the student to use the Android app.
 * Server-only.
 */

const BASE = "https://lms.bennett.edu.in";

export type LmsErrorKind = "credentials" | "auth" | "webonly" | "expired" | "network" | "lms";

export class LmsError extends Error {
  constructor(
    message: string,
    readonly kind: LmsErrorKind = "lms",
  ) {
    super(message);
    this.name = "LmsError";
  }
}

export interface LmsItem {
  id: number;
  instance: number;
  module: string;
  name: string;
  course: string;
  due: number;
  url: string;
  overdue: boolean;
  action: string;
}

const TODO = "core_calendar_get_action_events_by_timesort";
const CMID_RE = /\/mod\/assign\/view\.php\?(?:[^#]*&)?id=(\d+)/;

function norm(s: string): string {
  return (s ?? "").trim().replace(/\s+/g, " ").toLowerCase();
}

export function cmidOf(url: string | null | undefined): number {
  const m = CMID_RE.exec(url ?? "");
  return m ? Number(m[1]) : 0;
}

// ---------------------------------------------------------------------------
// The two raw HTTP shapes Moodle uses.

/** POST x-www-form-urlencoded, like the phone's Net.postForm. */
async function postForm(path: string, fields: Record<string, string>): Promise<{ code: number; body: string; redirected: boolean }> {
  const form = new URLSearchParams();
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  let res: Response;
  try {
    res = await fetch(BASE + path, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
      body: form.toString(),
      redirect: "manual",
      signal: AbortSignal.timeout(25_000),
    });
  } catch {
    throw new LmsError("The LMS did not respond — try again in a moment.", "network");
  }
  const redirected = res.status >= 300 && res.status < 400;
  const body = redirected ? "" : await res.text().catch(() => "");
  return { code: res.status, body, redirected };
}

/** Get a web-service token from a username + password (the app door). */
export async function appToken(user: string, pass: string): Promise<string> {
  const r = await postForm("/login/token.php", { username: user, password: pass, service: "moodle_mobile_app" });
  if (r.code === 404 || r.code === 403 || r.redirected) throw new LmsError("App sign-in is off for this LMS.", "webonly");
  if (r.code < 200 || r.code >= 300) throw new LmsError(`The LMS answered ${r.code}.`, "lms");
  let j: Record<string, unknown>;
  try {
    j = JSON.parse(r.body) as Record<string, unknown>;
  } catch {
    throw new LmsError("App sign-in is off for this LMS.", "webonly");
  }
  const token = typeof j.token === "string" ? j.token : "";
  if (token) return token;
  const code = typeof j.errorcode === "string" ? j.errorcode : "";
  if (code === "invalidlogin") throw new LmsError("Wrong LMS username or password.", "auth");
  throw new LmsError(`App sign-in is off for this LMS${code ? ` (${code})` : ""}.`, "webonly");
}

/** A web-service REST call. Mirrors Lms.call: "[" bodies wrap to {list}, exceptions throw. */
export async function call(token: string, fn: string, args: Record<string, string> = {}): Promise<Record<string, unknown>> {
  const r = await postForm("/webservice/rest/server.php", { wstoken: token, wsfunction: fn, moodlewsrestformat: "json", ...args });
  if (r.code < 200 || r.code >= 300) throw new LmsError(`The LMS answered ${r.code}.`, "lms");
  const body = r.body.trim();
  if (body.startsWith("[")) return { list: JSON.parse(body) as unknown[] };
  let j: Record<string, unknown>;
  try {
    j = JSON.parse(body) as Record<string, unknown>;
  } catch {
    throw new LmsError("The LMS sent something DockIn could not read.", "lms");
  }
  if ("exception" in j) {
    const code = typeof j.errorcode === "string" ? j.errorcode : "";
    if (code === "invalidtoken") throw new LmsError("Your LMS sign-in expired — reconnect it.", "expired");
    const msg = typeof j.message === "string" ? j.message : "";
    throw new LmsError(msg || code || "The LMS refused that.", "lms");
  }
  return j;
}

// ---------------------------------------------------------------------------
// Link + name.

export async function siteName(token: string): Promise<string> {
  const me = await call(token, "core_webservice_get_site_info");
  return String(me.fullname ?? me.firstname ?? "").trim();
}

// ---------------------------------------------------------------------------
// To-do list.

const num = (v: unknown): number => (typeof v === "number" ? v : typeof v === "string" ? Number(v) || 0 : 0);
const str = (v: unknown): string => (typeof v === "string" ? v : "");

export async function todo(token: string): Promise<LmsItem[]> {
  const from = Math.floor(Date.now() / 1000) - 14 * 24 * 3600;
  const got = await call(token, TODO, { timesortfrom: String(from), limitnum: "50" });
  const events = Array.isArray(got.events) ? (got.events as Record<string, unknown>[]) : [];
  return events.map((e) => {
    const course = (e.course ?? null) as Record<string, unknown> | null;
    const action = (e.action ?? null) as Record<string, unknown> | null;
    return {
      id: num(e.id),
      instance: num(e.instance),
      module: str(e.modulename),
      name: str(e.activityname) || str(e.name),
      course: course ? str(course.fullname) || str(course.shortname) : "",
      due: num(e.timesort) || num(e.timestart),
      url: str(e.url),
      overdue: e.overdue === true,
      action: action ? str(action.name) : "",
    };
  });
}

// ---------------------------------------------------------------------------
// Submit: find the real assignment id, check it will be taken, upload, hand in.

interface Ws {
  (fn: string, args?: Record<string, string>): Promise<Record<string, unknown>>;
}

/** The assignment a course-module (page) id belongs to, added to `ids` if it is one. */
async function addCm(ws: Ws, cm: number, ids: Set<number>): Promise<void> {
  try {
    const got = await ws("core_course_get_course_module", { cmid: String(cm) });
    const mod = (got.cm ?? null) as Record<string, unknown> | null;
    if (mod && str(mod.modname) === "assign" && num(mod.instance) > 0) ids.add(num(mod.instance));
  } catch {
    /* not a page id, or not allowed */
  }
}

/** TRUE when the LMS knows this assignment, FALSE when it doesn't, null when it won't say. */
async function assignExists(ws: Ws, id: number): Promise<boolean | null> {
  try {
    await ws("mod_assign_get_submission_status", { assignid: String(id) });
    return true;
  } catch (e) {
    const m = (e instanceof Error ? e.message : "").toLowerCase();
    if (/data record|invalidrecord|course_modules|not enrolled|requireloginerror|nopermission/.test(m)) return false;
    return null;
  }
}

/** Port of Lms.resolveAssign: turn a possibly-wrong id/cmid/title into the real assignment id. */
export async function resolveAssign(ws: Ws, given: number, cmid: number, title: string): Promise<number> {
  const ids = new Set<number>();
  const want = norm(title);
  if (cmid > 0) await addCm(ws, cmid, ids);

  let byCmid = 0,
    byGiven = 0,
    byGivenAsPage = 0,
    byName = 0,
    nameHits = 0;
  try {
    const got = await ws("mod_assign_get_assignments");
    const courses = (got.courses as Record<string, unknown>[] | undefined) ?? [];
    for (const course of courses) {
      const list = Array.isArray(course.assignments) ? (course.assignments as Record<string, unknown>[]) : [];
      for (const a of list) {
        const id = num(a.id);
        const cm = num(a.cmid);
        if (id <= 0) continue;
        if (cmid > 0 && cm === cmid) byCmid = id;
        if (id === given) byGiven = id;
        if (given > 0 && cm === given) byGivenAsPage = id;
        if (want && want === norm(str(a.name))) {
          byName = id;
          nameHits++;
        }
      }
    }
  } catch {
    /* this LMS won't list them; the other ways still work */
  }
  if (byCmid > 0) ids.add(byCmid);
  if (byGiven > 0) ids.add(byGiven);
  if (byGivenAsPage > 0) ids.add(byGivenAsPage);
  if (nameHits === 1) ids.add(byName);

  if (ids.size === 0) {
    try {
      const from = Math.floor(Date.now() / 1000) - 24 * 3600;
      const events = (await ws(TODO, { timesortfrom: String(from), limitnum: "50" })).events as Record<string, unknown>[] | undefined;
      let byId: Record<string, unknown> | null = null,
        named: Record<string, unknown> | null = null,
        namedHits = 0;
      for (const e of events ?? []) {
        if (str(e.modulename) !== "assign") continue;
        if (given > 0 && num(e.instance) === given) byId = e;
        if (want && want === norm(str(e.activityname) || str(e.name))) {
          named = e;
          namedHits++;
        }
      }
      const e = byId ?? (namedHits === 1 ? named : null);
      if (e) {
        const cm = cmidOf(str(e.url));
        if (cm > 0 && cm !== cmid) await addCm(ws, cm, ids);
        if (num(e.instance) > 0) ids.add(num(e.instance));
      }
    } catch {
      /* fall through to the given id */
    }
  }

  if (given > 0) {
    ids.add(given);
    if (given !== cmid) await addCm(ws, given, ids);
  }

  let unsure = 0;
  for (const id of ids) {
    const ok = await assignExists(ws, id);
    if (ok === true) return id;
    if (ok === null && unsure === 0) unsure = id;
  }
  if (unsure > 0) return unsure;
  throw new LmsError("DockIn could not find this assignment on your LMS. Open it on the LMS and submit there.", "lms");
}

/** Which file types an assignment accepts, as extensions — "" means any. */
function acceptedExts(a: Record<string, unknown>): string[] {
  const configs = Array.isArray(a.configs) ? (a.configs as Record<string, unknown>[]) : [];
  let types = "";
  for (const cf of configs) {
    if (str(cf.plugin) === "file" && str(cf.subtype) === "assignsubmission" && str(cf.name) === "filetypeslist") types = str(cf.value);
  }
  return types
    .split(/[,;\s]+/)
    .map((t) => t.replace(/^\./, "").toLowerCase())
    .filter(Boolean);
}

/** Why the LMS would refuse this file, in words — or null when it should take it. Port of Lms.cannotTake. */
export async function cannotTake(ws: Ws, id: number, fileName: string, size: number): Promise<string | null> {
  let a: Record<string, unknown> | null = null;
  try {
    const courses = ((await ws("mod_assign_get_assignments")).courses as Record<string, unknown>[] | undefined) ?? [];
    for (const course of courses) {
      const list = Array.isArray(course.assignments) ? (course.assignments as Record<string, unknown>[]) : [];
      for (const x of list) if (num(x.id) === id) a = x;
    }
  } catch {
    return null; // can't read settings → let the upload try
  }
  if (!a) return null;

  const now = Math.floor(Date.now() / 1000);
  const from = num(a.allowsubmissionsfromdate);
  const cutoff = num(a.cutoffdate);
  if (from > now) return "This assignment is not open for submissions yet.";
  if (cutoff > 0 && now > cutoff) return "The last date to submit this assignment has passed.";

  const exts = acceptedExts(a);
  if (exts.length) {
    const lower = fileName.toLowerCase();
    if (!exts.some((e) => lower.endsWith("." + e))) return `This assignment only takes ${exts.map((e) => "." + e).join(", ")} files.`;
  }
  const maxBytes = num(a.maxsubmissionsizebytes);
  if (maxBytes > 0 && size > maxBytes) return `This file is over the ${Math.round(maxBytes / (1024 * 1024))} MB limit the assignment allows.`;

  try {
    const st = await ws("mod_assign_get_submission_status", { assignid: String(id) });
    const last = (st.lastattempt ?? null) as Record<string, unknown> | null;
    if (last) {
      let sub = (last.submission ?? null) as Record<string, unknown> | null;
      if (!sub || !str(sub.status)) sub = (last.teamsubmission ?? null) as Record<string, unknown> | null;
      const status = sub ? str(sub.status) : "";
      if (last.locked === true || last.canedit === false) {
        if (str(last.gradingstatus) === "graded") return "This assignment is already graded, so the LMS won't take a new file.";
        if (status === "submitted") return "You have already submitted this, and it is locked for editing.";
        return "The LMS is not letting you edit this submission right now.";
      }
    }
  } catch {
    /* won't say → let the upload try */
  }
  return null;
}

/** One human line for Moodle's save warnings. Port of Lms.saveRefusal. */
function saveRefusal(warnings: Record<string, unknown>[]): string {
  const parts: string[] = [];
  for (const w of warnings) {
    const item = str(w.item).trim();
    const msg = str(w.message).trim();
    const why = !item || /^assign(ment)?$/i.test(item) ? "" : item;
    if (msg) parts.push((why ? why + ": " : "") + msg);
  }
  const reason = parts
    .join(" ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return reason || "The LMS did not accept the file.";
}

/** Upload the file to the draft area and hand it in. Returns the LMS's status word. */
export async function submitWithToken(
  token: string,
  assignId: number,
  fileName: string,
  mime: string,
  data: Uint8Array,
): Promise<string> {
  const fd = new FormData();
  fd.append("token", token);
  fd.append("filearea", "draft");
  fd.append("itemid", "0");
  fd.append("file_1", new Blob([data as unknown as BlobPart], { type: mime || "application/octet-stream" }), fileName);

  let up: Response;
  try {
    up = await fetch(BASE + "/webservice/upload.php", { method: "POST", body: fd, signal: AbortSignal.timeout(60_000) });
  } catch {
    throw new LmsError("The upload to the LMS did not go through — try again.", "network");
  }
  const body = (await up.text().catch(() => "")).trim();
  if (!up.ok) throw new LmsError(`The LMS answered ${up.status} to the upload.`, "lms");
  if (!body.startsWith("[")) {
    let err: Record<string, unknown> = {};
    try {
      err = JSON.parse(body) as Record<string, unknown>;
    } catch {
      /* ignore */
    }
    if (str(err.errorcode) === "invalidtoken") throw new LmsError("Your LMS sign-in expired — reconnect it.", "expired");
    throw new LmsError(str(err.error) || str(err.message) || "The LMS refused the file.", "lms");
  }
  const arr = JSON.parse(body) as Record<string, unknown>[];
  const itemId = arr[0] ? num(arr[0].itemid) : 0;
  if (itemId <= 0) throw new LmsError("The LMS did not keep the uploaded file.", "lms");

  const warnings = (await call(token, "mod_assign_save_submission", {
    assignmentid: String(assignId),
    "plugindata[files_filemanager]": String(itemId),
  })).list as Record<string, unknown>[] | undefined;
  if (warnings && warnings.length) throw new LmsError(saveRefusal(warnings), "lms");

  try {
    await call(token, "mod_assign_submit_for_grading", { assignmentid: String(assignId), acceptsubmissionstatement: "1" });
  } catch {
    /* no separate submit step on this assignment: saving was handing it in */
  }

  try {
    const st = await call(token, "mod_assign_get_submission_status", { assignid: String(assignId) });
    const last = (st.lastattempt ?? null) as Record<string, unknown> | null;
    let sub = last ? ((last.submission ?? null) as Record<string, unknown> | null) : null;
    if ((!sub || !str(sub.status)) && last) sub = (last.teamsubmission ?? null) as Record<string, unknown> | null;
    const status = sub ? str(sub.status) : "";
    return status || "unknown";
  } catch {
    return "unknown";
  }
}

/** The whole hand-in: resolve the real id, check it will be taken, upload. */
export async function submit(
  token: string,
  a: { assignId: number; cmid: number; title: string; fileName: string; mime: string; data: Uint8Array },
): Promise<{ status: string }> {
  const ws: Ws = (fn, args) => call(token, fn, args);
  const id = await resolveAssign(ws, a.assignId, a.cmid, a.title);
  const why = await cannotTake(ws, id, a.fileName, a.data.length);
  if (why) throw new LmsError(why, "lms");
  const status = await submitWithToken(token, id, a.fileName, a.mime, a.data);
  return { status };
}
