/**
 * DockIn Admin (/admin) against a pretend server: the door, and for an owner and
 * a moderator every page and every button on a laptop and a phone.
 *
 *   node scripts/admin-check.mjs        # against a production build on :3000
 *   SHOTS=/tmp/x THEME=dark node scripts/admin-check.mjs
 */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const BASE = process.env.BASE ?? "http://localhost:3000";
const REF = (process.env.SUPABASE_REF ?? "qfwldkdwxkqjmscttlza").trim();
const SHOTS = process.env.SHOTS ?? "/tmp/dockin-admin";
const THEME = process.env.THEME ?? "light";
mkdirSync(SHOTS, { recursive: true });

const ME = "00000000-0000-4000-8000-000000000001";
const ago = (min) => new Date(Date.now() - min * 60_000).toISOString();
const day = (back) => new Date(Date.now() - back * 86_400_000 + 5.5 * 3600_000).toISOString().slice(0, 10);
const user = { id: ME, aud: "authenticated", role: "authenticated", email: "sachin@dockin.app", app_metadata: {}, user_metadata: {}, created_at: ago(99999) };
const session = { access_token: "fake", refresh_token: "fake", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user };
const wave = (i, a, b) => Math.round(a + (i / 29) * b + ((i * 7) % 5) * (b / 14) - (i % 7 === 6 ? b / 5 : 0));

const series = Array.from({ length: 30 }, (_, i) => ({ d: day(29 - i), signups: wave(i, 4, 14), active: wave(i, 60, 190), new_active: 3, messages: wave(i, 300, 1900), outpass: wave(i, 6, 40), errors: Math.max(0, wave(i, 22, -12)) }));
const overview = {
  at: ago(0), tracking_since: day(60), users: 1284, verified: 1107, profiles: 1230, banned: 2, online_5m: 14, online_1h: 61, signups_today: 18, signups_yday_sofar: 11, signups_yday: 21, signups_7d: 126, signups_prev7d: 88,
  dau: 247, dau_yday: 231, wau: 612, wau_prev: 540, mau: 1043, avg_dau_30: 171, seen: 1201, android: 1012, web: 189, preview: 6, camu: 1077, lms: 480, notif_on: 966, push: 990, push_instant: 870, messages_today: 1840, messages_7d: 11200,
  events_today: 410, outpass_7d: 233, outpass_users_7d: 140, reports_open: 2, errors_24h: 9, errors_prev24h: 14, error_users_24h: 6, active_24h: 251, identity_issues_7d: 3, downloads_7d: 164, latest_version: "3.0.212", on_latest: 611, android_30d: 890,
  versions: [{ v: "3.0.212", n: 611 }, { v: "3.0.198", n: 172 }, { v: "web", n: 153 }, { v: "3.0.171", n: 84 }, { v: "2.0.131", n: 23 }], series,
};
const NAMES = ["Harshit Jain", "Yash Raj", "Riya Sharma", "Aman Verma", "Priya Singh", "Kabir Mehta", "Ananya Gupta", "Vaibhav Sharma", "Ishaan Roy", "Neha Kapoor", "Meher Kaur", "Dev Malhotra"];
const id = (i) => `00000000-0000-4000-8000-0000000001${String(i).padStart(2, "0")}`;
const SIGNS = [[{ id: "name_mismatch", w: 35, text: 'Profile says "Ishaan Roy" but MyCamu says S25CSEU0921 is "Rohit Kumar"' }, { id: "link_attempt", w: 40, text: "Tried to verify with someone else's MyCamu or enrollment 2 times" }], [{ id: "reported", w: 30, text: "Reported by 2 students (open)" }], [{ id: "unverified", w: 20, text: "Never confirmed with MyCamu" }]];
const people = NAMES.map((name, i) => ({
  id: id(i), username: i % 5 === 4 ? name.split(" ")[0].toLowerCase() : `s25cseu0${100 + i * 7}`, name, code: `CODE1${String(i).padStart(3, "X")}`, branch: ["CSE", "AI and ML", "BBA"][i % 3], year: 1 + (i % 4), section: "E1", avatar: null, enrollment: i % 5 === 4 ? null : `S25CSEU0${100 + i * 7}`, camu_name: name, verified_at: ago(9000), created_at: ago(1440 * (i * 5 + 1)), last_sign_in_at: ago(900),
  last_seen: i === 6 ? null : ago(i < 2 ? 2 : i * 190), first_seen: ago(90000), opens: 140 - i * 9, platform: i % 4 === 3 ? "web" : "android", app_version: i % 4 === 3 ? "web" : ["3.0.212", "3.0.198"][i % 2], channel: "stable", camu: i % 3 !== 2, lms: i % 2 === 0, notifications: "granted", push: i % 5 !== 4, push_instant: true,
  reports: i === 1 ? 2 : 0, ban_reason: i === 8 ? "Sending the same link in every group" : null, ban_until: null, banned: i === 8, outdated: i % 4 === 1, risk: i === 8 ? 75 : i === 1 ? 30 : 0,
}));
const one = (pid) => {
  const u = people.find((x) => x.id === pid) ?? people[0];
  return {
    user: { id: u.id, username: u.username, created_at: u.created_at, last_sign_in_at: ago(30) }, profile: { name: u.name, code: u.code, branch: u.branch, year: u.year, section: "E1", bio: null, avatar: null },
    identity: u.enrollment ? { enrollment: u.enrollment, camu_name: u.name, camu_stu_id: "x", verified_at: ago(9000) } : null, identity_events: u.enrollment ? [{ at: ago(9000), kind: "verified", enrollment: u.enrollment, detail: null }] : [],
    seen: { last_seen: u.last_seen, first_seen: u.first_seen, opens: u.opens, platform: u.platform, app_version: u.app_version, channel: "stable", camu: u.camu, lms: u.lms, notifications: "granted" },
    days: Array.from({ length: 84 }, (_, i) => day(i)).filter((_, i) => (i * 7) % 5 > 1), active_days_30: 19, phones: u.push ? [{ platform: "android", caps: "data1", updated_at: ago(100) }] : [], sessions: 2,
    events: [["outpass.sent", true], ["outpass.made", null], ["lms.submit", false], ["camu.connect", true], ["notif.open", null]].map(([name, ok], i) => ({ at: ago(i * 700 + 20), name, props: ok === null ? {} : { ok }, platform: "android", version: "3.0.212" })), event_counts: {}, notifications: { delivered: 11, opened: 6 },
    messages: 418, messages_7d: 37, friends: 23, groups: 3, ban: u.banned ? { reason: u.ban_reason, until: null, banned_at: ago(600) } : null,
    reports: u.reports ? [{ id: "r1", reason: "Abusive or bullying", excerpt: "tu pagal hai kya, kuch nahi aata tujhe", status: "open", created_at: ago(90) }] : [], reported_others: 1, errors: [{ at: ago(300), message: "TypeError: Cannot read properties of undefined (reading 'periods')", source: "/timetable", version: "3.0.198" }], admin: null,
    risk: { score: u.risk, signals: u.risk >= 50 ? SIGNS[0] : u.risk ? SIGNS[1] : [] },
  };
};
let reports = [];
const freshReports = () => [
  { id: "r1", reason: "Abusive or bullying", excerpt: "tu pagal hai kya, kuch nahi aata tujhe", thread: "g:x", message_id: "m1", status: "open", created_at: ago(90), target: id(1), target_name: NAMES[1], target_username: people[1].username, reporter: id(2), reporter_name: NAMES[2], target_reports: 2, target_banned: false },
  { id: "r2", reason: "Spam or scam", excerpt: "FREE NETFLIX bit.ly/xxxx join fast, forward to every group you are in and get a second month free as well", thread: "g:y", message_id: "m2", status: "open", created_at: ago(300), target: id(8), target_name: NAMES[8], target_username: people[8].username, reporter: id(3), reporter_name: NAMES[3], target_reports: 1, target_banned: true },
];
const feed = [["signup", null, null], ["event", "outpass.sent", { ok: true }], ["error", "TypeError: Cannot read properties of undefined (reading 'periods')", {}], ["event", "lms.submit", { ok: false }], ["report", "Abusive or bullying", {}], ["identity", "conflict", {}], ["open", "android", { version: "3.0.212" }], ["broadcast", "Exams are close", { people: 966 }], ["identity", "verified", {}], ["event", "outpass.made", {}], ["signup", null, null], ["open", "web", {}]].flatMap((f, i) => [0, 1].map((k) => ({ at: ago(i * 17 + k * 1500 + 1), kind: f[0], title: f[1], detail: f[2], user_id: id((i + k) % 12), name: NAMES[(i + k) % 12], username: "x" }))).sort((a, b) => b.at.localeCompare(a.at));
const health = {
  errors: [
    { message: "TypeError: Cannot read properties of undefined (reading 'periods')", n: 21, n24: 6, nprev: 9, people: 4, last_at: ago(40), first_at: ago(8000), source: "/timetable", version: "3.0.198", versions: ["3.0.198", "3.0.171"] },
    { message: "MyCamu attendance: http500", n: 12, n24: 3, nprev: 0, people: 9, last_at: ago(70), first_at: ago(800), source: "trouble", version: "3.0.212", versions: ["3.0.212"] },
    { message: "QuotaExceededError: The quota has been exceeded.", n: 1, n24: 0, nprev: 1, people: 1, last_at: ago(2200), first_at: ago(2200), source: "/", version: "web", versions: ["web"] },
  ],
  error_series: Array.from({ length: 48 }, (_, i) => ({ h: ago((47 - i) * 60), n: i % 9 === 4 ? 3 : i % 5 === 0 ? 1 : 0 })), active_24h: 251, error_users_24h: 6, by_version: [{ version: "3.0.198", n: 21, people: 4 }, { version: "3.0.212", n: 12, people: 9 }], tokens: { total: 1011, people: 990, instant: 870, stale_30d: 41 }, presence_failing: 0,
};
const social = { days: 30, messages: 38210, writers: 702, friendships: 5320, groups: 118, snappers: 410, snaps_2d: 960, snaps_opened_2d: 790, stories: 31, streak_pairs: 88, map_on: 214, map_now: 37, web_push: 122, camu_links: 261, camu_ok_7d: 244, lms_links: 90, lms_ok_7d: 81, series: series.map((s) => ({ d: s.d, n: s.messages, people: 30 })) };
const growth = {
  days: 30, tracking_since: day(60), funnel: { signed_up: 412, named: 398, verified: 356, camu: 341, notif: 305, outpass: 171, active7: 268 },
  cohorts: Array.from({ length: 6 }, (_, k) => ({ week: day(k * 7 + 3), size: 90 - k * 9, active: Array.from({ length: 8 }, (_, w) => (w > k ? null : Math.round((90 - k * 9) * (0.96 - w * 0.09)))) })), returns: { d1_n: 300, d1: 189, w1_n: 260, w1: 201, m1_n: 90, m1: 52 }, churn: { active: 612, retained: 455, churned: 85, new_users: 118, resurrected: 39 },
};
const usage = {
  days: 30, total: 5000, users: 640, names: [["outpass.made", 811, 320], ["outpass.sent", 702, 300], ["notif.open", 540, 410], ["camu.connect", 377, 350], ["lms.submit", 164, 92], ["outpass.voice", 61, 40]].map(([name, n, users], i) => ({ name, n, users, last_at: ago(i * 30 + 3) })), series: ["outpass.made", "outpass.sent", "notif.open"].map((name) => ({ name, points: Array.from({ length: 14 }, (_, i) => 20 + ((i * 11) % 17)) })),
  outpass: { made: 811, dayout: 690, leave: 121, direct: 702, local: 109, sent_ok: 655, sent_fail: 47, approved_ok: 390, approved_fail: 12, cancelled: 33, voice: 61, mail: 18, users: 320, fail_codes: { refused: 21, network: 15, "not-ready": 11 } }, lms: { ok: 152, fail: 12, users: 92, reasons: { closed: 7, network: 5 } }, notifications: { sent: 9, targeted: 5400, delivered: 4710, opened: 1620 },
};
const sent = [["Exams are close", "See what is due and how many classes you can still miss.", { kind: "all" }, 966, 871, 402], ["A new DockIn is ready", "Tap to update.", { kind: "outdated" }, 288, 240, 133]].map(([title, body, audience, n, reached, opened], i) => ({ id: `b${i}`, title, body, path: "/", audience, sent_at: ago(1500 * (i + 1)), people: n, phones: n + 21, targeted: n, instant: n, failed: i ? 0 : 14, accepted: n, sent_by: "Sachin", reached, opened }));
const identity = { users: 1284, verified: 1107, unverified_named: 2, events: [{ at: ago(700), kind: "conflict", enrollment: "S25CSEU0921", username: "ishaan", other_username: "x", detail: {} }, { at: ago(3000), kind: "renamed_holder", enrollment: "S25CSEU0155", username: "a", other_username: null, detail: { new_username: "unverified-31" } }] };
const audit = [["ban", id(8), { reason: "Sending the same link in every group", days: null }], ["notify", null, { title: "Exams are close", people: 966 }], ["flags.set", null, { outpass: true, self_approval: true, lms_submit: true, voice: false }], ["export.users", null, null]].map(([action, target, detail], i) => ({ at: ago(i * 900 + 30), action, target, detail, admin_name: "Sachin" }));

const problems = [];
let ok = 0;
async function step(name, fn, page) {
  try {
    await fn();
    ok++;
    console.log(`ok   ${name}`);
  } catch (e) {
    problems.push(`${name}: ${e.message.split("\n")[0]}`);
    console.log(`FAIL ${name}: ${process.env.LONG ? e.message : e.message.split("\n")[0]}`);
    await page?.screenshot({ path: `${SHOTS}/FAIL-${name.replace(/\W+/g, "-").slice(0, 50)}.png` }).catch(() => {});
  }
}
const browser = await chromium.launch({ executablePath: process.env.CHROME });

async function open({ role = "owner", signedIn = true, phone = false, old = false, hash = "" } = {}) {
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 }, hasTouch: phone, isMobile: phone, serviceWorkers: "block" });
  const page = await ctx.newPage();
  page.setDefaultTimeout(6000);
  const calls = { push: [], ban: [], rpc: [] };
  let flags = { outpass: true, self_approval: true, lms_submit: true, voice: true };
  let banner = {};
  reports = freshReports();
  page.on("pageerror", (e) => problems.push(`uncaught: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && !/Failed to load|net::|WebSocket/.test(m.text()) && problems.push(`console: ${m.text().slice(0, 200)}`));
  const reply = (route, body, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
  await page.route(`https://${REF}.supabase.co/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const json = (b, s) => reply(route, b, s);
    if (url.pathname.startsWith("/auth/v1/user")) return json(user);
    if (url.pathname.startsWith("/auth/v1/")) return json({});
    const fn = url.pathname.match(/\/rpc\/([a-z_0-9]+)/)?.[1];
    if (fn) {
      const a = JSON.parse(req.postData() || "{}");
      calls.rpc.push([fn, a]);
      if (fn === "admin_users2") {
        const has = (u) => !a.p_q || `${u.name} ${u.username} ${u.enrollment}`.toLowerCase().includes(a.p_q.toLowerCase());
        const rows = people.filter(has).filter((u) => ({ banned: u.banned, no_camu: !u.camu, online: u.last_seen > ago(5), risky: u.risk >= 25, unverified: !u.enrollment })[a.p_filter] ?? true);
        return json({ total: rows.length, latest_version: "3.0.212", rows });
      }
      if (fn === "admin_social" && old) return json({ code: "PGRST202", message: "Could not find the function public.admin_social in the schema cache" }, 404);
      if (fn === "admin_reports") return json(reports.filter((r) => a.p_status === "all" || r.status === a.p_status));
      if (fn === "admin_resolve_report") {
        reports = reports.map((r) => (r.id === a.p_id ? { ...r, status: a.p_action === "dismiss" ? "dismissed" : "actioned" } : r));
        return json(null);
      }
      if (fn === "admin_set_flags") {
        flags = Object.fromEntries(Object.entries(a.p_value).filter(([k]) => !old || !["map", "snaps"].includes(k)));
        return json(flags);
      }
      if (fn === "admin_set_announcement") {
        banner = a.p_value;
        return json(null);
      }
      const answers = {
        admin_role: role, admin_overview2: { ...overview, reports_open: reports.filter((r) => r.status === "open").length }, admin_live: { at: ago(0), online: people.slice(0, 7).map((u) => ({ user_id: u.id, last_seen: ago(1), platform: u.platform, app_version: u.app_version, name: u.name, username: u.username })), feed }, admin_user360: one(a.p_id),
        admin_risk: { checked: 1284, flagged: 190, high: 4, medium: 21, by_signal: { unverified: 177, name_mismatch: 3, link_attempt: 3, reported: 2 }, rows: [8, 1, 4].map((i, k) => ({ ...people[i], score: SIGNS[k].reduce((n, s) => n + s.w, 0), signals: SIGNS[k] })) },
        admin_growth: growth, admin_features: usage, admin_health2: health, admin_social: social, admin_broadcasts2: sent, admin_segments: { branches: [{ v: "CSE", n: 700 }, { v: "AI and ML", n: 210 }, { v: "BBA", n: 90 }], years: [1, 2, 3, 4].map((v) => ({ v, n: 400 - v * 60 })) },
        admin_identity: identity, admin_audit_log: audit, admin_team: [{ user_id: ME, role: "owner", username: "sachin", name: "Sachin Kumar", added_at: ago(99999) }, { user_id: id(2), role: "moderator", username: "riya", name: "Riya Sharma", added_at: ago(9999) }], admin_export_users: people.map(({ name, username }) => ({ name, username })), admin_force_signout: 2,
      };
      return json(answers[fn] ?? null);
    }
    if (url.pathname.startsWith("/rest/v1/app_config")) {
      const value = url.search.includes("flags") ? flags : banner;
      return json((req.headers()["accept"] || "").includes("vnd.pgrst.object") ? { value } : [{ value }]);
    }
    return json([]);
  });
  await page.route("**/api/admin/push", (r) => {
    const b = JSON.parse(r.request().postData() || "{}");
    calls.push.push(b);
    const n = { inactive: 31, me: 1, user: 1 }[b.audience?.kind] ?? 966;
    return reply(r, b.dryRun ? { people: n, phones: n + 2 } : { ok: true, people: n, phones: n + 2, sent: n + 1, failed: 1 });
  });
  await page.route("**/api/admin/ban", (r) => (calls.ban.push(JSON.parse(r.request().postData() || "{}")), reply(r, { ok: true, until: null })));
  await page.route("**/api/admin/github", (r) => reply(r, { releases: [{ tag: "a", name: "DockIn for Android", published: ago(1200), downloads: 157 }, { tag: "b", name: "DockIn 3 preview", published: ago(180), downloads: 9 }] }));
  await page.route("**/api/admin/health", (r) => reply(r, { at: ago(0), checks: [{ id: "seen", label: "Apps reporting in", ok: true, detail: "1201 students have reported, 251 in the last 24 h" }, { id: "camu", label: "MyCamu itself", ok: true, detail: "Answered 200 in 310 ms, asked from DockIn's server" }, { id: "firebase", label: "Firebase (sending)", ok: false, detail: "FIREBASE_SERVICE_ACCOUNT isn't set in Vercel." }] }));
  await page.route("**/api/parse-pass", (r) => reply(r, {}, 401));
  await page.addInitScript(
    ([ref, value, theme]) => {
      if (value) localStorage.setItem(`sb-${ref}-auth-token`, value);
      if (!localStorage.getItem("dockin-admin-theme")) localStorage.setItem("dockin-admin-theme", theme);
    },
    [REF, signedIn ? JSON.stringify(session) : "", THEME],
  );
  await page.goto(`${BASE}/admin${hash}`, { waitUntil: "domcontentloaded" });
  const shot = (n, full = true) => page.screenshot({ path: `${SHOTS}/${phone ? "phone" : "desk"}-${n}.png`, fullPage: full });
  const settle = async () => {
    await page.waitForFunction(() => !document.querySelector(".ad-bone"), null, { timeout: 6000 });
    await page.waitForTimeout(450);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (over > 0) throw new Error(`scrolls sideways by ${over}`);
  };
  return { ctx, page, calls, shot, settle };
}
const PAGES = ["home", "live", "students", "safety", "safety/flagged", "safety/disputes", "safety/suspended", "notify", "notify/sent", "notify/banner", "growth", "usage", "health", "control", "control/team", "control/log"];

{
  const { ctx, page, shot } = await open({ signedIn: false });
  await step("signed out: the door", async () => {
    await page.getByRole("heading", { name: "DockIn Admin" }).waitFor();
    await shot("door", false);
  }, page);
  await ctx.close();
  const s = await open({ role: null });
  await step("a student's account is turned away", () => s.page.getByText("This account is not in the team").waitFor(), s.page);
  await s.ctx.close();
}

for (const phone of [false, true]) {
  const on = phone ? "phone" : "laptop";
  const { ctx, page, calls, shot, settle } = await open({ phone });
  for (const p of PAGES)
    await step(`${on}: ${p}`, async () => {
      await page.evaluate((h) => (location.hash = h), p);
      await page.waitForTimeout(150);
      await settle();
      await shot(p.replace("/", "-"));
    }, page);

  const nav = async (name) => {
    if (!phone) return page.getByRole("navigation", { name: "Admin" }).getByRole("button", { name }).click();
    const tab = page.getByRole("navigation", { name: "Main pages" }).getByRole("button", { name });
    if (await tab.count()) return tab.click();
    await page.getByRole("button", { name: "More", exact: true }).click();
    await page.getByRole("dialog", { name: "More" }).getByRole("button", { name }).click();
  };
  const title = (t) => page.getByRole("heading", { level: 1, name: t }).waitFor();

  await step(`${on}: Back comes home from any page`, async () => {
    await page.goto(`${BASE}/admin`, { waitUntil: "domcontentloaded" });
    await title(/Good/);
    await nav("Students");
    await title("Students");
    await nav("Health");
    await title("Health");
    await page.goBack();
    await title(/Good/);
  }, page);

  await step(`${on}: a student opens over the page, and Back closes them`, async () => {
    await nav("Students");
    await page.getByRole("button", { name: "Open Yash Raj" }).filter({ visible: true }).click();
    const d = page.getByRole("dialog", { name: "Student" });
    await d.getByText("Yash Raj").first().waitFor();
    await page.waitForTimeout(400);
    await shot("student", false);
    await d.getByRole("tab", { name: "Activity" }).click();
    await d.getByText(/Opened DockIn on/).waitFor();
    await shot("student-activity", false);
    await d.getByRole("tab", { name: /Trouble/ }).click();
    await d.getByText("Reported 1 time").or(d.getByText("Reported 2 times")).first().waitFor();
    await page.goBack();
    await d.waitFor({ state: "detached" });
    await title("Students");
  }, page);

  await step(`${on}: search and filters ask the database`, async () => {
    await page.getByLabel("Search students").fill("kabir");
    await page.getByText(/1 student for "kabir"/).waitFor();
    await page.getByRole("button", { name: "Clear the search" }).click();
    await page.getByRole("button", { name: "No MyCamu" }).click();
    await page.waitForTimeout(500);
    const last = calls.rpc.filter(([f]) => f === "admin_users2").pop()[1];
    if (last.p_filter !== "no_camu" || last.p_q) throw new Error(JSON.stringify(last));
    const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /Save all students/ }).click()]);
    if (!/^dockin-students-.*csv$/.test(file.suggestedFilename())) throw new Error(file.suggestedFilename());
  }, page);

  await step(`${on}: suspend needs a reason, and says it`, async () => {
    await page.getByRole("button", { name: "Everyone", exact: true }).click();
    await page.getByRole("button", { name: "Open Riya Sharma" }).filter({ visible: true }).click();
    const d = page.getByRole("dialog", { name: "Student" });
    await d.getByRole("button", { name: "Suspend" }).click();
    const ask = page.getByRole("alertdialog");
    if (await ask.getByRole("button", { name: "Suspend" }).isEnabled()) throw new Error("no reason asked");
    await ask.getByLabel(/Reason/).fill("Abusing people in groups");
    await ask.getByRole("button", { name: "30 days" }).click();
    await shot("suspend", false);
    await ask.getByRole("button", { name: "Suspend" }).click();
    await page.getByText("Riya is suspended").waitFor();
    if (calls.ban[0]?.reason !== "Abusing people in groups" || calls.ban[0].days !== 30) throw new Error(JSON.stringify(calls.ban[0]));
  }, page);

  await step(`${on}: from a student to a message for only them`, async () => {
    await page.getByRole("dialog", { name: "Student" }).getByRole("button", { name: "Notify" }).click();
    await title("Notify");
    if ((await page.getByRole("radio", { name: /Riya Sharma/ }).getAttribute("aria-checked")) !== "true") throw new Error("she is not picked");
    await page.getByText("1 student", { exact: true }).waitFor();
  }, page);

  await step(`${on}: write, see how many, test it, send it`, async () => {
    await page.getByLabel(/^Title/).fill("We miss you");
    await page.getByLabel(/^Message/).fill("Your attendance moved this week.");
    await page.getByRole("radio", { name: /Gone quiet/ }).click();
    await page.getByRole("button", { name: "14 days" }).click();
    await page.getByText("31 students", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Send me a test first" }).click();
    await page.getByText("The test is on its way to your phone").waitFor();
    await shot("notify-written");
    await page.getByRole("button", { name: "Send", exact: true }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Send" }).click();
    await page.getByText("On its way to 31 students").waitFor();
    const real = calls.push.filter((p) => !p.dryRun);
    if (real[0].audience.kind !== "me" || real[1].audience.kind !== "inactive" || real[1].audience.days !== 14 || real[1].title !== "We miss you") throw new Error(JSON.stringify(real));
  }, page);

  await step(`${on}: the banner goes up and comes down`, async () => {
    await page.getByRole("tab", { name: "Banner on Today" }).click();
    await page.getByLabel(/What it says/).fill("MyCamu is down since morning.");
    await page.getByRole("button", { name: "Show it" }).click();
    await page.getByText("The banner is showing").waitFor();
    await page.getByRole("button", { name: "Take it down" }).click();
    await page.getByText("The banner is gone").waitFor();
  }, page);

  await step(`${on}: a report is dealt with and leaves the list`, async () => {
    await nav(/Safety/);
    const card = page.getByRole("article", { name: /Yash Raj/ });
    await card.getByRole("button", { name: "Remove" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Remove" }).click();
    await card.waitFor({ state: "detached" });
    await page.getByRole("article", { name: /Ishaan Roy/ }).getByRole("button", { name: "Dismiss" }).click();
    await page.getByText("No reports waiting").waitFor();
  }, page);

  await step(`${on}: a switch asks before it goes off, and goes back on`, async () => {
    await nav("Control");
    const sw = page.getByRole("switch", { name: "Campus map" });
    await sw.click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Switch off" }).click();
    await page.getByText("Campus map is off").waitFor();
    if ((await sw.getAttribute("aria-checked")) !== "false") throw new Error("still on");
    await nav("Home");
    await page.getByText("Campus map switched off").waitFor();
    await page.getByText("Campus map switched off").click();
    await sw.click();
    await page.getByText("Campus map is on").waitFor();
  }, page);

  await step(`${on}: search finds a student and a page`, async () => {
    if (phone) await page.getByRole("button", { name: "Search", exact: true }).click();
    else await page.keyboard.press("Control+k");
    await page.getByLabel("Search everything").fill("neha");
    await page.getByRole("option", { name: /Neha Kapoor/ }).waitFor();
    await shot("search", false);
    await page.keyboard.press("Enter");
    await page.getByRole("dialog", { name: "Student" }).getByText("Neha Kapoor").first().waitFor();
    await page.keyboard.press("Escape");
    await page.getByRole("dialog", { name: "Student" }).waitFor({ state: "detached" });
    if (phone) await page.getByRole("button", { name: "Search", exact: true }).click();
    else await page.keyboard.press("Control+k");
    await page.getByLabel("Search everything").fill("retention");
    await page.keyboard.press("Enter");
    await title("Growth");
  }, page);

  await step(`${on}: an error opens with everything about it`, async () => {
    await nav("Health");
    await page.getByRole("button", { name: /reading 'periods'/ }).click();
    await page.getByRole("dialog", { name: "An error" }).getByText("3.0.198, 3.0.171").waitFor();
    await shot("error", false);
    await page.keyboard.press("Escape");
    await page.getByRole("dialog", { name: "An error" }).waitFor({ state: "detached" });
    await title("Health");
  }, page);
  await ctx.close();
}

{
  const m = await open({ role: "moderator" });
  await step("a moderator cannot notify everyone, switch or export", async () => {
    await m.page.getByRole("button", { name: "Notify" }).click();
    if (await m.page.getByRole("radio", { name: /^Everyone/ }).isEnabled()) throw new Error("can notify everyone");
    await m.page.getByRole("button", { name: "Control" }).click();
    if (await m.page.getByRole("switch", { name: "Outpass", exact: true }).isEnabled()) throw new Error("can switch");
    await m.page.getByRole("button", { name: "Students" }).click();
    await m.page.getByRole("button", { name: "Open Yash Raj" }).first().waitFor();
    if (await m.page.getByRole("button", { name: /Save all students/ }).count()) throw new Error("can export");
  }, m.page);
  await m.ctx.close();
  // Inside the Android app: the bars follow the theme, an export goes to the phone, and the system's Back works on the address.
  const a = await open({ phone: true });
  await step("inside the app: theme, export and Back reach the phone", async () => {
    await a.page.addInitScript(() => {
      window.asked = [];
      window.DockInAdmin = { ready: () => void window.asked.push(["ready", !!document.querySelector(".ad")]), theme: (d) => void window.asked.push(["theme", d]), save: (n, t) => (window.asked.push(["save", n, t.length]), true) };
    });
    await a.page.reload({ waitUntil: "domcontentloaded" });
    await a.settle();
    await a.page.waitForFunction(() => window.asked.some((x) => x[0] === "ready"));
    const ready = (await a.page.evaluate(() => window.asked)).filter((x) => x[0] === "ready");
    if (JSON.stringify(ready) !== '[["ready",true]]') throw new Error(JSON.stringify(ready));
    await a.page.getByRole("button", { name: "More", exact: true }).click();
    await a.page.getByRole("dialog").getByText(/Dark|Light/).first().click();
    await a.page.goBack();
    await a.page.getByRole("button", { name: "Students", exact: true }).click();
    await a.page.getByRole("button", { name: /Save all students/ }).click();
    await a.page.waitForFunction(() => window.asked.some((x) => x[0] === "save"));
    const asked = await a.page.evaluate(() => window.asked);
    const dark = asked.filter((x) => x[0] === "theme").map((x) => x[1]);
    if (new Set(dark).size !== 2) throw new Error(JSON.stringify(asked));
    if (!/csv$/.test(asked.at(-1)[1]) || asked.at(-1)[2] < 100) throw new Error(JSON.stringify(asked));
  }, a.page);
  await a.ctx.close();
  const o = await open({ old: true, hash: "#usage" });
  await step("before migration 0040: the rest works and it says what to run", async () => {
    await o.page.getByText(/Run 0040_admin_plus.sql/).waitFor();
    await o.page.getByRole("button", { name: "Control" }).click();
    await o.page.getByRole("switch", { name: "Snaps" }).click();
    await o.page.getByRole("alertdialog").getByRole("button", { name: "Switch off" }).click();
    await o.page.getByText(/does not know this switch yet/).waitFor();
    if ((await o.page.getByRole("switch", { name: "Snaps" }).getAttribute("aria-checked")) !== "true") throw new Error("says off");
  }, o.page);
  await o.ctx.close();
}

await browser.close();
console.log(`${ok} ok, ${problems.length} problems`);
for (const p of problems) console.log(` - ${p}`);
process.exit(problems.length ? 1 : 0);
