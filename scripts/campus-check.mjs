/**
 * The campus look (preview build only), page by page on a pretend phone with a
 * full semester behind it: nothing from the everyday app is missing, no page
 * scrolls sideways, and the everyday look is untouched when it is off.
 *
 *   node scripts/campus-check.mjs            # against a production build on :3000
 *   SHOTS=/tmp/x ONLY=mid,over THEME=dark WIDTH=360 node scripts/campus-check.mjs
 */
import { chromium } from "playwright";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";

const BASE = process.env.BASE ?? "http://localhost:3000";
const SHOTS = process.env.SHOTS ?? "/tmp/dockin-campus";
const WIDTHS = (process.env.WIDTH ?? "390").split(",").map(Number);
const THEMES = (process.env.THEME ?? "light").split(",");
const ONLY = process.env.ONLY?.split(",");
const EXE = process.env.CHROME;
mkdirSync(SHOTS, { recursive: true });

const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const add = (s, n) => {
  const d = new Date(`${s}T12:00:00`);
  d.setDate(d.getDate() + n);
  return ymd(d);
};
const wd = (s) => new Date(`${s}T12:00:00`).getDay();

const SUBJECTS = [
  ["dbms", "CSET202", "Database Management Systems", "P-LA-203", 0.66],
  ["fsd", "CSET218", "Full Stack Development", "P-CC-315", 0.92],
  ["os", "CSET209", "Operating Systems", "N-LA-004", 0.8],
  ["dm", "CSET213", "Discrete Mathematical Structures", "P-LA-101", 0.76],
  ["cn", "CSET207", "Computer Networks", "N-LH-107", 0.71],
  ["ai", "CSET211", "Statistical Machine Learning", "P-LH-206", 1],
];
/** weekday → [subject, from, to] */
const WEEK = {
  1: [["dbms", "09:25", "10:20"], ["os", "10:25", "11:20"], ["fsd", "14:15", "15:10"], ["fsd", "15:15", "16:10"]],
  2: [["dm", "09:25", "10:20"], ["dbms", "11:25", "12:20"], ["cn", "14:15", "15:10"], ["ai", "15:15", "16:10"]],
  3: [["cn", "08:30", "09:20"], ["os", "10:25", "11:20"], ["dbms", "14:15", "15:10"], ["dbms", "15:15", "16:10"]],
  4: [["ai", "09:25", "10:20"], ["dm", "10:25", "11:20"], ["fsd", "12:25", "13:20"]],
  5: [["cn", "09:25", "10:20"], ["ai", "11:25", "12:20"], ["dm", "12:25", "13:20"], ["os", "15:15", "16:10"]],
};

/** The college as the phone stores it on `today`: classes from `start`, marked up to `until`, posted up to `posted`. */
function college(start, until, posted, hm) {
  const rate = Object.fromEntries(SUBJECTS.map((s) => [s[0], s[4]]));
  const history = Object.fromEntries(SUBJECTS.map((s) => [`s-${s[0]}`, []]));
  const periods = [];
  let i = 0;
  for (let d = start; d <= posted; d = add(d, 1)) {
    for (const [id, from, to] of WEEK[wd(d)] ?? []) {
      const s = SUBJECTS.find((x) => x[0] === id);
      i++;
      if (d < until.d || (d === until.d && to < hm)) history[`s-${id}`].push({ date: d, from, to, present: d === until.d ? true : (i * 37) % 100 < rate[id] * 100, leave: "" });
      if (d >= add(until.d, -20)) periods.push({ date: d, from, to, name: `${s[2]} ( ${s[3]} )`, code: s[1], subId: `s-${id}`, room: s[3], teacher: "Divya Singh", kind: "LECTURE", status: "A" });
    }
  }
  const subjects = SUBJECTS.map(([id, code, name]) => {
    const h = history[`s-${id}`];
    const present = h.filter((x) => x.present).length;
    return { id: `s-${id}`, code, name, present, total: h.length, absent: h.length - present, leave: 0, duty: 0, pct: h.length ? (present / h.length) * 100 : 0 };
  });
  const present = subjects.reduce((a, s) => a + s.present, 0);
  const total = subjects.reduce((a, s) => a + s.total, 0);
  return {
    connected: true,
    overall: { pct: (present / total) * 100, present, total },
    subjects,
    periods,
    holidays: [{ title: "Republic Day", start: "2027-01-26", end: "2027-01-27" }],
    cafeteria: {
      facility: "First Floor",
      date: new Date().toISOString(),
      qr: "663474b11dd0e9412a1f793f,6899a3e84245c98c34c20825,PERM_CAF_QRCODE,6af67386ab597b7312276d14,80dd59d1fe5aa7e965ee5d6fa655222d",
      meals: [
        { meal: "Breakfast", label: "Breakfast 07:30 AM - 09:30 AM", items: "Indori Poha\nBoiled Egg\nBanana\nTea / Coffee" },
        { meal: "Lunch", label: "Lunch 12:00 PM - 03:00 PM", items: "Kadai Paneer\nRajma Masala\nSteamed Rice\nRoti\nBoondi Raita\nGreen Salad\nGulab Jamun" },
        { meal: "Snack", label: "Snack 5:00 PM - 06:00 PM", items: "Jhal Muri\nTea" },
        { meal: "Dinner", label: "Dinner 08:00 PM - 10:00 PM", items: "Aloo Gobhi\nHariyali Dal\nOnion Rice\nRoti" },
      ],
    },
    history,
  };
}

const SCENES = {
  morning: { at: "2026-11-17T09:40:00", start: "2026-08-03", posted: "2026-11-27" },
  mid: { at: "2026-11-17T13:05:00", start: "2026-08-03", posted: "2026-11-27" },
  night: { at: "2026-11-17T20:20:00", start: "2026-08-03", posted: "2026-11-27" },
  over: { at: "2026-12-29T10:40:00", start: "2026-08-03", posted: "2026-12-03", until: "2026-12-03" },
  stale: { at: "2027-01-05T10:40:00", start: "2026-08-03", posted: "2026-12-03", until: "2026-12-03" },
  eve: { at: "2026-12-31T20:40:00", start: "2026-08-03", posted: "2026-12-03", until: "2026-12-03" },
  newyear: { at: "2027-01-01T17:45:00", start: "2026-08-03", posted: "2026-12-03", until: "2026-12-03" },
  sem4: { at: "2027-02-10T13:05:00", start: "2027-01-04", posted: "2027-02-19", past: true },
  bare: { at: "2026-11-17T13:05:00", bare: true },
};

/** Gate passes the way MyCamu lists them: day outs with the gate's own out and in times, a leave, a cancelled one, one still waiting. */
function gatePasses(today, now) {
  const pass = (id, back, out, inn, more = {}) => {
    const d = add(today, -back);
    // Pass times are Indian clock time with a "Z"; the gate's own are real UTC.
    const gate = (hm) => (hm ? new Date(`${d}T${hm}:00+05:30`).toISOString() : undefined);
    return { _id: `gate-${id}`, passTyCode: "DOP", passTyNme: "Day Out Pass", frdt: `${d}T16:00:00.000Z`, todt: `${d}T19:00:00.000Z`, rson: ["Movie with friends", "Market", "Haircut"][id % 3], prntAp: "APPRVD", status: "CMPT", isCOut: true, isCIn: true, cOutDt: gate(out), cInDt: gate(inn), ...more };
  };
  const leave = add(today, -16);
  return [
    ...(now ? [pass(0, 0, null, null, { status: "", isCOut: false, isCIn: false })] : []),
    pass(1, 3, "16:10", "18:40"),
    pass(2, 9, "16:30", "18:55"),
    pass(3, 38, "15:50", "18:20"),
    pass(4, 40, null, null, { status: "CNCL", isCOut: false, isCIn: false }),
    pass(5, 16, "16:30", null, { passTyCode: "LEAVEOUT", passTyNme: "Leave Out Pass", frdt: `${leave}T17:00:00.000Z`, todt: `${add(leave, 3)}T18:00:00.000Z`, rson: "Going home", cInDt: new Date(`${add(leave, 3)}T17:20:00+05:30`).toISOString() }),
  ];
}

const REF = "qfwldkdwxkqjmscttlza";
const uid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const ME = uid(1);
const PEOPLE = ["Yash Rajput", "Riya Sharma", "Kabir Singh", "Ananya Gupta", "Dev Malhotra", "Ishaan Khan", "Meher Kaur"].map((name, i) => ({ id: uid(i + 2), name }));

const problems = [];
let ok = 0;
// The map is WebGL: this machine draws it in software.
const browser = await chromium.launch({ ...(EXE ? { executablePath: EXE } : {}), args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });

async function open({ scene, width, theme, ui = "campus", channel = "preview", fresh = false, noMap = false, noSnaps = false }) {
  const sc = SCENES[scene];
  const today = sc.at.slice(0, 10);
  const hm = sc.at.slice(11, 16);
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: 1, colorScheme: theme });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date(sc.at));
  const now = new Date(sc.at).getTime();
  const session = { access_token: "fake", refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(now / 1000) + 360000, user: { id: ME, aud: "authenticated", role: "authenticated", email: "x@dockin.app", app_metadata: {}, user_metadata: {}, created_at: sc.at } };
  const day = (classes) => ({ v: 1, at: now, target: 75, week: { [today]: classes } });
  const sent = [];
  // On the map: two in the mess, one live, one in a hostel, one with nothing right now, one known only from class.
  const row = (i, place, x = null, y = null, more = {}) => ({ user_id: PEOPLE[i].id, place, x, y, since: new Date(now - (i + 1) * 6 * 60_000).toISOString(), until: new Date(now + 3600_000).toISOString(), classes: true, look: null, ...more });
  const onMap = sc.bare ? [] : [row(0, "mess", null, null, { look: "0-1-2" }), row(1, "mess", null, null, { look: "2-0-3" }), row(2, "football", 560, 490, { since: new Date(now - 20_000).toISOString(), look: "4-2-1" }), row(3, "hostel"), row(4, null)];
  let myPlace = null;
  const places = [];
  const friendStats = PEOPLE.slice(0, 6).map((p, i) => ({
    user_id: p.id,
    updated_at: sc.at,
    data: day(i % 3 === 1 ? [{ from: "09:25", to: "10:20", name: "Computer Networks" }, { from: "12:30", to: "13:30", name: "Operating Systems" }] : [{ from: "08:30", to: "09:20", name: "DBMS" }, { from: "15:15", to: "16:10", name: "Maths" }]),
  }));
  // What has been said, newest last, and the snaps of the day.
  const direct = (i) => `d:${[ME, PEOPLE[i].id].sort().join(":")}`;
  const say = (n, i, by, min, body, more = {}) => ({ id: uid(200 + n), thread: direct(i), author: by === null ? ME : PEOPLE[by].id, body, kind: "text", data: null, reply_to: null, created_at: new Date(now - min * 60_000).toISOString(), deleted_at: null, edited_at: null, ...more });
  const talk = sc.bare ? [] : [
    say(1, 0, 0, 3000, "Kal ka DBMS assignment kiya?"),
    say(2, 0, null, 2990, "Half done, normalisation baki hai"),
    say(3, 0, 0, 2980, "Same. Raat ko library chalein?"),
    say(4, 0, null, 40, "Done. 9 baje milte hain"),
    say(5, 0, 0, 12, "Sent a snap", { data: { snap: uid(301) } }),
    say(6, 3, 3, 26, "Notes bhej de please, OS unit 3 wale"),
    say(7, 3, 3, 25, "Aur cricket kab hai?"),
    say(8, 2, null, 300, "Sent a snap", { data: { snap: uid(303) } }),
    say(9, 1, 1, 1500, "", { kind: "file", data: { name: "CN lab 4.pdf", size: 220000, type: "application/pdf", path: "x/y.pdf" } }),
    say(10, 4, null, 7000, "", { kind: "poll", data: { question: "Movie or Dabra?", options: ["Movie", "Dabra"] } }),
  ];
  const snap = (n, from, to, min, opened = false) => ({ id: uid(n), sender: from, receiver: to, created_at: new Date(now - min * 60_000).toISOString(), expires_at: new Date(now - min * 60_000 + 86400_000).toISOString(), opened });
  const snaps = sc.bare ? [] : [snap(301, PEOPLE[0].id, ME, 12), snap(302, PEOPLE[0].id, ME, 9), snap(303, ME, PEOPLE[2].id, 300, true)];
  const snapped = [];
  await ctx.route(/supabase\.co/, (route) => {
    const u = new URL(route.request().url());
    const json = (b, s = 200) => route.fulfill({ status: s, contentType: "application/json", body: JSON.stringify(b) });
    if (u.pathname.includes("/auth/v1/user")) return json(session.user);
    if (u.pathname.includes("/auth/v1/")) return json({});
    if (u.pathname.endsWith("/rpc/my_people")) return json(sc.bare ? [] : PEOPLE.map((p) => ({ user_id: p.id, name: p.name, avatar: null, branch: "CSE", year: 2, section: "E1", bio: null, attendance_state: "safe", friend_status: "accepted", requested_by: ME, requested_at: now - 1e8, since: now - 1e8 })));
    if (u.pathname.endsWith("/rpc/ensure_profile")) return json([{ user_id: ME, code: "SACH1234", name: "Sachin", avatar: null, share_attendance: false }]);
    if (u.pathname.endsWith("/friend_stats") && !sc.bare) return json(friendStats);
    if (/\/rpc\/snap/.test(u.pathname) && noSnaps) return json({ code: "PGRST202", message: "none" }, 404);
    if (u.pathname.endsWith("/rpc/snaps_mine")) return json(snaps);
    if (u.pathname.endsWith("/rpc/snap_friends")) return json(sc.bare ? [] : PEOPLE.slice(0, 4).map((p) => p.id));
    if (u.pathname.endsWith("/rpc/snap_open")) {
      const { p_id } = JSON.parse(route.request().postData());
      const it = snaps.find((x) => x.id === p_id);
      if (!it || it.opened) return json({ code: "P0001", message: "gone" }, 400);
      it.opened = true;
      snapped.push(["open", p_id]);
      return json(`${it.sender}/pic.webp`);
    }
    if (u.pathname.endsWith("/rpc/snap_send")) {
      const b = JSON.parse(route.request().postData());
      snapped.push(["send", b]);
      return json(b.p_to.map((r, i) => ({ id: uid(400 + i), receiver: r })));
    }
    if (u.pathname.includes("/storage/v1/object/snaps/")) {
      if (route.request().method() === "POST") {
        snapped.push(["upload", route.request().postDataBuffer()?.length ?? 0]);
        return json({ Key: "snaps/x", Id: "x" });
      }
      return route.fulfill({ status: 200, contentType: "image/webp", body: readFileSync(new URL("../public/cp-gate-day-snow.webp", import.meta.url)) });
    }
    if (u.pathname.endsWith("/messages") && route.request().method() === "GET") return json(u.searchParams.has("or") || u.searchParams.has("id") ? [] : talk);
    if (u.pathname.endsWith("/messages") && route.request().method() === "POST") {
      const b = JSON.parse(route.request().postData() || "{}");
      sent.push(b);
      return json([{ author: ME, created_at: new Date().toISOString(), deleted_at: null, data: null, reply_to: null, ...b }], 201);
    }
    if (u.pathname.endsWith("/rpc/campus_people")) return !noMap ? json([...onMap, ...(myPlace ? [myPlace] : [])]) : json({ code: "PGRST202", message: "none" }, 404);
    if (u.pathname.endsWith("/campus_places")) {
      const verb = route.request().method();
      if (verb === "POST") myPlace = { user_id: ME, ...[JSON.parse(route.request().postData() || "{}")].flat()[0] };
      if (verb === "DELETE") myPlace = null;
      places.push([verb, myPlace]);
      return json([], verb === "POST" ? 201 : 200);
    }
    if (u.pathname.endsWith("/identities")) {
      const row = { user_id: ME, enrollment: "S25CSEU0155", verified_at: sc.at };
      return json((route.request().headers()["accept"] ?? "").includes("vnd.pgrst.object") ? row : [row]);
    }
    return json([]);
  });
  page.on("pageerror", (e) => problems.push(`${scene}: uncaught ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !/Failed to load resource|net::ERR|WebSocket/.test(m.text())) problems.push(`${scene}: console ${m.text().slice(0, 200)}`);
  });
  const camu = sc.bare ? { connected: false } : { ...college(sc.start, { d: sc.until ?? today }, sc.posted, sc.until ? "23:59" : hm), syncedAt: now, historyAt: now };
  await page.addInitScript(
    ({ camu, ref, session, ui, channel, fresh, passes }) => {
      if (!fresh) {
        localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(session));
        localStorage.setItem("dockin-setup-v1", "1");
      }
      if (ui && !localStorage.getItem("dockin-ui")) localStorage.setItem("dockin-ui", ui);
      const calls = [];
      window.__calls = calls;
      const state = { camu, lms: { connected: false } };
      const m = {
        status: () => ({ notifications: "granted", battery: true, sdk: 34, maker: "Pretend", version: "3.0", build: 100, exact: true }),
        college: () => state,
        syncCollege: () => state,
        renewCamu: () => state,
        checkUpdate: () => ({ current: 100, latest: 100, ready: false, canInstall: true }),
        channel: () => ({ channel, speech: true }),
        camuCanMakePass: () => ({ ok: false, connected: true, taught: false }),
        camuIdentity: () => ({ connected: false, enrollment: "", stuId: "", name: "" }),
        camuPasses: () => ({ items: JSON.stringify(passes) }),
        // Sem 2, as MyCamu's own page would have told it.
        camuSemesters: () => ({ items: JSON.stringify([{ sem: "x2", name: "Semester II", n: 2, present: 251, total: 300, subjects: [{ id: "p", code: "CSET106", name: "Discrete Structures", present: 44, total: 50 }] }]) }),
        openCamu: () => ({}),
      };
      const names = ["appReady", "setLive", "scheduleReminders", "setWidgets", ...Object.keys(m)];
      window.androidBridge = { postMessage() {} };
      window.Capacitor = {
        PluginHeaders: [{ name: "DockIn", methods: [...names.map((name) => ({ name, rtype: "promise" })), { name: "addListener", rtype: "callback" }, { name: "removeListener", rtype: "promise" }] }],
        nativePromise(_p, method, options) {
          calls.push(method);
          if (method === "setWidgets") window.__widgets = options?.data;
          return Promise.resolve((m[method] ?? (() => ({})))());
        },
        nativeCallback: () => "1",
      };
    },
    { camu, ref: REF, session, ui, channel, fresh, passes: sc.bare ? [] : gatePasses(today, scene === "mid") },
  );
  await page.goto(`${BASE}/onboarding`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1200);
  if (fresh) {
    // The phone says "preview" once and it is remembered: the next open paints the new look.
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1200);
    page.setDefaultTimeout(5000);
    return { ctx, page, sent };
  }
  await page.evaluate(
    async ({ theme, today, bare, past, now }) => {
      const add = (s, n) => {
        const d = new Date(`${s}T12:00:00`);
        d.setDate(d.getDate() + n);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      };
      await new Promise((res) => {
        const r = indexedDB.open("dockin");
        r.onsuccess = () => {
          const tx = r.result.transaction(["profile", "tasks"], "readwrite");
          tx.objectStore("profile").put({
            id: "me", name: bare ? "Aarav" : "Sachin Kumar", target: 75, theme, onboarded: true, createdAt: now - 1e10, updatedAt: now,
            ...(bare ? {} : { branch: "BTech CSE", year: 2, roll: "S25CSEU0155", bio: "Building DockIn" }),
            ...(past ? { semesters: [{ key: "2026-odd", label: "Sem 3", present: 214, total: 270, last: "2026-12-03", subjects: [{ name: "Database Management Systems", code: "CSET202", present: 41, total: 60 }, { name: "Full Stack Development", code: "CSET218", present: 52, total: 56 }] }] } : {}),
          });
          const t = (id, title, kind, due, extra = {}) => tx.objectStore("tasks").put({ id, title, notes: "", kind, subjectId: null, dueDate: due, dueTime: "23:59", room: "", priority: "normal", done: false, doneAt: null, subtasks: [], createdAt: now, updatedAt: now, deletedAt: null, ...extra });
          if (!bare) {
            t("t1", "DBMS normalisation assignment", "assignment", today);
            t("t2", "OS scheduling lab record", "assignment", add(today, -1));
            t("t3", "FSD project demo", "project", add(today, 3));
            t("t4", "Computer Networks end term", "exam", add(today, 9), { room: "P-LH-206", dueTime: "10:00" });
            t("t5", "ML lab 6", "assignment", add(today, 2), { source: "lms", url: "https://lms.example/1" });
            t("t6", "Return library book", "assignment", add(today, -4), { done: true, doneAt: now });
          }
          tx.oncomplete = () => res();
          tx.onerror = () => res();
        };
        r.onerror = () => res();
      });
    },
    { theme, today, bare: !!sc.bare, past: !!sc.past, now },
  );
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2600);
  for (const name of ["Remind me later", "Maybe later", "Not now", "Later"]) {
    const b = page.getByRole("button", { name, exact: true });
    if (await b.count()) await b.first().click().catch(() => {});
  }
  await page.waitForTimeout(300);
  page.setDefaultTimeout(5000);
  return { ctx, page, sent, places, snapped };
}

async function step(name, fn, page) {
  try {
    await fn();
    ok++;
  } catch (e) {
    problems.push(`${name}: ${e.message.split("\n")[0]}`);
    await page?.screenshot({ path: `${SHOTS}/FAIL-${name.replace(/\W+/g, "-").slice(0, 50)}.png` }).catch(() => {});
    console.log(`FAIL ${name}: ${process.env.LONG ? e.message : e.message.split("\n")[0]}`);
  }
}

const go = async (page, path) => {
  await page.evaluate((p) => {
    const a = document.createElement("a");
    a.href = p;
    document.body.append(a);
    a.click();
    a.remove();
  }, path);
  await page.waitForTimeout(700);
};
/** The tab that is on screen (the others stay mounted, hidden). */
const wide = (page) =>
  page.evaluate(() => {
    const over = document.documentElement.scrollWidth - window.innerWidth;
    if (over <= 0) return null;
    // Name what sticks out, unless something inside the page clips it.
    const clipped = (e) => {
      for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).overflowX !== "visible") return true;
      return false;
    };
    const el = [...document.querySelectorAll("body *")].find((e) => e.getBoundingClientRect().right > window.innerWidth + 1 && !clipped(e)) ?? [...document.querySelectorAll("body *")].sort((a, b) => b.scrollWidth - a.scrollWidth)[0];
    return `${over}px: ${el ? `${el.tagName}.${el.getAttribute("class")}` : "?"}`;
  });
/** Scenes and full screens must reach both edges: a phone wider than the old 28rem column showed a strip either side. */
const gaps = (page) =>
  page.evaluate(() => {
    for (const e of document.querySelectorAll(".cp-scene, [role=dialog].ask-screen, .anim-sheet")) {
      if (!e.offsetParent && getComputedStyle(e).position !== "fixed") continue;
      const r = e.getBoundingClientRect();
      if (r.width && (r.left > 0.5 || r.right < window.innerWidth - 0.5)) return `${e.className} stops ${Math.round(r.left)}px / ${Math.round(window.innerWidth - r.right)}px short of the edges`;
    }
    return "";
  });
const PAGES = { today: "/", timetable: "/timetable", attendance: "/attendance", mess: "/cafeteria", friends: "/circle", tasks: "/tasks", outpass: "/outpass", profile: "/settings" };
const see = (page, text) => page.getByText(text).filter({ visible: true }).first().waitFor({ timeout: 4000 });

for (const theme of THEMES)
  for (const width of WIDTHS)
    for (const scene of Object.keys(SCENES)) {
      if (ONLY && !ONLY.includes(scene)) continue;
      const { ctx, page, places, snapped } = await open({ scene, width, theme });
      const tag = `${scene}-${theme}-${width}`;
      for (const [name, path] of Object.entries(PAGES)) {
        await step(`${tag} ${name}`, async () => {
          await go(page, path);
          if (name === "outpass") {
            await page.waitForTimeout(900);
            await page.screenshot({ path: `${SHOTS}/${tag}-outpass-tour.png` });
            const skip = page.getByRole("button", { name: "Skip" }).last();
            if (await skip.count()) await skip.click();
          }
          await page.screenshot({ path: `${SHOTS}/${tag}-${name}.png`, fullPage: true });
          const over = await wide(page);
          const gap = await gaps(page);
          if (gap) throw new Error(gap);
          if (over) throw new Error(`scrolls sideways by ${over}`);
        }, page);
      }
      // What the home-screen widgets were handed, for scripts/widget-preview.mjs.
      await step(`${tag} widgets get the new look`, async () => {
        const w = await page.evaluate(() => window.__widgets ?? "");
        writeFileSync(`${SHOTS}/${scene}-widgets.json`, w);
        const d = JSON.parse(w);
        if (d.ui !== "campus") throw new Error("the summary does not say campus");
        if (SCENES[scene].until && !(d.att.pct === 0 && d.att.sem === "Sem 4")) throw new Error(`attendance widget is not at zero: ${d.att.sem} ${d.att.pct}`);
      }, page);
      if (process.env.FLOWS !== "0" && !SCENES[scene].bare) {
        await flows(page, tag, scene);
        await campusMap(page, tag, places);
        await liveMap(page, tag, places);
        await snapFlow(page, tag, snapped);
        if (["over", "eve", "newyear"].includes(scene)) await snowFlow(page, tag);
      }
      await ctx.close();
      console.log(`done ${tag}`);
    }

/** Snow falls over every tab, never takes a tap, costs a slow phone almost nothing, and can be switched off. */
async function snowFlow(page, tag) {
  await step(`${tag} snow: light, out of the way, and off when asked`, async () => {
    await go(page, "/");
    await page.locator(".sn-sky").waitFor({ state: "attached" });
    const cdp = await page.context().newCDPSession(page);
    await page.waitForTimeout(800);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 });
    await cdp.send("Performance.enable");
    const script = async () => (await cdp.send("Performance.getMetrics")).metrics.find((m) => m.name === "ScriptDuration").value;
    const a = await script();
    await page.waitForTimeout(3000);
    const used = Math.round(((await script()) - a) / 3 * 100);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
    console.log(`     snow at 6x slower: ${used}% of one core in script`);
    if (used > 12) throw new Error(`snow takes ${used}% of a slow phone`);
    await go(page, "/settings");
    await page.getByRole("button", { name: /^Appearance/ }).filter({ visible: true }).click();
    await page.getByRole("switch", { name: "Snow and New Year lights" }).click();
    await page.waitForTimeout(300);
    if (await page.locator(".sn-sky").count()) throw new Error("it still snows");
    await page.getByRole("switch", { name: "Snow and New Year lights" }).click();
    await page.getByRole("button", { name: "Close" }).filter({ visible: true }).first().click();
    await page.waitForTimeout(400);
  }, page);
}

/** Snaps: a friend's opens once, and one of mine goes from the camera to a friend. */
async function snapFlow(page, tag, snapped) {
  const shot = (n) => page.screenshot({ path: `${SHOTS}/${tag}-${n}.png` });
  const vis = (role, name) => page.getByRole(role, { name }).filter({ visible: true }).first();
  await step(`${tag} snap: a friend's opens, moves to the next, and is gone`, async () => {
    await go(page, "/circle");
    await vis("button", /^Yash Rajput, new snap/).click();
    const v = page.getByRole("dialog", { name: "Snap from Yash Rajput" });
    await v.getByRole("img", { name: /Snap from/ }).waitFor();
    await page.waitForTimeout(400);
    await shot("snap-view");
    await v.getByRole("button", { name: "Next snap" }).click();
    await page.waitForTimeout(500);
    await v.getByRole("img", { name: /Snap from/ }).waitFor();
    await v.getByRole("button", { name: "Close" }).click();
    await v.waitFor({ state: "detached" });
    await page.waitForTimeout(400);
    if (snapped.filter((x) => x[0] === "open").length !== 2) throw new Error("not both were opened");
    if (await page.getByRole("button", { name: /new snap/ }).filter({ visible: true }).count()) throw new Error("it can be opened again");
  }, page);
  await step(`${tag} snap: photo, words, stamp, sent to one friend`, async () => {
    // In the chat the same snap says it is over.
    await vis("button", /^Yash Rajput/).click();
    await page.getByText("Opened").filter({ visible: true }).first().waitFor();
    await page.waitForTimeout(500);
    await shot("chat");
    await vis("button", "Back").click();
    await page.waitForTimeout(400);
    await page.locator(".cp-dock").getByText("Today", { exact: true }).click();
    await vis("button", /Send a snap/).click();
    const c = page.getByRole("dialog", { name: "Snap camera" });
    await page.waitForFunction(() => document.querySelector(".sp-shot")?.disabled === false);
    await shot("snap-camera");
    await c.getByRole("button", { name: "Take the photo" }).click();
    await c.getByRole("button", { name: "Write on the photo" }).click();
    await c.getByLabel("Words on the photo").fill("Library mein seat rakh li, jaldi aa");
    await c.getByRole("button", { name: "Done" }).click();
    await c.getByRole("button", { name: /on the photo$/ }).first().click();
    await page.waitForTimeout(300);
    await shot("snap-edit");
    await c.getByRole("button", { name: "Send to" }).click();
    await c.getByRole("checkbox", { name: /Riya Sharma/ }).click();
    await page.waitForTimeout(300);
    await shot("snap-send");
    await c.getByRole("button", { name: "Send", exact: true }).click();
    await c.waitFor({ state: "detached" });
    const [up, send] = [snapped.find((x) => x[0] === "upload"), snapped.find((x) => x[0] === "send")];
    if (!(up?.[1] > 2000 && up[1] < 900_000)) throw new Error(`the photo is ${up?.[1]} bytes`);
    if (send?.[1].p_to.length !== 1 || !/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(webp|jpg)$/.test(send[1].p_path)) throw new Error(JSON.stringify(send));
  }, page);
}

/** Live location: only a point on DockIn's own drawing, only on campus, and it stops with the map. */
async function liveMap(page, tag, places) {
  const map = page.getByRole("dialog", { name: "Campus map" });
  const ctx = page.context();
  await step(`${tag} map: live location on campus, outside it, and off`, async () => {
    await ctx.grantPermissions(["geolocation"]);
    await ctx.setGeolocation({ latitude: 28.45109, longitude: 77.58395, accuracy: 9 });
    await go(page, "/circle");
    await page.evaluate(() => [...document.querySelectorAll(".cm-card")].find((e) => e.offsetParent).click());
    await map.getByRole("button", { name: "Turn on" }).click();
    await map.getByRole("button", { name: "Hide me" }).waitFor();
    await map.getByRole("switch", { name: /Live location/ }).click();
    await map.getByText("Friends see you: Zero Point").waitFor();
    const last = places.at(-1)[1];
    if (last.place !== "zero" || Math.abs(last.x - 421) > 2 || Math.abs(last.y - 162) > 2) throw new Error(`shared ${JSON.stringify(last)}`);
    if (/28\.4|77\.5/.test(JSON.stringify(places))) throw new Error("real coordinates left the phone");
    await page.locator(".cm-face.live.me").waitFor({ state: "attached" });
    await page.screenshot({ path: `${SHOTS}/${tag}-map-live.png` });
    const n = places.length;
    await ctx.setGeolocation({ latitude: 28.6139, longitude: 77.209, accuracy: 9 });
    await page.getByText(/outside the campus/).first().waitFor({ timeout: 15000 });
    if (places.length !== n) throw new Error("something was shared from outside");
    const sw = map.getByRole("switch", { name: /Live location/ });
    if ((await sw.getAttribute("aria-checked")) !== "true") throw new Error("a lost signal switched it off");
    await sw.click();
    await page.waitForTimeout(400);
    if (places.at(-1)[1].x !== null) throw new Error("switched off, but the point stayed");
    await map.getByRole("button", { name: "Hide me" }).click();
    await map.getByText("You are hidden").waitFor();
    if (places.at(-1)[0] !== "DELETE") throw new Error("hiding did not delete the row");
    await page.goBack();
    await map.waitFor({ state: "detached" });
  }, page);
}

/** The campus map: opens at once, shows who chose to be seen, and shares nothing until asked. */
async function campusMap(page, tag, places) {
  const map = page.getByRole("dialog", { name: "Campus map" });
  await step(`${tag} map: opening it never holds up a phone six times slower than this machine`, async () => {
    await go(page, "/circle");
    await page.waitForTimeout(500);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 });
    await page.evaluate(() => {
      window.__long = [];
      new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push(Math.round(e.duration)))).observe({ type: "longtask" });
      window.__t0 = performance.now();
    });
    await page.evaluate(() => [...document.querySelectorAll(".cm-card")].find((e) => e.offsetParent).click());
    await map.waitFor();
    const seen = await page.evaluate(() => Math.round(performance.now() - window.__t0));
    await map.getByText("Opening the campus").waitFor({ state: "detached", timeout: 30000 });
    const { t, long } = await page.evaluate(() => ({ t: Math.round(performance.now() - window.__t0), long: window.__long }));
    await page.waitForTimeout(1500);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
    console.log(`     map at 6x slower: screen in ${seen} ms, campus drawn in ${t} ms, long tasks ${long.sort((a, b) => b - a).slice(0, 6).join(", ")}`);
    await page.goBack();
    await map.waitFor({ state: "detached" });
  }, page);
  await step(`${tag} map: opens from Friends with the friends who share`, async () => {
    await go(page, "/circle");
    await page.getByRole("button", { name: /^Campus map/ }).filter({ visible: true }).click();
    await map.waitFor();
    await map.getByText("4 friends on campus").waitFor();
    await map.getByText(/You are hidden/).waitFor();
    await map.getByText("Opening the campus").waitFor({ state: "detached", timeout: 15000 });
    await page.locator(".cm-face.on").first().waitFor();
    await page.waitForTimeout(3500);
    await page.screenshot({ path: `${SHOTS}/${tag}-map.png` });
    if (places.length) throw new Error("something was shared before it was switched on");
    if (await page.locator(".cm-face").count() !== 2) throw new Error(`${await page.locator(".cm-face").count()} groups of faces on the map, expected the mess and the live one`);
    const over = await wide(page);
    if (over) throw new Error(`scrolls sideways by ${over}`);
  }, page);
  await step(`${tag} map: the finger moves the ground, not the page`, async () => {
    const mid = async () => page.evaluate(() => document.querySelector(".cm-face.live").style.transform);
    const was = await mid();
    const box = await page.locator(".cm-world").boundingBox();
    await page.mouse.move(box.width / 2, 300);
    await page.mouse.down();
    for (let i = 1; i <= 8; i++) await page.mouse.move(box.width / 2 - i * 9, 300);
    await page.mouse.up();
    await page.waitForTimeout(900);
    if ((await mid()) === was) throw new Error("dragging did not move the map");
  }, page);
  await step(`${tag} map: a place, who is there, and I'm here`, async () => {
    await map.getByLabel("Search the campus", { exact: true }).fill("mess");
    await map.locator(".cm-hits").getByRole("button", { name: "Mess", exact: true }).click();
    await map.getByText("2 people you know here").waitFor();
    await map.getByRole("button", { name: "I'm here, show my friends" }).click();
    await map.getByText("3 people you know here").waitFor();
    await page.waitForTimeout(1800);
    await page.screenshot({ path: `${SHOTS}/${tag}-map-place.png` });
    const last = places.at(-1)[1];
    if (last.place !== "mess" || last.x !== null) throw new Error(`shared ${JSON.stringify(last)}`);
  }, page);
  await step(`${tag} map: a hostel is only ever "hostel", and a site takes nobody`, async () => {
    await map.getByLabel("Search the campus", { exact: true }).fill("D4");
    await map.locator(".cm-hits").getByRole("button", { name: "D4", exact: true }).click();
    await map.getByRole("button", { name: "I'm here", exact: true }).click();
    await map.getByText("You are here").waitFor();
    const last = places.at(-1)[1];
    if (last.place !== "hostel" || JSON.stringify(last).includes("d4")) throw new Error(`shared ${JSON.stringify(last)}`);
    await map.getByLabel("Search the campus", { exact: true }).fill("O block");
    await map.locator(".cm-hits").getByRole("button", { name: "O Block", exact: true }).click();
    await map.getByText(/Under construction/).waitFor();
    if (await map.getByRole("button", { name: /I'm here/ }).count()) throw new Error("a building site offers I'm here");
  }, page);
  await step(`${tag} map: hide me deletes it, Back closes it, a friend's chat opens`, async () => {
    await map.getByRole("button", { name: "Close", exact: true }).click();
    await map.getByText("Friends see you: In hostel").waitFor();
    await page.screenshot({ path: `${SHOTS}/${tag}-map-on.png` });
    await map.getByRole("button", { name: "Hide me" }).click();
    await map.getByText(/You are hidden/).waitFor();
    if (places.at(-1)[0] !== "DELETE") throw new Error("hiding did not delete the row");
    await page.goBack();
    await map.waitFor({ state: "detached" });
    for (let i = 0; i < 3; i++) {
      await go(page, "/");
      await go(page, "/circle?map=1");
      await map.waitFor();
      if (i < 2) await page.goBack();
      if (i < 2) await map.waitFor({ state: "detached" });
    }
    await map.getByLabel("Search the campus", { exact: true }).fill("mess");
    await map.locator(".cm-hits").getByRole("button", { name: "Mess", exact: true }).click();
    await map.getByRole("button", { name: "Message Yash Rajput" }).click();
    await page.locator(".chat-root").waitFor();
    await map.waitFor({ state: "detached" });
    await page.goBack();
    await page.waitForTimeout(500);
  }, page);
}

async function flows(page, tag, scene) {
  const vis = (role, name, exact = false) => page.getByRole(role, { name, exact }).filter({ visible: true }).first();
  const over = SCENES[scene].until;
  await step(`${tag} planner: a subject says where missing classes leaves it`, async () => {
    await go(page, "/attendance");
    await vis("tab", "Planner").click();
    if (over) return see(page, /planner starts working/);
    await vis("button", /^One more Database/).click();
    await vis("button", /^One more Database/).click();
    await see(page, /2 classes missed/);
    await see(page, "Trip calculator");
    await page.screenshot({ path: `${SHOTS}/${tag}-planner.png`, fullPage: true });
  }, page);
  await step(`${tag} subjects, history and a subject's own list`, async () => {
    await vis("tab", "Subjects").click();
    if (!over) {
      await page.getByLabel("Search subject").filter({ visible: true }).fill("oper");
      await vis("button", /Operating Systems/).click();
      await page.getByRole("dialog").getByText(/attended/).first().waitFor({ timeout: 3000 });
      await page.waitForTimeout(700);
      await page.screenshot({ path: `${SHOTS}/${tag}-subject.png` });
      await page.keyboard.press("Escape");
      await page.waitForTimeout(400);
    }
    await vis("tab", "History").click();
    if (over) await see(page, /No Sem 4 classes yet/);
    else await see(page, /December 2026|November 2026|February 2027/);
    await page.screenshot({ path: `${SHOTS}/${tag}-history.png` });
  }, page);
  await step(`${tag} every semester has its tab, and one from before DockIn can be typed`, async () => {
    await go(page, "/attendance");
    await vis("tab", scene === "sem4" || over ? "Sem 4" : "Sem 3").waitFor();
    if (over) {
      await see(page, /Sem 4 starts/);
      await vis("tab", "Sem 3").click();
      await see(page, "Sem 3 subjects");
      await page.screenshot({ path: `${SHOTS}/${tag}-sem3.png` });
    }
    await vis("tab", "Sem 2").click();
    await see(page, "251 of 300");
    await see(page, "Discrete Structures");
    await vis("tab", "Sem 1").click();
    await page.screenshot({ path: `${SHOTS}/${tag}-sem1.png` });
    await vis("button", "Get it from MyCamu").waitFor();
    await vis("button", "Type it").click();
    await page.getByLabel("Classes attended").fill("212");
    await page.getByLabel("Classes held").fill("180");
    await see(page, /can't be more than held/);
    await page.getByLabel("Classes held").fill("260");
    await see(page, "81.5%");
    await page.waitForTimeout(350);
    await page.screenshot({ path: `${SHOTS}/${tag}-sem1-type.png` });
    await vis("button", "Save", true).click();
    await see(page, "212 of 260");
    await vis("tab", scene === "sem4" || over ? "Sem 4" : "Sem 3").click();
  }, page);
  if (!over)
    await step(`${tag} slider and semester end`, async () => {
      await vis("tab", "Overview").click();
      const r = page.locator(".cp-range").filter({ visible: true });
      await r.fill("4");
      await see(page, /next 4, land at/);
      await vis("button", /Last teaching day/).click();
      await page.getByLabel("Last teaching day", { exact: true }).fill(scene === "sem4" ? "2027-04-23" : "2026-11-30");
      await page.getByRole("button", { name: "Save", exact: true }).click();
      await page.getByRole("dialog").waitFor({ state: "detached" });
      await page.waitForTimeout(300);
      await see(page, /Skips are counted up to this day/);
    }, page);
  await step(`${tag} calendar and trip calculator`, async () => {
    await go(page, "/timetable");
    await vis("tab", "Calendar and trips").click();
    await see(page, "Trip calculator");
    await page.screenshot({ path: `${SHOTS}/${tag}-calendar.png`, fullPage: true });
    await vis("tab", "Week").click();
    await vis("button", "Next week").click();
    await vis("button", "Previous week").click();
  }, page);
  await step(`${tag} today: a to-do in, a to-do done, and the mess pass`, async () => {
    await go(page, "/");
    await page.getByLabel("Add a to-do").fill("DBMS quiz friday");
    await page.getByRole("button", { name: "Add", exact: true }).filter({ visible: true }).click();
    await see(page, /Added: DBMS quiz/);
    await vis("checkbox", "Done: OS scheduling lab record").click();
    await page.waitForTimeout(400);
    if (await page.getByRole("checkbox", { name: "Done: OS scheduling lab record" }).filter({ visible: true }).count()) throw new Error("still on the list");
    await vis("button", /^Mess QR/).click();
    await page.waitForTimeout(500);
    const box = await page.getByRole("dialog").getByRole("img", { name: "Mess pass QR code" }).boundingBox();
    if (!box || box.width > 260 || box.width < 170) throw new Error(`the QR is ${box?.width}px wide`);
    await page.screenshot({ path: `${SHOTS}/${tag}-messqr.png` });
    await page.keyboard.press("Escape");
    await page.waitForTimeout(350);
  }, page);
  await step(`${tag} character`, async () => {
    await go(page, "/settings");
    await vis("button", /Your character/).click();
    await page.getByRole("radio", { name: "Curly" }).click();
    await page.getByRole("radio", { name: "Hoodie 2" }).click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}/${tag}-character.png` });
    await page.getByRole("button", { name: "Done", exact: true }).click();
    for (const t of ["Appearance", "College accounts", "Backup & Sync", "Updates", "About DockIn", "Log out", "Outpass"]) await see(page, t);
  }, page);
  await step(`${tag} appearance sheet`, async () => {
    await vis("button", /^Appearance/).click();
    await page.waitForTimeout(350);
    await page.screenshot({ path: `${SHOTS}/${tag}-appearance.png` });
    await page.keyboard.press("Escape");
    await page.waitForTimeout(350);
  }, page);
  await step(`${tag} new task and a tick`, async () => {
    await go(page, "/tasks");
    await vis("button", "Add task").click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${SHOTS}/${tag}-newtask.png` });
    if (await gaps(page)) throw new Error(await gaps(page));
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
    await vis("tab", /Exams/).click();
    await see(page, "Computer Networks end term");
    await vis("tab", /History/).click();
    await see(page, "Return library book");
    await page.getByLabel("Quick add a task").fill("DSA quiz monday");
    await vis("button", "Add the task you typed").click();
  }, page);
  await step(`${tag} bell and outpass`, async () => {
    await go(page, "/");
    await vis("button", "Updates").click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${SHOTS}/${tag}-updates.png` });
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
    await vis("link", "Outpass").click();
    await page.waitForTimeout(500);
    if (await vis("tab", "New pass").getAttribute("aria-selected") !== "true") throw new Error("did not open on New pass");
    await vis("tab", /^History/).click();
    await see(page, /Movie with friends|Market/);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${SHOTS}/${tag}-outpass-history.png`, fullPage: true });
    await vis("button", /Going home/).click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${SHOTS}/${tag}-outpass-one.png` });
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
    // Away and back: a new pass again, not wherever it was left.
    await vis("link", /^Tasks/).click();
    await vis("link", "Outpass").click();
    await page.waitForTimeout(300);
    if (await vis("tab", "New pass").getAttribute("aria-selected") !== "true") throw new Error("came back on History");
  }, page);
  await step(`${tag} outpass: a line, a correction, and the time picker`, async () => {
    const line = page.locator("textarea").filter({ visible: true }).first();
    const say = async (t) => {
      await line.fill(t);
      await vis("button", /^(Fill|Fill it|Go|Fill the form)/).click();
      await page.waitForTimeout(500);
    };
    await say("kal 4 baje market jaana hai");
    await see(page, "Going out");
    await page.screenshot({ path: `${SHOTS}/${tag}-outpass-read.png`, fullPage: true });
    await say("5 baje kar do");
    const out = page.getByLabel("Going out time").filter({ visible: true });
    if ((await out.inputValue()) !== "5:00") throw new Error(`going out is ${await out.inputValue()}`);
    await out.click();
    await out.pressSequentially("335");
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${SHOTS}/${tag}-outpass-time.png` });
    await out.press("Enter");
    if ((await out.inputValue()) !== "3:35") throw new Error(`typed 335, got ${await out.inputValue()}`);
    await vis("radiogroup", "Going out, AM or PM").getByRole("radio", { name: "AM" }).click();
    await see(page, /gate is open for passes/);
    await vis("radiogroup", "Going out, AM or PM").getByRole("radio", { name: "PM" }).click();
    if (await page.getByText(/gate is open for passes/).filter({ visible: true }).count()) throw new Error("3:35 PM refused");
    await say("sunday ko ghar jaana hai");
    await see(page, "When are you coming back?");
    if ((await vis("radio", /^Leave/).getAttribute("aria-checked")) !== "true") throw new Error("leave not picked");
    await page.screenshot({ path: `${SHOTS}/${tag}-outpass-leave.png`, fullPage: true });
    const over = await wide(page);
    if (over) throw new Error(`scrolls sideways by ${over}`);
  }, page);
}

// The screens inside the pages: chat, contact and group info, compare, friends, QR.
for (const theme of THEMES)
  for (const width of WIDTHS) {
    if (ONLY && !ONLY.includes("inner")) continue;
    const { ctx, page } = await open({ scene: "mid", width, theme });
    const tag = `inner-${theme}-${width}`;
    const vis = (role, name, exact = false) => page.getByRole(role, { name, exact }).filter({ visible: true }).first();
    const shot = async (n) => {
      await page.waitForTimeout(700);
      await page.screenshot({ path: `${SHOTS}/${tag}-${n}.png` });
    };
    const home = async () => {
      await page.goto(`${BASE}/circle`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(1800);
    };
    await home();
    await step(`${tag} chat sends, and its info page opens and closes`, async () => {
      await vis("button", /^Meher/).click();
      await shot("chat-empty");
      await page.getByLabel("Message", { exact: true }).fill("Kal DBMS lab hai?");
      await page.getByLabel("Send", { exact: true }).click();
      await page.getByRole("dialog").getByText("Kal DBMS lab hai?").waitFor();
      await shot("chat");
      await page.getByRole("button", { name: "Meher Kaur info" }).click();
      const info = page.getByRole("dialog", { name: "Meher Kaur info" });
      for (const t of ["Files & documents", "Mute notifications", "Pin chat", "Clear chat", "Remove friend", "Block Meher Kaur"]) await info.getByText(t).waitFor();
      await shot("contact");
      await info.getByRole("button", { name: "Back", exact: true }).click();
      await info.waitFor({ state: "detached" });
      await page.getByRole("button", { name: "Chat menu" }).click();
      await shot("chat-menu");
    }, page);
    for (const [n, name] of [["compare", /Compare with friends/], ["friends", "All friends"], ["newgroup", "New group"], ["qr", "My QR"], ["add", "Add friend"]])
      await step(`${tag} ${n}`, async () => {
        await home();
        await vis("button", name).click();
        await shot(n);
      }, page);
    await ctx.close();

    const f = await open({ scene: "bare", width, theme, fresh: true });
    const fv = (role, name) => f.page.getByRole(role, { name }).filter({ visible: true }).first();
    const fs = async (n) => {
      await f.page.waitForTimeout(700);
      await f.page.screenshot({ path: `${SHOTS}/${tag}-${n}.png` });
    };
    await step(`${tag} welcome, sign in, name, setup`, async () => {
      await fs("w1");
      await fv("button", "Get started").click();
      await fs("w2");
      await fv("button", "Next").click();
      await fs("w3");
      await fv("button", "Let's go").click();
      await fs("signin");
      await fv("tab", "Create account").click();
      await fs("signup");
      await fv("button", /Skip for now/).click();
      await f.page.getByPlaceholder("Type your name here").fill("Aarav");
      await fv("button", "80%").click();
      await fs("name");
      await fv("button", "Let's go").click();
      await f.page.getByText(/Skip the rest for now|Start using DockIn/).waitFor({ timeout: 8000 });
      await fs("setup");
      await f.page.getByText(/Skip the rest for now|Start using DockIn/).click();
      await f.page.locator(".cp-dock").waitFor({ timeout: 8000 });
    }, f.page);
    await f.ctx.close();
  }

// Off means off: a stable phone never gets it, even with the switch left on, and
// a preview phone keeps the everyday look until its owner turns the new one on.
if (!ONLY) {
  const look = (page) => page.evaluate(() => document.documentElement.dataset.ui ?? "");
  const s = await open({ scene: "mid", width: 390, theme: "light", ui: "campus", channel: "stable" });
  await step("everyday build keeps the everyday look", async () => {
    if ((await look(s.page)) || (await s.page.locator(".cp-dock").count())) throw new Error("campus is on");
    if (/"ui":/.test(await s.page.evaluate(() => window.__widgets ?? ""))) throw new Error("the widgets were told to change");
    await s.page.getByRole("link", { name: "Cafeteria" }).first().waitFor({ timeout: 3000 });
    await go(s.page, "/settings");
    await s.page.getByRole("button", { name: /^Appearance/ }).filter({ visible: true }).click();
    if (await s.page.getByRole("switch", { name: "New look" }).count()) throw new Error("the switch is there");
    // The campus map is part of the new look: not on Today, not on Friends, not even by its address.
    await go(s.page, "/circle?map=1");
    await s.page.waitForTimeout(800);
    if (await s.page.locator(".cm-card, .cm-root").count()) throw new Error("the campus map is there");
    if (s.places.length) throw new Error("a place was shared");
  }, s.page);
  await s.ctx.close();
  // Before the database part is in place: the map itself works and offers nothing that would fail.
  const n = await open({ scene: "mid", width: 390, theme: "light", noMap: true, noSnaps: true });
  await step("map without its database part", async () => {
    await go(n.page, "/circle?map=1");
    const map = n.page.getByRole("dialog", { name: "Campus map" });
    await map.getByText("Sharing starts soon").waitFor();
    await map.getByText("Opening the campus").waitFor({ state: "detached", timeout: 15000 });
    if (await map.getByRole("button", { name: "Turn on" }).count()) throw new Error("offers to share");
    await map.getByLabel("Search the campus", { exact: true }).fill("library");
    await map.locator(".cm-hits").getByRole("button", { name: "Library", exact: true }).click();
    await map.getByText("None of your friends are here right now").waitFor();
    // Nor are snaps offered before their part of the database is there.
    await n.page.goBack();
    await map.waitFor({ state: "detached" });
    await n.page.waitForTimeout(400);
    await n.page.locator(".cp-dock").getByText("Today", { exact: true }).click();
    await n.page.waitForTimeout(500);
    if (await n.page.getByRole("button", { name: /snap/i }).filter({ visible: true }).count()) throw new Error("offers a snap");
  }, n.page);
  await n.ctx.close();
  const p = await open({ scene: "mid", width: 390, theme: "light", ui: "" });
  await step("preview build: off until switched on, stays on, and goes back", async () => {
    if (await look(p.page)) throw new Error("on without asking");
    await go(p.page, "/settings");
    await p.page.getByRole("button", { name: /^Appearance/ }).filter({ visible: true }).click();
    await p.page.waitForTimeout(400);
    await p.page.screenshot({ path: `${SHOTS}/switch.png` });
    await p.page.getByRole("switch", { name: "New look" }).click();
    await p.page.waitForTimeout(500);
    if ((await look(p.page)) !== "campus") throw new Error("did not switch on");
    await p.page.reload();
    await p.page.locator(".cp-dock").waitFor();
    await p.page.getByRole("button", { name: /^Appearance/ }).filter({ visible: true }).click();
    await p.page.getByRole("switch", { name: "New look" }).click();
    await p.page.waitForTimeout(500);
    if ((await look(p.page)) || (await p.page.locator(".cp-dock").count())) throw new Error("did not switch off");
  }, p.page);
  await p.ctx.close();
}

await browser.close();
console.log(`${ok} ok, ${problems.length} problems`);
for (const p of problems) console.log(` - ${p}`);
process.exit(problems.length ? 1 : 0);
