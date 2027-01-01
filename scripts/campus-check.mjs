/**
 * The campus look (the website and the preview build), page by page on a pretend phone with a
 * full semester behind it: nothing from the everyday app is missing, no page
 * scrolls sideways, and the everyday look is untouched when it is off.
 *
 *   node scripts/campus-check.mjs            # against a production build on :3000
 *   IPHONE=1 node scripts/campus-check.mjs   # the same, as the web app on an iPhone
 *   SHOTS=/tmp/x ONLY=mid,over THEME=dark WIDTH=360 node scripts/campus-check.mjs
 */
import { chromium } from "playwright";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";

const BASE = process.env.BASE ?? "http://localhost:3000";
const SHOTS = process.env.SHOTS ?? "/tmp/dockin-campus";
const THEMES = (process.env.THEME ?? "light").split(",");
const ONLY = process.env.ONLY?.split(",");
const EXE = process.env.CHROME;
/** The website instead of the app: WEB=iphone (or IPHONE=1), WEB=android, WEB=desktop. */
const WEB = process.env.WEB ?? (process.env.IPHONE ? "iphone" : "");
const IPHONE = !!WEB;
const DESKTOP = WEB === "desktop";
/** What the pages are changed with: the bar at the bottom of a phone, the menu on a laptop. */
const ONE = DESKTOP ? 1366 : 390;
const BAR = DESKTOP ? ".cd-rail" : ".cp-dock";
const WIDTHS = (process.env.WIDTH ?? (DESKTOP ? "1366" : "390")).split(",").map(Number);
const AGENT = {
  iphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1",
  android: "Mozilla/5.0 (Linux; Android 15; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36",
  desktop: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36",
}[WEB];
const PHONE = WEB ? { userAgent: AGENT, isMobile: WEB !== "desktop", hasTouch: WEB !== "desktop", serviceWorkers: "block" } : {};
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
  // A semester's first days: MyCamu has posted its timetable and lists no subject of it yet (see firstDays).
  first: { at: "2026-12-31T09:40:00", start: "2026-12-31", posted: "2027-01-08", first: "none" },
  firstOld: { at: "2026-12-31T09:40:00", start: "2026-08-03", posted: "2026-12-03", until: "2026-12-03", first: "old" },
  firstLive: { at: "2026-12-31T14:00:00", start: "2026-12-31", posted: "2027-01-08", first: "live" },
  firstEve: { at: "2026-12-30T11:00:00", start: "2026-12-31", posted: "2027-01-08", first: "none" },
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
const browser = await chromium.launch({ ...(EXE ? { executablePath: EXE } : {}), args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", ...(process.env.CAMERA ? [`--use-file-for-fake-video-capture=${process.env.CAMERA}`] : [])] });

// One picture, locked the way lib/campus/snapStore.ts locks it.
const LOCK = await (async () => {
  const k = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const body = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, readFileSync(new URL("../public/cp-home-day-snow.webp", import.meta.url)));
  return { file: Buffer.concat([Buffer.of(0), iv, Buffer.from(body)]), key: Buffer.from(await crypto.subtle.exportKey("raw", k)).toString("base64") };
})();

async function open({ scene, width, theme, channel = "preview", fresh = false, noMap = false, noSnaps = false }) {
  const sc = SCENES[scene];
  const today = sc.at.slice(0, 10);
  const hm = sc.at.slice(11, 16);
  const ctx = await browser.newContext({ viewport: { width, height: DESKTOP ? Math.round(width * 0.56) : 844 }, deviceScaleFactor: Number(process.env.DPR ?? 1), colorScheme: theme, ...PHONE });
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
  // Two waiting ones and a story are locked files, as the server keeps them.
  for (const x of snaps) x.path = x.receiver === ME ? `${x.sender}/${x.id}.bin` : null;
  const story = (n, who, min, seen, views = 0) => ({ id: uid(n), sender: who, path: `${who}/${uid(n)}.bin`, key: LOCK.key, secs: 5, created_at: new Date(now - min * 60_000).toISOString(), expires_at: new Date(now - min * 60_000 + 86400_000).toISOString(), seen, views });
  const stories = sc.bare ? [] : [story(311, PEOPLE[2].id, 50, false), story(312, PEOPLE[2].id, 20, false), story(313, ME, 90, true, 3)];
  const snapped = [];
  const people = () => (sc.bare ? [] : PEOPLE.map((p) => ({ user_id: p.id, name: p.name, avatar: null, branch: "CSE", year: 2, section: "E1", bio: null, attendance_state: "safe", friend_status: "accepted", requested_by: ME, requested_at: now - 1e8, since: now - 1e8 })));
  await ctx.route(/supabase\.co/, (route) => {
    const u = new URL(route.request().url());
    const json = (b, s = 200) => route.fulfill({ status: s, contentType: "application/json", body: JSON.stringify(b) });
    if (u.pathname.includes("/auth/v1/user")) return json(session.user);
    if (u.pathname.includes("/auth/v1/")) return json({});
    // The database's newer functions (migration 0039). OLD_SERVER=1: it has none of them yet.
    const fn = u.pathname.match(/\/rpc\/(social_pull|chat_pull|chat_older|friend_stats_mine)$/)?.[1];
    if (fn && process.env.OLD_SERVER) return json({ code: "PGRST202", message: "none" }, 404);
    if (fn === "social_pull") return json({ people: people(), groups: [], members: [], profiles: [], shares: [], reactions: [], progress: [], blocks: [] });
    if (fn === "chat_pull") return json({ messages: talk, changed: [], marks: [], reactions: [], votes: [], people: people().map((p) => ({ user_id: p.user_id, name: p.name, avatar: null })) });
    if (fn === "friend_stats_mine") return json(sc.bare ? [] : friendStats);
    if (u.pathname.endsWith("/rpc/my_people")) return json(people());
    if (u.pathname.endsWith("/rpc/ensure_profile")) return json([{ user_id: ME, code: "SACH1234", name: "Sachin", avatar: null, share_attendance: false }]);
    if (u.pathname.endsWith("/friend_stats") && !sc.bare) return json(friendStats);
    if (/\/rpc\/snap/.test(u.pathname) && noSnaps) return json({ code: "PGRST202", message: "none" }, 404);
    if (u.pathname.endsWith("/rpc/snaps_mine")) return json(snaps);
    if (u.pathname.endsWith("/rpc/snap_friends")) return json(sc.bare ? [] : PEOPLE.slice(0, 4).map((p) => p.id));
    if (u.pathname.endsWith("/rpc/snap_stories_now")) return json(stories);
    if (u.pathname.endsWith("/rpc/snap_streaks")) return json(sc.bare ? [] : [{ friend: PEOPLE[0].id, days: 12, today_done: true }, { friend: PEOPLE[3].id, days: 4, today_done: false }]);
    if (u.pathname.endsWith("/rpc/snap_story_seen")) {
      const { p_id } = JSON.parse(route.request().postData());
      stories.find((x) => x.id === p_id).seen = true;
      snapped.push(["seen", p_id]);
      return json(null);
    }
    if (u.pathname.endsWith("/rpc/snap_story_viewers")) return json(PEOPLE.slice(0, 3).map((p) => ({ viewer: p.id })));
    if (u.pathname.endsWith("/rpc/snap_story_delete")) {
      stories.splice(stories.findIndex((x) => x.id === JSON.parse(route.request().postData()).p_id), 1);
      return json(null);
    }
    // Only here: puts them back for the next check.
    if (u.pathname.endsWith("/rpc/snap_unsee")) {
      snaps.forEach((x) => (x.opened = x.receiver !== ME));
      snapped.length = 0;
      return json(null);
    }
    if (u.pathname.endsWith("/rpc/snap_trash")) return json([]);
    if (u.pathname.endsWith("/rpc/snap_view")) {
      const { p_id } = JSON.parse(route.request().postData());
      const it = snaps.find((x) => x.id === p_id);
      if (!it || it.opened) return json({ code: "P0001", message: "gone" }, 400);
      it.opened = true;
      snapped.push(["open", p_id]);
      return json([{ path: it.path, key: LOCK.key, secs: 10 }]);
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
      return route.fulfill({ status: 200, contentType: "application/octet-stream", body: LOCK.file });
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
  const passes = sc.bare ? [] : gatePasses(today, scene === "mid");
  if (IPHONE)
    await ctx.route(/\/api\//, (route) => {
      const what = new URL(route.request().url()).pathname.replace("/api/", "");
      const data = (d) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, data: d }) });
      if (what === "ping") return route.fulfill({ status: 204 });
      if (what === "camu/status") return data({ linked: !sc.bare, name: "SACHIN KUMAR" });
      if (what === "camu/passes") return data(passes);
      // The figures are already on the phone; the server is not needed for the looks.
      return route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false, code: "down", message: "Not now" }) });
    });
  page.on("pageerror", (e) => problems.push(`${scene}: uncaught ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !/Failed to load resource|net::ERR|WebSocket/.test(m.text())) problems.push(`${scene}: console ${m.text().slice(0, 200)}`);
  });
  const made = sc.bare ? { connected: false } : { ...college(sc.start, { d: sc.until ?? today }, sc.posted, sc.until ? "23:59" : hm), syncedAt: now, historyAt: now };
  const next = sc.first && college("2026-12-31", { d: "2026-12-30" }, "2027-01-08", "23:59").periods.map((p) => ({ ...p, subId: `n-${p.subId}`, code: `N${p.code}`, name: `New ${p.name}` }));
  const camu = sc.first === "none" ? { ...made, subjects: [], history: {}, overall: { pct: 0, present: 0, total: 0 }, periods: next } : sc.first === "live" ? { ...made, periods: next, overall: { pct: 100, present: 1, total: 1 }, subjects: [{ id: "n-s-ai", code: "NCSET211", name: "New Statistical Machine Learning", present: 1, total: 1, absent: 0, leave: 0, duty: 0, pct: 100 }], history: { "n-s-ai": [{ date: "2026-12-31", from: "09:25", to: "10:20", present: true, leave: "" }] } } : sc.first ? { ...made, periods: [...made.periods, ...next] } : made;
  await page.addInitScript(
    ({ camu, ref, session, channel, fresh, passes, iphone }) => {
      // Opened from the home screen, so the "Install DockIn" card stays away.
      if (iphone) Object.defineProperty(navigator, "standalone", { value: true });
      if (iphone && !fresh && camu.connected) localStorage.setItem("dockin-web-camu", JSON.stringify(camu));
      if (!fresh) {
        localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(session));
        localStorage.setItem("dockin-setup-v1", "1");
      }
      const calls = [];
      window.__calls = calls;
      if (iphone) return;
      const state = { camu, lms: { connected: false } };
      const m = {
        status: () => ({ notifications: "granted", battery: true, sdk: 34, maker: "Pretend", version: "3.0", build: 100, exact: true }),
        college: () => state,
        // After midnight MyCamu has the next day's menu (see messNight).
        syncCollege: () => {
          if (window.__menu) state.camu = { ...state.camu, syncedAt: Date.now(), cafeteria: { ...state.camu.cafeteria, ...window.__menu } };
          return state;
        },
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
          if (method === "scheduleReminders") window.__reminders = JSON.stringify(options);
          return Promise.resolve((m[method] ?? (() => ({})))());
        },
        nativeCallback: () => "1",
      };
    },
    { camu, ref: REF, session, channel, fresh, passes, iphone: IPHONE },
  );
  await page.goto(`${BASE}/onboarding`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1200);
  if (fresh) {
    if (process.env.PACKED && (await page.evaluate(() => document.documentElement.dataset.ui)) !== "campus") problems.push("a fresh install did not start in the new look");
    // The phone says "preview" once and it is remembered: the next open paints the new look.
    if (!process.env.PACKED) await page.reload({ waitUntil: "domcontentloaded" });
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
    // On a laptop the scenes are cards and the sheets are dialogs in the middle.
    if (document.querySelector(".cd-rail")) return "";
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
      if (SCENES[scene].first || (ONLY && !ONLY.includes(scene))) continue;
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
      if (!IPHONE) await step(`${tag} widgets get the new look`, async () => {
        const w = await page.evaluate(() => window.__widgets ?? "");
        writeFileSync(`${SHOTS}/${scene}-widgets.json`, w);
        const d = JSON.parse(w);
        if (d.ui !== "campus") throw new Error("the summary does not say campus");
        if (SCENES[scene].until && !(d.att.pct === 0 && d.att.sem === "Sem 4")) throw new Error(`attendance widget is not at zero: ${d.att.sem} ${d.att.pct}`);
      }, page);
      if (DESKTOP && !SCENES[scene].bare) {
        await desktop(page, tag, width, snapped);
        await snapFlow(page, tag, snapped);
      } else if (process.env.FLOWS !== "0" && !SCENES[scene].bare) {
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

/** Snaps: a friend's opens once, stories, and one of mine from the camera to a friend. */
async function snapFlow(page, tag, snapped) {
  const shot = (n) => page.screenshot({ path: `${SHOTS}/${tag}-${n}.png` });
  const vis = (role, name) => page.getByRole(role, { name }).filter({ visible: true }).first();
  const got = (k) => snapped.filter((x) => x[0] === k);
  await step(`${tag} snap: a friend's opens, moves to the next, and is gone`, async () => {
    await go(page, "/circle");
    await vis("button", /^Yash Rajput, new snap/).waitFor();
    await page.waitForTimeout(400);
    await shot("friends-snaps");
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
    if (got("open").length !== 2) throw new Error("not both were opened");
    if (await page.getByRole("button", { name: /new snap/ }).filter({ visible: true }).count()) throw new Error("it can be opened again");
  }, page);
  await step(`${tag} snap: a friend's story, a reply to it, and mine with who saw it`, async () => {
    await vis("button", /, story. Watch it$/).click();
    const v = page.getByRole("dialog", { name: /^Story from/ });
    await v.getByRole("img").waitFor();
    await v.getByRole("button", { name: "Next story" }).click();
    await v.getByRole("img").waitFor();
    await v.getByLabel("Reply").fill("Kahan hai ye?");
    // While something is being written it does not run away.
    await page.waitForTimeout(5600);
    await shot("story");
    await v.getByRole("button", { name: "Send", exact: true }).click();
    await v.getByRole("button", { name: "Close" }).click();
    await v.waitFor({ state: "detached" });
    if (got("seen").length !== 2) throw new Error(`not both count as seen: ${JSON.stringify(snapped)}`);
    // Seen, but still there to be watched again.
    await vis("button", /^Kabir Singh, story. Watch it$/).waitFor();
    await shot("story-seen");
    await vis("button", "Your story").click();
    await page.getByRole("button", { name: "Seen by 3" }).click();
    await page.getByRole("dialog", { name: "Who saw it" }).getByText("Riya Sharma").waitFor();
    await shot("story-mine");
    await page.goBack();
    await page.waitForTimeout(400);
  }, page);
  await step(`${tag} snap: photo, lens row, filter, words, sticker, sent to one friend`, async () => {
    // In the chat the same snap says it is over.
    await page.locator(".cp-chat").filter({ hasText: "Yash Rajput", visible: true }).first().getByRole("button").first().click();
    await page.getByText("Opened").filter({ visible: true }).first().waitFor();
    await page.waitForTimeout(500);
    await shot("chat");
    await vis("button", "Back").click();
    await page.waitForTimeout(400);
    await page.locator(`${BAR} a[href="/"]`).click();
    await vis("button", /Take a snap/).click();
    const c = page.getByRole("dialog", { name: "Snap camera" });
    await page.waitForFunction(() => document.querySelector(".sp-lens-on")?.disabled === false);
    await shot("snap-camera");
    // Slid to a lens and back; the shutter stays the one in the middle.
    await page.evaluate(() => document.querySelector('[aria-label="Love lens"]').click());
    await page.waitForTimeout(2500);
    await shot("snap-lens");
    await c.getByRole("button", { name: "Take the photo" }).click();
    const said = "Library mein seat rakh li, jaldi aa";
    await c.getByRole("button", { name: "Write on the photo" }).click();
    await c.getByLabel("Words on the photo").fill(said);
    await shot("snap-text");
    await c.getByRole("button", { name: "Done" }).click();
    await c.getByRole("button", { name: "Stickers" }).click();
    await page.waitForTimeout(300);
    await shot("snap-stickers");
    await c.getByRole("button", { name: /^Sticker, star/ }).click();
    await c.getByRole("button", { name: "Golden" }).click().catch(() => {});
    // Dragged by a finger, it goes where the finger goes.
    const word = c.locator(".sp-item", { hasText: "Library" });
    const was = await word.boundingBox();
    await page.mouse.move(was.x + 24, was.y + 14);
    await page.mouse.down();
    await page.mouse.move(was.x + 24, was.y + 14 + 120, { steps: 5 });
    await page.mouse.up();
    const now = await word.boundingBox();
    if (Math.abs(now.y - was.y - 120) > 14) throw new Error(`moved ${now.y - was.y}, not 120`);
    await c.getByRole("button", { name: "Draw" }).click();
    const pane = await c.boundingBox();
    await page.mouse.move(pane.x + 80, 200);
    await page.mouse.down();
    await page.mouse.move(pane.x + 280, 260, { steps: 8 });
    await page.mouse.up();
    await c.getByRole("button", { name: "Done" }).click();
    await page.waitForTimeout(300);
    await shot("snap-edit");
    await c.getByRole("button", { name: "Send to" }).click();
    await c.getByRole("checkbox", { name: /Riya Sharma/ }).click();
    await page.waitForTimeout(300);
    await shot("snap-send");
    const t = Date.now();
    await c.getByRole("button", { name: "Send", exact: true }).click();
    await c.waitFor({ state: "detached" });
    if (Date.now() - t > 4000) throw new Error("sending holds the camera up");
    for (let i = 0; i < 40 && !got("send").length; i++) await page.waitForTimeout(150);
    const [up, send] = [got("upload")[0], got("send")[0]];
    if (!(up?.[1] > 2000 && up[1] < 1_600_000)) throw new Error(`the photo is ${up?.[1]} bytes`);
    if (send?.[1].p_to.length !== 1 || !/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.bin$/.test(send[1].p_path) || send[1].p_key?.length !== 44) throw new Error(JSON.stringify(send));
  }, page);
  await step(`${tag} snap: the widget opens what is waiting`, async () => {
    await page.evaluate(() => fetch("https://qfwldkdwxkqjmscttlza.supabase.co/rest/v1/rpc/snap_unsee", { mode: "no-cors" }).catch(() => {}));
    await page.goto(`${BASE}/circle?snap=1`, { waitUntil: "domcontentloaded" });
    await page.getByRole("dialog", { name: "Snap from Yash Rajput" }).getByRole("img", { name: /Snap from/ }).waitFor({ timeout: 12000 });
    if (/snap=1/.test(page.url())) throw new Error("the address would open it again");
    await page.goBack();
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

/** The walk round the campus: every stop is reached, it can be held and left, and nothing is shared by taking it. */
async function tour(page, tag, map) {
  await step(`${tag} map: the tour walks to every stop and ends where it says`, async () => {
    await map.getByRole("button", { name: "Take a tour" }).click();
    const box = page.locator(".cm-tour");
    const there = () => page.waitForFunction(() => !document.querySelector(".cm-walking"), null, { timeout: 60000 });
    for (const t of ["Welcome to campus", "N Block", "Paid Mess and LRC", "P Block", "A and B Blocks", "Zero Point", "Melting Pot", "The hostels", "Mess", "Football Ground", "Sports side", "H Block", "That's the campus"]) {
      if (t !== "Welcome to campus") await box.getByRole("button", { name: "Next" }).click();
      await box.getByRole("heading", { name: t, exact: true }).waitFor();
      if (t !== "P Block") continue;
      await there();
      await box.getByRole("button", { name: "Pause" }).click();
      await page.waitForTimeout(800);
      await page.screenshot({ path: `${SHOTS}/${tag}-tour.png` });
    }
    await there();
    await box.getByRole("button", { name: "Look around" }).click();
    await box.waitFor({ state: "detached" });
    // Back leaves the tour, not the map.
    await map.getByRole("button", { name: "Take a tour" }).click();
    await box.waitFor();
    await page.goBack();
    await box.waitFor({ state: "detached" });
    await map.waitFor();
    await page.waitForTimeout(800);
  }, page);
}

/** On a laptop: the menu, the search, the week, the chat beside the list, dialogs, the map and the laptop's camera. */
async function desktop(page, tag, width, snapped) {
  const vis = (role, name, exact = false) => page.getByRole(role, { name, exact }).filter({ visible: true }).first();
  const shot = (n) => page.screenshot({ path: `${SHOTS}/${tag}-${n}.png` });
  const rail = page.locator(".cd-rail");
  const at = (path) => page.waitForFunction((p) => location.pathname === p, path, { timeout: 5000 });
  await step(`${tag}: the menu opens every page, folds, and stays as it was left`, async () => {
    if (await page.locator(".cp-dock").filter({ visible: true }).count()) throw new Error("the phone's bar is there too");
    for (const [n, p] of [["Classes", "/timetable"], ["Attendance", "/attendance"], ["Friends", "/circle"], ["Tasks", "/tasks"], ["Mess", "/cafeteria"], ["Outpass", "/outpass"], ["Profile and settings", "/settings"], ["Today", "/"]]) {
      await rail.getByRole("link", { name: n }).click();
      await at(p);
      await page.waitForFunction((t) => document.querySelector(".cd-rail [aria-current=page]")?.getAttribute("aria-label").startsWith(t), n, { timeout: 3000 });
    }
    const slim = () => page.evaluate(() => document.documentElement.dataset.rail);
    const was = await slim();
    if (was !== (width < 1240 ? "slim" : "full")) throw new Error(`starts ${was}`);
    await rail.getByRole("button", { name: /the menu$/ }).click();
    const now = await slim();
    if (now === was) throw new Error("does not fold");
    await go(page, "/tasks");
    if ((await slim()) !== now) throw new Error("forgot how it was left");
    await shot("folded");
    await rail.getByRole("button", { name: /the menu$/ }).click();
  }, page);
  await step(`${tag}: search opens a chat, a page and a place`, async () => {
    await go(page, "/");
    const find = page.locator(".cd-find input");
    await page.keyboard.press("Control+k");
    await page.keyboard.type("ananya");
    await page.locator(".cd-hits").getByText("Ananya Gupta").waitFor();
    await page.keyboard.press("Enter");
    await page.locator(".chat-root").waitFor();
    const [list, chat] = await Promise.all([page.locator(".cd-friends").boundingBox(), page.locator(".chat-root").boundingBox()]);
    if (chat.x < list.x + list.width - 4) throw new Error("the chat covers the list");
    await page.getByLabel("Message", { exact: true }).fill("Library chale?");
    await page.keyboard.press("Enter");
    await page.locator(".chat-root").getByText("Library chale?").waitFor();
    await shot("chat");
    await find.fill("attend");
    await page.keyboard.press("Enter");
    await at("/attendance");
    await page.waitForTimeout(600);
    if (await page.locator(".chat-root").filter({ visible: true }).count()) throw new Error("the chat stayed over the next page");
    await rail.getByRole("link", { name: "Friends" }).click();
    await page.waitForTimeout(600);
    await shot("friends-again");
  }, page);
  await step(`${tag}: any page from inside a chat, an info page or Compare, and home again`, async () => {
    const to = async (n, p) => {
      await rail.getByRole("link", { name: n }).click();
      await at(p);
      await page.waitForTimeout(450);
    };
    const left = async () => page.locator(".chat-root, [aria-label=Compare], [aria-label$=' info'].paper-page").filter({ visible: true }).count();
    await to("Today", "/");
    await to("Friends", "/circle");
    // One chat after another, then out: the list, not the chat before.
    await page.locator(".cp-chat").filter({ hasText: "Ananya Gupta", visible: true }).first().getByRole("button").first().click();
    await page.locator(".chat-root").getByText("Ananya Gupta").first().waitFor();
    await page.locator(".cp-chat").filter({ hasText: "Dev Malhotra", visible: true }).first().getByRole("button").first().click();
    await page.locator(".chat-root").getByText("Dev Malhotra").first().waitFor();
    await page.locator(".chat-root").getByRole("button", { name: "Back" }).click();
    await page.waitForTimeout(600);
    if (await left()) throw new Error("the chat before came back");
    await page.locator(".cp-chat").filter({ hasText: "Dev Malhotra", visible: true }).first().getByRole("button").first().click();
    await page.getByRole("button", { name: "Dev Malhotra info" }).click();
    await page.getByRole("dialog", { name: "Dev Malhotra info" }).waitFor();
    await to("Today", "/");
    await to("Friends", "/circle");
    if (await left()) throw new Error("the chat was still open");
    await vis("button", /Compare with friends/).click();
    await page.getByRole("dialog", { name: "Compare" }).waitFor();
    await to("Classes", "/timetable");
    await to("Today", "/");
    await to("Friends", "/circle");
    if (await left()) throw new Error("Compare was still open");
    await page.goBack();
    await at("/");
  }, page);
  await step(`${tag}: the week, a day of it, and the calendar`, async () => {
    await go(page, "/timetable");
    if (!(await page.locator(".cd-class, .cd-dayoff").count())) throw new Error("no classes in the week");
    await page.getByRole("button", { name: "Next week" }).filter({ visible: true }).click();
    await page.getByRole("button", { name: "Today", exact: true }).filter({ visible: true }).click();
    await vis("tab", /Calendar/).click();
    await page.waitForTimeout(400);
    await shot("calendar");
  }, page);
  await step(`${tag}: sheets are dialogs in the middle, and Escape closes them`, async () => {
    await go(page, "/tasks");
    await vis("button", "Add task").click();
    await page.waitForTimeout(400);
    const b = await page.locator(".anim-sheet").filter({ visible: true }).first().boundingBox();
    const left = b.x;
    const right = width - b.x - b.width;
    if (Math.abs(left - right) > 40 || b.y < 8) throw new Error(`dialog at ${JSON.stringify(b)}`);
    await shot("newtask");
    await page.keyboard.press("Escape");
    await page.locator(".anim-sheet").filter({ visible: true }).waitFor({ state: "detached", timeout: 4000 });
  }, page);
  await step(`${tag}: the map beside the menu: 3D, tour, zoom, and on to another page`, async () => {
    // Clicks by script, and a picture only if there is time for one: this machine draws the map without a graphics card.
    const pic = (n) => shot(n).catch(() => {});
    const hit = (name) => page.evaluate((n) => [...document.querySelectorAll("button")].find((b) => b.getClientRects().length && (b.getAttribute("aria-label") || b.textContent).trim().startsWith(n)).click(), name);
    await go(page, "/circle");
    await hit("Campus map");
    await page.locator(".cm-open").waitFor({ state: "detached", timeout: 60000 });
    await page.waitForTimeout(1500);
    const [map, menu] = await Promise.all([page.locator(".cm-root").boundingBox(), rail.boundingBox()]);
    if (Math.abs(map.x - menu.width) > 1.5) throw new Error("the map covers the menu, or leaves a gap");
    await pic("map");
    await hit("3D view");
    await page.waitForTimeout(2500);
    await pic("map-3d");
    await hit("Zoom in");
    await hit("Look from above");
    await hit("Take a tour");
    await page.waitForFunction(() => document.querySelector(".cm-tour") && !document.querySelector(".cm-walking"), null, { timeout: 60000 });
    await page.waitForTimeout(2500);
    await pic("tour");
    await page.keyboard.press("Escape");
    await page.locator(".cm-tour").waitFor({ state: "detached" });
    await page.evaluate(() => document.querySelector('.cd-rail a[href="/tasks"]').click());
    await at("/tasks");
    await page.locator(".cm-root").waitFor({ state: "detached" });
  }, page);
  await step(`${tag}: a snap with the laptop's camera, sent to a friend`, async () => {
    await go(page, "/circle");
    await page.waitForTimeout(400);
    await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.getClientRects().length && b.textContent.trim() === "Snap" && !b.closest(".cd-rail")).click());
    await page.locator(".sp-root").waitFor();
    await page.getByRole("button", { name: "Take the photo" }).click({ timeout: 10000 });
    await page.getByRole("button", { name: /Send to/ }).click();
    await page.waitForTimeout(500);
    await shot("snap-send");
    await page.getByRole("checkbox", { name: /Ananya Gupta/ }).click();
    await page.getByRole("button", { name: /^Send/ }).filter({ visible: true }).last().click();
    await page.locator(".sp-root").waitFor({ state: "detached", timeout: 10000 });
    for (let i = 0; i < 20 && !snapped.length; i++) await page.waitForTimeout(250);
    if (!snapped.length) throw new Error("nothing was sent");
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
    // The clouds are there from the start: the half-made map is never seen.
    if (!(await page.locator(".cm-open").count())) throw new Error("the map opens without its cover");
    await page.locator(".cm-open").waitFor({ state: "detached", timeout: 30000 });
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
    await page.locator(".cm-open").waitFor({ state: "detached", timeout: 15000 });
    await page.locator(".cm-face.on").first().waitFor();
    await page.waitForTimeout(3500);
    await page.screenshot({ path: `${SHOTS}/${tag}-map.png` });
    if (places.length) throw new Error("something was shared before it was switched on");
    if (await page.locator(".cm-face").count() !== 2) throw new Error(`${await page.locator(".cm-face").count()} groups of faces on the map, expected the mess and the live one`);
    const over = await wide(page);
    if (over) throw new Error(`scrolls sideways by ${over}`);
  }, page);
  await step(`${tag} map: closing it leaves you on the page it was opened from`, async () => {
    await page.goBack();
    await map.waitFor({ state: "detached" });
    for (const [path, name] of [["/", "Today"], ["/circle", "Friends"]]) {
      await go(page, path);
      await page.getByRole("button", { name: /^Campus map/ }).filter({ visible: true }).first().click();
      await map.waitFor();
      await page.goBack();
      await map.waitFor({ state: "detached" });
      const at = await page.evaluate(() => location.pathname);
      const on = await page.locator(".cp-dock [aria-current=page]").innerText();
      if (at !== path || !on.includes(name)) throw new Error(`from ${path} it came back to ${at}, ${on}`);
    }
    await page.getByRole("button", { name: /^Campus map/ }).filter({ visible: true }).first().click();
    await page.locator(".cm-open").waitFor({ state: "detached", timeout: 15000 });
    await page.locator(".cm-face.live").first().waitFor();
    await page.waitForTimeout(800);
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
  await step(`${tag} map: one button leans it over into 3D, and back`, async () => {
    const lean = async () => page.evaluate(() => document.querySelector(".cm-face.live").style.transform);
    const flat = await lean();
    await map.getByRole("button", { name: "3D view" }).click();
    await page.waitForTimeout(1800);
    if ((await lean()) === flat) throw new Error("nothing moved");
    await page.screenshot({ path: `${SHOTS}/${tag}-map-3d.png` });
    await map.getByRole("button", { name: "Look from above" }).click();
    await map.getByRole("button", { name: "3D view" }).waitFor();
    await page.waitForTimeout(1200);
  }, page);
  await tour(page, tag, map);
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
    // Only Gate 1 opens.
    for (const g of ["Gate 2", "Gate 3"]) {
      await map.getByLabel("Search the campus", { exact: true }).fill(g);
      await map.locator(".cm-hits").getByRole("button", { name: g, exact: true }).click();
      await map.getByText("This gate is always closed").waitFor();
      if (await map.getByRole("button", { name: /I'm here/ }).count()) throw new Error(`${g} is shut and offers I'm here`);
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${SHOTS}/${tag}-map-${g.replace(" ", "").toLowerCase()}.png` });
    }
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
      const box = page.getByRole("dialog", { name: "Operating Systems" });
      await box.getByText(/\d+ of \d+ classes/).first().waitFor({ timeout: 3000 });
      await box.getByRole("button", { name: /^Absent \d+/ }).or(box.getByRole("tab", { name: /^Absent \d+/ })).or(box.getByRole("radio", { name: /^Absent \d+/ })).first().click();
      if (await box.getByText("Present", { exact: true }).count()) throw new Error("present classes among the absent ones");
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
      await see(page, /Sem 4 (starts|has begun)/);
      await vis("tab", "Sem 3").click();
      await see(page, "Sem 3 subjects");
      await page.screenshot({ path: `${SHOTS}/${tag}-sem3.png` });
    }
    // Only the Android app can read an older semester off MyCamu's own page.
    if (!IPHONE) {
      await vis("tab", "Sem 2").click();
      await see(page, "251 of 300");
      await see(page, "Discrete Structures");
    }
    await vis("tab", "Sem 1").click();
    await page.screenshot({ path: `${SHOTS}/${tag}-sem1.png` });
    if (!IPHONE) await vis("button", "Get it from MyCamu").waitFor();
    await vis("button", IPHONE ? "Add Sem 1" : "Type it").click();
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
  if (scene === "mid")
    await step(`${tag} classes: an old week still says what was held and marked`, async () => {
      await go(page, "/timetable");
      for (let i = 0; i < 6; i++) {
        await vis("button", "Previous week").click();
        await page.waitForTimeout(120);
      }
      await see(page, /Oct/);
      await see(page, /Present|Absent/);
      await page.screenshot({ path: `${SHOTS}/${tag}-oldweek.png` });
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
      await fv("button", "See what it does").click();
      for (const n of [2, 3, 4, 5]) {
        await fs(`w${n}`);
        await fv("button", "Next").click();
      }
      await fs("w6");
      await fv("button", "Let's go").click();
      await fs("signin");
      await fv("tab", "Create account").click();
      await fs("signup");
      await fv("button", /Skip for now/).click();
      await f.page.getByPlaceholder("Type your name here").fill("Aarav");
      await fv("button", "80%").click();
      await fs("name");
      await fv("button", "Let's go").click();
      // The phone's own permissions: a web app has none to set up.
      if (!IPHONE) {
        await f.page.getByText(/Skip the rest for now|Start using DockIn/).waitFor({ timeout: 8000 });
        await fs("setup");
        await f.page.getByText(/Skip the rest for now|Start using DockIn/).click();
      }
      await f.page.locator(BAR).waitFor({ timeout: 8000 });
    }, f.page);
    await f.ctx.close();
  }

/** The mess at night: dinner stays up after it is over, the day's other meals open, and 12 AM brings the next day's menu. */
if (!WEB && (!ONLY || ONLY.includes("mess"))) {
  const { ctx, page } = await open({ scene: "night", width: 390, theme: THEMES[0] });
  const shot = (n) => page.screenshot({ path: `${SHOTS}/mess-${n}.png`, fullPage: true });
  const tray = (name) => page.getByRole("region", { name, exact: true }).filter({ visible: true });
  const later = async (at) => {
    await page.clock.setFixedTime(new Date(at));
    await go(page, "/");
    await go(page, "/cafeteria");
  };
  await step("mess: after dinner it says so and stays on dinner", async () => {
    await later("2026-11-17T22:20:00");
    await see(page, "Time over");
    await see(page, "Tomorrow's menu comes at 12 AM");
    await tray("Dinner").getByText("Aloo Gobhi").waitFor();
    if (await tray("Breakfast").count()) throw new Error("breakfast took dinner's place");
    await shot("over");
  }, page);
  await step("mess: a meal of the day opens with all its plates, and closes", async () => {
    const row = page.getByRole("button", { name: /^Breakfast/ }).filter({ visible: true });
    await see(page, /Indori Poha, Boiled Egg/);
    await row.click();
    if ((await row.getAttribute("aria-expanded")) !== "true") throw new Error("did not open");
    await page.getByRole("region", { name: "Other meals" }).getByText("Boiled Egg", { exact: true }).waitFor();
    await shot("open");
    await row.click();
    await see(page, /Indori Poha, Boiled Egg/);
  }, page);
  await step("mess: past 12 AM an old menu is never called today's", async () => {
    await later("2026-11-18T00:05:00");
    await see(page, /Today.s menu is not here yet. This is the one from Tue, 17 Nov/);
    await shot("old");
  }, page);
  await step("mess: the new day's menu comes by itself", async () => {
    await page.evaluate(() => (window.__menu = { day: "2026-11-18", meals: [{ meal: "Breakfast", label: "Breakfast 07:30 AM - 09:30 AM", items: "Aloo Paratha\nCurd" }, { meal: "Dinner", label: "Dinner 08:00 PM - 10:00 PM", items: "Chole\nRice" }] }));
    await later("2026-11-18T00:12:00");
    await tray("Breakfast").getByText("Aloo Paratha").waitFor();
    if (await page.getByText(/menu is not here yet/).filter({ visible: true }).count()) throw new Error("still says it is old");
    await shot("new");
  }, page);
  await ctx.close();
}

/** The first days of a semester: every screen agrees on the day's classes and on which semester it is. */
if (!ONLY || ONLY.includes("first"))
  for (const [scene, channel] of [["first", "preview"], ["firstOld", "preview"], ["firstLive", "preview"], ["firstEve", "preview"], ["first", "stable"]]) {
    if (IPHONE && channel === "stable") continue;
    const { ctx, page } = await open({ scene, width: ONE, theme: "light", channel });
    const tag = `${scene}-${channel}`;
    const on = scene !== "firstEve";
    const vis = (role, name) => page.getByRole(role, { name }).filter({ visible: true }).first();
    await step(`${tag}: Today has the classes the timetable has`, async () => {
      await go(page, "/timetable");
      if (on) await see(page, "New Discrete Mathematical Structures");
      await page.screenshot({ path: `${SHOTS}/${tag}-classes.png` });
      await go(page, "/");
      await page.screenshot({ path: `${SHOTS}/${tag}-today.png`, fullPage: true });
      if (channel === "stable") return see(page, /New Discrete/);
      const list = page.getByRole("region", { name: "Today's classes" });
      if (on) for (const n of ["New Statistical Machine Learning", "New Discrete Mathematical Structures", "New Full Stack Development"]) await list.getByText(n).waitFor();
      else await list.getByText(/Sem 4 starts/).waitFor();
    }, page);
    await step(`${tag}: Attendance is on the new semester, at zero`, async () => {
      await go(page, "/attendance");
      await page.screenshot({ path: `${SHOTS}/${tag}-attendance.png`, fullPage: true });
      if (channel === "stable") return see(page, /New Operating Systems/);
      for (const n of [4, 3, 2, 1]) await vis("tab", `Sem ${n}`).waitFor();
      if ((await vis("tab", "Sem 4").getAttribute("aria-selected")) !== "true") throw new Error("Sem 4 is not the one open");
      await see(page, scene === "firstLive" ? /skips? left/ : on ? "Sem 4 has begun, nothing marked yet" : /Sem 4 starts/);
      await see(page, "New Operating Systems");
      if (await page.getByText(/classes tomorrow/).filter({ visible: true }).count()) throw new Error("counts classes on New Year's Day");
      const left = await page.getByText(/Sem 3 (has begun|starts)/).filter({ visible: true }).count();
      if (left) throw new Error("Sem 3 is spoken of as if it were ahead");
      await vis("tab", "Sem 3").click();
      await see(page, scene === "firstOld" ? "Sem 3 subjects" : /Sem 3 is not in DockIn yet/);
      await page.screenshot({ path: `${SHOTS}/${tag}-sem3.png`, fullPage: true });
    }, page);
    if (!IPHONE)
      await step(`${tag}: widgets and reminders know the new classes`, async () => {
        await page.waitForFunction(() => window.__widgets, null, { timeout: 12000 });
        const w = JSON.parse(await page.evaluate(() => window.__widgets));
        const n = w.classes.filter((c) => c.date === "2026-12-31").length;
        if (n !== 3) throw new Error(`the widget has ${n} classes on the first day`);
        if (channel === "preview" && (w.att.sem !== "Sem 4" || w.att.pct !== (scene === "firstLive" ? 100 : 0) || (on && w.break))) throw new Error(`widget: ${w.att.sem} ${w.att.pct} ${w.break}`);
        // From the afternoon of the 31st: a holiday, a weekend, and nothing within three days.
        if (scene !== "firstLive" && !/New Discrete/.test(await page.evaluate(() => window.__reminders ?? ""))) throw new Error("no reminder for a class");
      }, page);
    await ctx.close();
    console.log(`done ${tag}`);
  }

// Off means off: the everyday Android app never gets it.
if (!ONLY || ONLY.includes("gate")) {
  const look = (page) => page.evaluate(() => document.documentElement.dataset.ui ?? "");
  const s = await open({ scene: "mid", width: ONE, theme: "light", channel: "stable" });
  if (!IPHONE) await step("everyday build keeps the everyday look", async () => {
    if ((await look(s.page)) || (await s.page.locator(".cp-dock").count())) throw new Error("campus is on");
    if (/"ui":/.test(await s.page.evaluate(() => window.__widgets ?? ""))) throw new Error("the widgets were told to change");
    await s.page.getByRole("link", { name: "Cafeteria" }).first().waitFor({ timeout: 3000 });
    await go(s.page, "/settings");
    await s.page.getByRole("button", { name: /^Appearance/ }).filter({ visible: true }).click();
    // The campus map is part of the new look: not on Today, not on Friends, not even by its address.
    await go(s.page, "/circle?map=1");
    await s.page.waitForTimeout(800);
    if (await s.page.locator(".cm-card, .cm-root").count()) throw new Error("the campus map is there");
    if (s.places.length) throw new Error("a place was shared");
  }, s.page);
  await s.ctx.close();
  // Before the database part is in place: the map itself works and offers nothing that would fail.
  const n = await open({ scene: "mid", width: ONE, theme: "light", noMap: true, noSnaps: true });
  await step("map without its database part", async () => {
    await go(n.page, "/circle?map=1");
    const map = n.page.getByRole("dialog", { name: "Campus map" });
    await map.getByText("Sharing starts soon").waitFor();
    await n.page.locator(".cm-open").waitFor({ state: "detached", timeout: 15000 });
    if (await map.getByRole("button", { name: "Turn on" }).count()) throw new Error("offers to share");
    await map.getByLabel("Search the campus", { exact: true }).fill("library");
    await map.locator(".cm-hits").getByRole("button", { name: "Library", exact: true }).click();
    await map.getByText("None of your friends are here right now").waitFor();
    // Nor are snaps offered before their part of the database is there.
    await n.page.goBack();
    await map.waitFor({ state: "detached" });
    await n.page.waitForTimeout(400);
    await n.page.locator(`${BAR} a[href="/"]`).click();
    await n.page.waitForTimeout(500);
    if (await n.page.getByRole("button", { name: /snap/i }).filter({ visible: true }).count()) throw new Error("offers a snap");
  }, n.page);
  await n.ctx.close();
  const p = await open({ scene: "mid", width: ONE, theme: "light" });
  await step("preview build: always the new look, and no switch for it", async () => {
    if ((await look(p.page)) !== "campus") throw new Error("not on");
    await go(p.page, "/settings");
    await p.page.getByRole("button", { name: /^Appearance/ }).filter({ visible: true }).click();
    await p.page.getByText("Text size").filter({ visible: true }).waitFor();
    if (await p.page.getByText(/New look/).filter({ visible: true }).count()) throw new Error("the switch is still there");
  }, p.page);
  await p.ctx.close();
}

await browser.close();
console.log(`${ok} ok, ${problems.length} problems`);
for (const p of problems) console.log(` - ${p}`);
process.exit(problems.length ? 1 : 0);
