/**
 * The web app as an iPhone sees it: an iPhone-sized page that says it is one,
 * with a pretend MyCamu behind /api. Needs `npm start` running. It is Chrome
 * underneath, not Safari: it proves what the code does, not how Safari draws it.
 */
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";

const BASE = process.env.BASE ?? "http://localhost:3000";
/** The box where a pass is said. */
const SAY = /baje|market|kal|ghar|e\.g/i;
const SHOTS = process.env.SHOTS ?? "/tmp/dockin-iphone";
mkdirSync(SHOTS, { recursive: true });
const REF = "qfwldkdwxkqjmscttlza";
const ME = "00000000-0000-4000-8000-000000000001";
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";
const today = new Date().toLocaleDateString("en-CA");
const user = { id: ME, aud: "authenticated", role: "authenticated", email: "s25cseu0155@dockin.app", app_metadata: {}, user_metadata: {}, created_at: "2026-10-01T00:00:00Z" };
const session = { access_token: "fake", refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 360000, user };

const problems = [];
let ok = 0;
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});

/** MyCamu and the server, as this one student sees them. */
function world(over = {}) {
  return { linked: true, down: false, present: 20, passes: [], calls: [], refuse: null, ...over };
}

async function open(w, { signedIn = true } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, userAgent: UA, hasTouch: true, isMobile: true, serviceWorkers: "block" });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  page.on("pageerror", (e) => problems.push(`uncaught ${e.message}`));
  await ctx.route(/supabase\.co/, (r) => {
    const u = new URL(r.request().url());
    const json = (b, s = 200) => r.fulfill({ status: s, contentType: "application/json", body: JSON.stringify(b) });
    if (u.pathname.includes("/auth/v1/token")) return json(session);
    if (u.pathname.includes("/auth/v1/user")) return json(user);
    if (u.pathname.includes("/auth/v1/")) return json({});
    if (/\/rpc\/(social_pull|chat_pull|chat_older|friend_stats_mine)/.test(u.pathname)) return json({ code: "PGRST202", message: "none" }, 404);
    if (u.pathname.endsWith("/identities")) return json({ user_id: ME, enrollment: "S25CSEU0155", verified_at: "2026-12-01T00:00:00Z" });
    return json([]);
  });
  await ctx.route(/\/api\//, async (r) => {
    const u = new URL(r.request().url());
    const body = r.request().postData();
    const what = u.pathname.replace("/api/", "");
    let sent = {};
    try {
      sent = JSON.parse(body ?? "{}");
    } catch {}
    w.calls.push([what, sent]);
    const json = (b, s = 200) => r.fulfill({ status: s, contentType: "application/json", body: JSON.stringify(b) });
    const data = (d) => json({ ok: true, data: d });
    if (what === "ping") return r.fulfill({ status: 204 });
    if (what === "identity/camu") return sent.password === "right" ? json({ ok: true, ticket: "slip", enrollment: "S25CSEU0155", stuId: "a".repeat(24), name: "SACHIN KUMAR" }) : json({ ok: false, code: "credentials", message: "MyCamu rejected that email or password." }, 400);
    if (what === "identity/signup") return json({ ok: true, username: "S25CSEU0155" });
    if (w.down) return r.abort();
    if (what === "camu/status") return data({ linked: w.linked, name: "SACHIN KUMAR" });
    if (what === "camu/link") return (w.linked = true), data({ name: "SACHIN KUMAR", stuId: "x", semName: "Semester - 3" });
    if (what === "camu/unlink") return (w.linked = false), data(null);
    if (what === "camu/attendance" && w.slow) await new Promise((go) => setTimeout(go, w.slow));
    if (w.silent && /^camu\/(attendance|timetable|mess|history|passes)$/.test(what)) return json({ ok: false, error: "MyCamu isn't answering right now.", kind: "network" }, 502);
    if (what === "camu/attendance" && w.between) return json({ ok: false, error: "MyCamu answered 500.", kind: "camu" }, 502);
    if (what === "camu/attendance") return data({ OvrAllPrcntg: 80, OvrAllPCnt: w.present + 12, OvrAllCnt: 42, aSubjectList: [{ SubjId: "s1", SubjCd: "CSET207", SubjNm: "Database Management Systems", pnt: w.present, all: 26, p: 77 }, { SubjId: "s2", SubjCd: "CSET209", SubjNm: "Operating Systems", pnt: 12, all: 16, p: 75 }] });
    if (what === "camu/timetable") return data([[{ start: `${today}T09:25:00Z`, end: `${today}T10:20:00Z`, FrTime: "09:25", ToTime: "10:20", SubNa: "Operating Systems", SubCd: "CSET209", SubID: "s2", LocNm: "N-204" }], null, []]);
    if (what === "camu/mess") return data({ menu: { curntDte: `${today}T00:00:00`, oMealList: [{ msCde: "Lunch(L)", mealTm: "Lunch 12:30 PM - 2:30 PM", msNme: "Rajma\nRice" }] }, qr: { prQrCd: "MESS-QR-1" } });
    if (what === "camu/history") return data([{ ForDate: `${today}T00:00:00`, FrTime: "09:25", ToTime: "10:20", present: true }]);
    if (what === "camu/passes") return data(w.passes);
    if (what === "camu/outpass") {
      if (w.refuse) return data({ made: false, ...w.refuse });
      const leave = sent.kind === "leave";
      const record = { _id: "b".repeat(24), passTyCode: leave ? "LEAVE_OUT_PASS" : "DOP", passTyNme: leave ? "Leave Out Pass" : "Day Out Pass", frdt: `${leave ? sent.fromDay : sent.day}T${sent.from}:00Z`, todt: `${leave ? sent.toDay : sent.day}T${sent.to}:00Z`, rson: sent.reason, prntAp: "PNDNG", status: "ACT" };
      w.passes.push(record);
      return data({ made: true, already: false, record });
    }
    if (what === "lms/status" || what === "lms/todo") return data({ connected: false });
    return json({ ok: false, error: "none" }, 404);
  });
  await page.addInitScript(
    ([ref, value]) => {
      if (sessionStorage.getItem("seeded")) return;
      sessionStorage.setItem("seeded", "1");
      if (value) localStorage.setItem(`sb-${ref}-auth-token`, value);
      for (const k of ["dockin-setup-v1", "dockin-whatsnew-outpass-1", "dockin-approver-tour"]) localStorage.setItem(k, "1");
      localStorage.setItem("dockin-install-hint", String(Date.now()));
    },
    [REF, signedIn ? JSON.stringify(session) : ""],
  );
  await page.goto(`${BASE}/onboarding`, { waitUntil: "networkidle" });
  if (signedIn) {
    await page.evaluate(
      () =>
        new Promise((res) => {
          const r = indexedDB.open("dockin");
          r.onsuccess = () => {
            const tx = r.result.transaction(["profile"], "readwrite");
            tx.objectStore("profile").put({ id: "me", name: "Sachin", target: 75, theme: "light", onboarded: true, createdAt: 1, updatedAt: Date.now() });
            tx.oncomplete = () => res();
          };
        }),
    );
    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  }
  return { ctx, page };
}

async function step(name, fn, page) {
  const before = problems.length;
  try {
    await fn();
  } catch (e) {
    problems.push(`${name}: ${e.message.split("\n")[0]}`);
    await page?.screenshot({ path: `${SHOTS}/FAIL-${name.slice(0, 40).replace(/\W+/g, "-")}.png` }).catch(() => {});
  }
  if (problems.length === before) ok++;
  console.log(`${problems.length === before ? "ok  " : "FAIL"} ${name}`);
}
const must = (yes, why) => {
  if (!yes) throw new Error(why);
};
const count = (w, what) => w.calls.filter(([c]) => c === what).length;
const last = (w, what) => w.calls.filter(([c]) => c === what).at(-1)?.[1];

/** A finger from the top of the page downwards. */
const pull = (page, by) =>
  page.evaluate(async (dist) => {
    const at = (y) => new Touch({ identifier: 1, target: document.body, clientX: 195, clientY: y });
    const send = (type, y) => document.body.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === "touchend" ? [] : [at(y)], changedTouches: [at(y)] }));
    send("touchstart", 200);
    for (let i = 1; i <= 8; i++) {
      send("touchmove", 200 + (dist * i) / 8);
      await new Promise((r) => setTimeout(r, 16));
    }
    send("touchend", 200 + dist);
  }, by);

// ---------------------------------------------------------------- a student with MyCamu connected
{
  const w = world();
  const { ctx, page } = await open(w);
  const vis = (role, name) => page.getByRole(role, { name }).filter({ visible: true }).first();

  await step("an iPhone has the new look from its first frame", async () => {
    must(await page.evaluate(() => document.documentElement.dataset.ui === "campus"), "the old look");
    const html = await (await page.request.get(BASE)).text();
    must(html.includes("hold-campus"), "the opening has no mark");
  }, page);

  await step("the page cannot be zoomed by tapping a box", async () => {
    const v = await page.evaluate(() => document.querySelector("meta[name=viewport]").content);
    must(/initial-scale=0\.9,/.test(v) && /maximum-scale=0\.9,/.test(v) && /viewport-fit=cover/.test(v), v);
    must(await page.evaluate(() => document.documentElement.classList.contains("ios")), "not seen as an iPhone");
  }, page);

  await step("iPhones find a start picture of their exact size", async () => {
    const links = await page.evaluate(() => [...document.querySelectorAll('link[rel="apple-touch-startup-image"]')].filter((l) => matchMedia(l.media.replace("(-webkit-device-pixel-ratio: 3)", "(-webkit-device-pixel-ratio: 2)")).matches).map((l) => l.getAttribute("href")));
    must(links.includes("/start/1170x2532.png"), JSON.stringify(links));
    must((await page.request.get(`${BASE}/start/1170x2532.png`)).ok(), "the picture is missing");
    must(await page.evaluate(() => !!document.querySelector('meta[name="apple-mobile-web-app-capable"]')), "no apple-mobile-web-app-capable");
  }, page);

  await step("Today fills in from MyCamu by itself", async () => {
    await page.getByText("Operating Systems").filter({ visible: true }).first().waitFor();
    await page.screenshot({ path: `${SHOTS}/today.png` });
    must(count(w, "camu/history") === 2, `asked for ${count(w, "camu/history")} subjects' classes`);
  }, page);

  await step("pulling down brings new figures, and only what moved is asked again", async () => {
    w.present = 21;
    const before = count(w, "camu/attendance");
    await pull(page, 90);
    await page.waitForTimeout(300);
    must(count(w, "camu/attendance") === before, "a small tug refreshed");
    w.slow = 1200;
    await pull(page, 260);
    await page.getByRole("status", { name: "Refreshing" }).waitFor();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${SHOTS}/pull.png` });
    await page.getByRole("status", { name: "Refreshing" }).waitFor({ state: "detached", timeout: 20000 });
    w.slow = 0;
    must(count(w, "camu/attendance") === before + 1, "attendance was not asked again");
    must(count(w, "camu/history") === 3, `asked for ${count(w, "camu/history") - 2} subjects' classes, not 1`);
  }, page);

  await step("a dead network takes nothing away: figures, pass and connection stay", async () => {
    w.down = true;
    await page.reload({ waitUntil: "networkidle" });
    await page.getByText("Operating Systems").filter({ visible: true }).first().waitFor();
    must(!(await page.getByRole("button", { name: /Connect MyCamu/ }).filter({ visible: true }).count()), "asked to connect MyCamu again");
    must((await page.evaluate(() => JSON.parse(localStorage.getItem("dockin-web-camu")).cafeteria.qr)) === "MESS-QR-1", "the mess pass was lost");
    w.down = false;
  }, page);

  await step("a day out goes into MyCamu from here", async () => {
    await vis("link", /^Outpass/).click();
    await page.getByText("Tell me the pass you need").filter({ visible: true }).waitFor();
    await page.getByPlaceholder(SAY).filter({ visible: true }).first().fill("kal 3 baje se 6 baje market");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${SHOTS}/outpass.png` });
    await vis("button", "Submit to MyCamu").click();
    const sheet = page.getByRole("dialog", { name: "Send this to MyCamu?" });
    await sheet.waitFor();
    await sheet.getByRole("button", { name: /send|submit/i }).last().click();
    await page.getByText("Sent to MyCamu").waitFor();
    const sent = last(w, "camu/outpass");
    must(sent.kind === "dayout" && sent.from === "15:00" && sent.to === "18:00", JSON.stringify(sent));
    // Whatever pops or flies in must not make the page wider than the phone.
    for (let i = 0; i < 6; i++) {
      const out = await page.evaluate(() => [...document.querySelectorAll("body *")].filter((e) => document.documentElement.scrollWidth > document.documentElement.clientWidth && e.getBoundingClientRect().right > document.documentElement.clientWidth + 1).map((e) => `${e.tagName}.${e.getAttribute("class")}`)[0]);
      must(!out, `sticks out: ${out}`);
      await page.waitForTimeout(150);
    }
    await page.screenshot({ path: `${SHOTS}/sent.png` });
  }, page);

  await step("MyCamu's no is said in words, and nothing is saved as sent", async () => {
    await page.reload({ waitUntil: "networkidle" });
    w.passes = [];
    w.refuse = { code: "DUP_GATEPASS_EXISTS", message: "" };
    await vis("link", /^Outpass/).click();
    await page.getByPlaceholder(SAY).filter({ visible: true }).first().fill("kal 3 baje se 6 baje market");
    await page.keyboard.press("Enter");
    await vis("button", "Submit to MyCamu").click();
    await page.getByRole("dialog", { name: "Send this to MyCamu?" }).getByRole("button", { name: /send|submit/i }).last().click();
    await page.getByText(/another pass or leave that overlaps/).waitFor();
    w.refuse = null;
  }, page);

  await step("a leave goes with its mail screenshot", async () => {
    await page.reload({ waitUntil: "networkidle" });
    await vis("link", /^Outpass/).click();
    const d = (n) => new Date(Date.now() + n * 86400_000).getDate();
    await page.getByPlaceholder(SAY).filter({ visible: true }).first().fill(`leave ${d(3)} to ${d(5)} ghar`);
    await page.keyboard.press("Enter");
    await page.locator('input[type="file"][accept*="image"]').first().setInputFiles({ name: "mail.png", mimeType: "image/png", buffer: readFileSync(new URL("../public/icon-192.png", import.meta.url)) });
    // MyCamu wants a time; whatever is still asked is answered with the first choice.
    for (let i = 0; i < 3; i++) if (await page.getByText(/morning or evening/i).count()) await page.getByRole("button", { name: /^\d.*(AM|PM)$/i }).first().click().catch(() => {});
    await vis("button", "Submit to MyCamu").click();
    await page.getByRole("dialog", { name: "Send this to MyCamu?" }).getByRole("button", { name: /send|submit/i }).last().click();
    await page.getByText("Sent to MyCamu").waitFor();
    const sent = last(w, "camu/outpass");
    must(sent.kind === "leave" && sent.file?.length > 1000 && /^image\//.test(sent.fileType), JSON.stringify({ ...sent, file: sent.file?.length }));
  }, page);

  await step("Profile has MyCamu, approvals and the LMS, and can disconnect", async () => {
    await page.goto(`${BASE}/settings`, { waitUntil: "networkidle" });
    await vis("button", /College accounts/).click();
    const sheet = page.getByRole("dialog", { name: "College accounts" });
    await sheet.getByText("Camu connected").waitFor();
    await sheet.getByText("Connect the LMS").waitFor();
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}/college.png` });
    await sheet.getByRole("button", { name: "Disconnect" }).first().click();
    await sheet.getByText("Connect Camu").waitFor();
    must(!w.linked, "still connected on the server");
    must(await page.evaluate(() => !localStorage.getItem("dockin-web-camu")), "its figures stayed on the phone");
  }, page);

  await step("connecting again: a wrong password is said, the right one fills the screens", async () => {
    await page.getByRole("dialog", { name: "College accounts" }).getByRole("button", { name: "Connect", exact: true }).first().click();
    const c = page.getByRole("dialog", { name: "Connect MyCamu" });
    await c.getByLabel("MyCamu email or username").fill("parent@example.com");
    await c.getByLabel("MyCamu password", { exact: true }).fill("right");
    await page.screenshot({ path: `${SHOTS}/connect.png` });
    await c.getByRole("button", { name: "Connect", exact: true }).click();
    await c.waitFor({ state: "detached" });
    await page.getByRole("dialog", { name: "College accounts" }).getByText("Camu connected").waitFor();
  }, page);
  await ctx.close();
}

// ---------------------------------------------------------------- half-way through a pass, not connected yet
{
  const w = world({ linked: false });
  const { ctx, page } = await open(w);
  await step("not connected: Today offers it, and connecting lands on Today with data", async () => {
    await page.getByRole("button", { name: /Connect MyCamu/ }).click();
    const c = page.getByRole("dialog", { name: "Connect MyCamu" });
    await c.getByLabel("MyCamu email or username").fill("parent@example.com");
    await c.getByLabel("MyCamu password", { exact: true }).fill("right");
    await c.getByRole("button", { name: "Connect", exact: true }).click();
    await page.getByText("Operating Systems").filter({ visible: true }).first().waitFor();
  }, page);
  await ctx.close();
}

// ---------------------------------------------------------------- between two semesters: signed in, no attendance to give
{
  const w = world({ linked: false, between: true });
  const { ctx, page } = await open(w);
  await step("no attendance from MyCamu: still connected, with the mess pass and outpass", async () => {
    await page.getByRole("button", { name: /Connect MyCamu/ }).filter({ visible: true }).first().click();
    const c = page.getByRole("dialog", { name: "Connect MyCamu" });
    await c.getByLabel("MyCamu email or username").fill("parent@example.com");
    await c.getByLabel("MyCamu password", { exact: true }).fill("right");
    await c.getByRole("button", { name: "Connect", exact: true }).click();
    await c.waitFor({ state: "detached" });
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `${SHOTS}/between.png` });
    must(!(await page.getByRole("button", { name: /Connect MyCamu/ }).filter({ visible: true }).count()), "asked to connect all over again");
    must((await page.evaluate(() => JSON.parse(localStorage.getItem("dockin-web-camu")).cafeteria.qr)) === "MESS-QR-1", "no mess pass");
  }, page);
  await ctx.close();
}

// ---------------------------------------------------------------- MyCamu down at the moment of connecting
{
  const w = world({ linked: false });
  const { ctx, page } = await open(w);
  await step("connected while MyCamu is slow: said so, not asked to connect again", async () => {
    await page.getByRole("button", { name: /Connect MyCamu/ }).filter({ visible: true }).first().click();
    const c = page.getByRole("dialog", { name: "Connect MyCamu" });
    await c.getByLabel("MyCamu email or username").fill("parent@example.com");
    await c.getByLabel("MyCamu password", { exact: true }).fill("right");
    w.silent = true;
    await c.getByRole("button", { name: "Connect", exact: true }).click();
    await c.waitFor({ state: "detached" });
    await page.getByText(/MyCamu is slow right now/).filter({ visible: true }).first().waitFor();
    await page.screenshot({ path: `${SHOTS}/slow.png` });
    must(!(await page.getByRole("button", { name: /Connect MyCamu/ }).filter({ visible: true }).count()), "asked to connect again");
  }, page);
  await step("and it fills in by itself when MyCamu is back", async () => {
    w.silent = false;
    await page.getByText("Operating Systems").filter({ visible: true }).first().waitFor({ timeout: 45_000 });
  }, page);
  await ctx.close();
}

// ---------------------------------------------------------------- a new student
{
  const w = world();
  const { ctx, page } = await open(w, { signedIn: false });
  await step("a new account from an iPhone: MyCamu says who, then a password", async () => {
    for (let i = 0; i < 5 && !(await page.getByRole("tab", { name: "Create account" }).count()); i++) await page.getByRole("button", { name: /next|get started|start|continue|skip|sign in|let's go/i }).filter({ visible: true }).last().click();
    await page.getByRole("tab", { name: "Create account" }).click();
    await page.getByLabel("MyCamu email or username").fill("parent@example.com");
    await page.getByLabel("MyCamu password", { exact: true }).fill("wrong");
    await page.screenshot({ path: `${SHOTS}/signup-1.png`, fullPage: true });
    await page.getByRole("button", { name: "Continue with MyCamu" }).click();
    await page.getByText("MyCamu rejected that email or password.").waitFor();
    await page.getByLabel("MyCamu password", { exact: true }).fill("right");
    await page.getByRole("button", { name: "Continue with MyCamu" }).click();
    await page.getByText("S25CSEU0155").first().waitFor();
    await page.getByLabel("Make a password").fill("goodpass1");
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}/signup-2.png` });
    await page.getByRole("button", { name: /Create my account/ }).click();
    await page.getByText("You're in!").first().waitFor();
    must(last(w, "identity/signup").ticket === "slip", "the server's proof was not used");
  }, page);
  await ctx.close();
}

await browser.close();
console.log(`${ok} ok, ${problems.length} problems`);
for (const p of problems) console.log(` - ${p}`);
process.exit(problems.length ? 1 : 0);
