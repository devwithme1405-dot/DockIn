/**
 * The new look's chats in a real browser, against a pretend Supabase: staying at
 * the newest message, photos, voice, holding a message, drafts, search.
 *
 *   npm start, then: BASE=http://localhost:3000 node scripts/talk-check.mjs
 *   SHOTS, CHROME, THEME=dark, DESKTOP=1
 */
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import sharp from "sharp"; // comes with Next

const BASE = process.env.BASE ?? "http://localhost:3000";
const SHOTS = process.env.SHOTS ?? "/tmp/dockin-talk";
const DARK = process.env.THEME === "dark";
const DESKTOP = !!process.env.DESKTOP;
mkdirSync(SHOTS, { recursive: true });
const html = await (await fetch(BASE)).text();
const REF = process.env.REF ?? (await refOf(html));
async function refOf(h) {
  for (const src of [...h.matchAll(/\/_next\/static\/[^"']+\.js/g)].map((m) => m[0])) {
    const hit = (await (await fetch(BASE + src)).text()).match(/https:\/\/([a-z0-9]{20})\.supabase\.co/);
    if (hit) return hit[1];
  }
  throw new Error("no Supabase address in the build");
}
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [ME, YASH, RIYA, KABIR, G] = [id(1), id(2), id(3), id(4), id(100)];
const th = (a, b) => `d:${[a, b].sort().join(":")}`;
const [YT, RT, KT, GT] = [th(ME, YASH), th(ME, RIYA), th(ME, KABIR), `g:${G}`];
const names = { [ME]: "Sachin", [YASH]: "Yash Rajput", [RIYA]: "Riya Sharma", [KABIR]: "Kabir Singh" };
const ago = (min) => new Date(Date.now() - min * 60_000).toISOString();
const msg = (n, thread, author, min, body, more = {}) => ({ id: id(1000 + n), thread, author, body, kind: "text", data: null, reply_to: null, created_at: ago(min), deleted_at: null, edited_at: null, ...more });

const LONG = ["Kal DBMS lab hai kya?", "Haan 9 baje, P block", "Normalisation wala part samajh nahi aaya", "Raat ko library chal, samjha dunga", "Done", "Mess mein kya hai aaj?", "Rajma chawal", "Chal phir jaldi aa", "Assignment submit kar diya?", "Abhi kar raha hu, last question baki hai"];
const pic = await sharp({ create: { width: 1200, height: 900, channels: 3, background: "#e9a04b" } }).composite([{ input: Buffer.from('<svg width="1200" height="900"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#31507d"/><stop offset=".6" stop-color="#f09a5b"/><stop offset="1" stop-color="#ffd59a"/></linearGradient></defs><rect width="1200" height="900" fill="url(#s)"/><circle cx="820" cy="520" r="80" fill="#fff1cf"/><path d="M0 640L260 430 470 620 700 380 980 640 1200 520V900H0z" fill="#25324a"/><path d="M0 760q300-90 600 0t600-10v150H0z" fill="#182238"/></svg>') }]).jpeg({ quality: 80 }).toBuffer();
const messages = [
  ...Array.from({ length: 320 }, (_, i) => msg(i, YT, i % 3 ? YASH : ME, 9000 - i * 25, `${LONG[i % LONG.length]}${i % 10 ? "" : ` (${i})`}`)),
  msg(400, YT, YASH, 30, "Ye dekh, *hostel ki chhat* se _aaj ka_ sunset"),
  msg(401, YT, YASH, 29, "", { kind: "file", data: { name: "photo.jpg", type: "image/jpeg", size: 90000, path: `${YT.replaceAll(":", "_")}/x/photo.jpg`, w: 1200, h: 900 } }),
  msg(402, YT, ME, 20, "Kya baat hai! Kal wahan chalte hain https://dock-in.vercel.app/circle.", { reply_to: id(1401) }),
  msg(403, YT, YASH, 12, "", { kind: "file", data: { name: "voice.webm", type: "audio/webm", size: 9000, path: `${YT.replaceAll(":", "_")}/x/voice.webm`, secs: 7, wave: Array.from({ length: 44 }, (_, i) => 20 + Math.round(70 * Math.abs(Math.sin(i * 0.55) * Math.cos(i * 0.17)))) } }),
  msg(404, YT, ME, 11, "Theek hai"),
  msg(500, RT, RIYA, 200, "CN ki file bhej de please"),
  msg(501, RT, ME, 190, "Shaam ko bhejta hu"),
  ...Array.from({ length: 24 }, (_, i) => msg(600 + i, GT, [YASH, RIYA, KABIR][i % 3], 60 - i * 2, `${LONG[(i * 3) % LONG.length]}${i === 23 ? " @Sachin" : ""}`)),
];
const tables = {
  messages,
  thread_reads: [
    { user_id: ME, thread: YT, read_at: ago(1), muted: false, pinned: true },
    { user_id: YASH, thread: YT, read_at: ago(5), delivered_at: ago(5), muted: false, pinned: false },
    { user_id: ME, thread: RT, read_at: ago(1), muted: false, pinned: false },
    { user_id: RIYA, thread: RT, read_at: ago(900), delivered_at: ago(100), muted: false, pinned: false },
    { user_id: ME, thread: GT, read_at: ago(51), muted: false, pinned: false },
  ],
  message_reactions: [{ message_id: id(1400), user_id: ME, emoji: "🔥" }],
  profiles: Object.entries(names).map(([user_id, name]) => ({ user_id, name, avatar: null, code: "ABCD1234" })),
  groups: [{ id: G, name: "CSE E1", emoji: "📚", code: "ABC234", owner: ME, updated_at: 0 }],
  group_members: Object.keys(names).map((user_id) => ({ group_id: G, user_id })),
};
const rpcs = {
  my_people: [YASH, RIYA, KABIR].map((u) => ({ user_id: u, name: names[u], avatar: null, branch: "CSE", year: 2, section: "E1", bio: null, attendance_state: null, friend_status: "accepted", requested_by: ME, requested_at: 0, since: 0 })),
  ensure_profile: [{ user_id: ME, code: "SACH1234", name: "Sachin", avatar: null, branch: null, year: 2, section: "E1", bio: null, attendance_state: null, share_attendance: false }],
  can_open_snaps: [],
};
const session = { access_token: `x.${Buffer.from(JSON.stringify({ sub: ME, exp: 4102444800 })).toString("base64url")}.x`, refresh_token: "r", token_type: "bearer", expires_in: 999999, expires_at: 4102444800, user: { id: ME, aud: "authenticated", role: "authenticated", email: "s25cseu0155@dockin.app", app_metadata: {}, user_metadata: {}, created_at: ago(99999) } };

const net = { files: "ok" };
const uploads = [];
const problems = [];
let ok = 0;
const browser = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}), args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"] });
const ctx = await browser.newContext({ viewport: DESKTOP ? { width: 1366, height: 820 } : { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: !DESKTOP, isMobile: !DESKTOP, permissions: ["microphone", "clipboard-read", "clipboard-write"], serviceWorkers: "block", userAgent: DESKTOP ? undefined : "Mozilla/5.0 (Linux; Android 15; CPH2767) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36" });
const page = await ctx.newPage();
page.on("pageerror", (e) => problems.push(`uncaught: ${e.message}`));
page.on("console", (m) => m.type() === "error" && !/Failed to load resource|ERR_/.test(m.text()) && problems.push(`console: ${m.text().slice(0, 200)}`));
await page.route(`https://${REF}.supabase.co/**`, async (route) => {
  const req = route.request();
  const u = new URL(req.url());
  const json = (b, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(b) });
  if (u.pathname.startsWith("/storage/v1/object/")) {
    if (req.method() === "GET") return route.fulfill({ status: 200, contentType: "image/jpeg", body: pic });
    if (req.method() === "DELETE") return json([]);
    if (net.files === "down") return route.abort("internetdisconnected");
    if (net.files === "setup") return json({ statusCode: "415", error: "invalid_mime_type", message: "mime type image/jpeg is not supported" }, 400);
    uploads.push({ path: decodeURIComponent(u.pathname.split("/object/")[1]), type: req.headers()["content-type"], size: req.postDataBuffer()?.length ?? 0 });
    return json({ Key: "x", Id: "x" });
  }
  if (u.pathname.startsWith("/auth/v1/user")) return json(session.user);
  if (u.pathname.startsWith("/auth/v1/")) return json({});
  const m = u.pathname.match(/^\/rest\/v1\/(rpc\/)?([a-z_0-9]+)/);
  if (!m) return json([]);
  const [, isRpc, name] = m;
  if (isRpc) return rpcs[name] ? json(rpcs[name]) : json({ code: "PGRST202", message: "none" }, 404);
  if (name === "identities") return json({ user_id: ME, enrollment: "S25CSEU0155", verified_at: ago(1) });
  const one = (req.headers()["accept"] || "").includes("vnd.pgrst.object");
  if (req.method() === "POST" && name === "messages") {
    const row = { author: ME, created_at: new Date().toISOString(), deleted_at: null, edited_at: null, data: null, reply_to: null, ...JSON.parse(req.postData() || "{}") };
    if (!messages.some((x) => x.id === row.id)) messages.push(row);
    return json(one ? row : [row], 201);
  }
  if (req.method() === "PATCH" && name === "messages") {
    const hit = messages.find((x) => x.id === u.searchParams.get("id")?.slice(3));
    if (hit) Object.assign(hit, JSON.parse(req.postData() || "{}"));
    return json([]);
  }
  if (req.method() === "POST" && name === "message_reactions") {
    tables.message_reactions.push(JSON.parse(req.postData() || "{}"));
    return json([], 201);
  }
  if (req.method() !== "GET") return json([]);
  const by = u.searchParams.get("id");
  let rows = tables[name] ?? [];
  if (by?.startsWith("eq.")) rows = rows.filter((r) => r.id === by.slice(3));
  for (const [k, v] of u.searchParams) if (/^(created_at)$/.test(k)) rows = rows.filter((r) => (v.startsWith("gt.") ? r[k] > v.slice(3) : v.startsWith("lt.") ? r[k] < v.slice(3) : true));
  return one ? (rows[0] ? json(rows[0]) : json({}, 406)) : json(rows);
});
await page.routeWebSocket(/supabase\.co/, () => {});
await page.route("**/api/push", (r) => r.fulfill({ status: 503, body: "{}" }));
await page.addInitScript(([ref, s, theme]) => {
  localStorage.setItem(`sb-${ref}-auth-token`, s);
  localStorage.setItem("dockin-theme", theme);
  for (const k of ["dockin-setup-v1", "dockin-whatsnew-outpass-1", "dockin-approver-tour", "dockin-tour-v1", "dockin-tour"]) localStorage.setItem(k, "1");
}, [REF, JSON.stringify(session), DARK ? "dark" : "light"]);
await page.goto(`${BASE}/onboarding`, { waitUntil: "load" });
await page.waitForTimeout(1500);
await page.evaluate(
  (theme) =>
    new Promise((res) => {
      const r = indexedDB.open("dockin");
      r.onsuccess = () => {
        const tx = r.result.transaction(["profile"], "readwrite");
        tx.objectStore("profile").put({ id: "me", name: "Sachin", target: 75, theme, onboarded: true, createdAt: 0, updatedAt: Date.now() });
        tx.oncomplete = tx.onerror = () => res();
      };
      r.onerror = () => res();
    }),
  DARK ? "dark" : "light",
);

const root = page.locator(".chat-root");
const list = root.locator(".cv-scroll");
const field = page.getByLabel("Message", { exact: true });
const gap = () => list.evaluate((e) => Math.round(e.scrollHeight - e.scrollTop - e.clientHeight));
const shot = (n) => page.waitForTimeout(450).then(() => page.screenshot({ path: `${SHOTS}/${n}.png` }));
const bottom = async (why) => {
  await page.waitForTimeout(500);
  const g = await gap();
  if (g > 3) throw new Error(`${why}: ${g}px above the newest message`);
};
const open = async (who) => {
  await page.goto(`${BASE}/circle`, { waitUntil: "load" });
  await page.locator(".cp-chat").filter({ hasText: who, visible: true }).first().getByRole("button").first().click();
  await root.waitFor();
  await page.waitForTimeout(700);
};
const hold = async (text) => {
  const b = list.locator("[data-box]").filter({ hasText: text }).last();
  await b.scrollIntoViewIfNeeded();
  const r = await b.boundingBox();
  await page.mouse.move(r.x + r.width / 2, r.y + Math.min(r.height / 2, 30));
  await page.mouse.down();
  await page.waitForTimeout(600);
  await page.mouse.up();
  await page.locator(".ct-focus.on").waitFor();
};
async function step(name, fn) {
  const before = problems.length;
  try {
    await fn();
  } catch (e) {
    problems.push(`${name}: ${e.message.split("\n")[0]}`);
    await page.screenshot({ path: `${SHOTS}/FAIL-${name.slice(0, 30).replace(/\W+/g, "-")}.png` }).catch(() => {});
  }
  if (problems.length === before) ok++;
  console.log(`${problems.length === before ? "ok  " : "FAIL"} ${name}`);
}

await step("the list says how far my message got, and who wrote last in a group", async () => {
  await page.goto(`${BASE}/circle`, { waitUntil: "load" });
  const yash = page.locator(".cp-chat").filter({ hasText: "Yash", visible: true }).first();
  await yash.getByLabel("Read").waitFor({ timeout: 9000 });
  await page.locator(".cp-chat").filter({ hasText: "Riya", visible: true }).first().getByLabel("Delivered").waitFor();
  await shot("list");
  await page.getByRole("tab", { name: "Unread 1", exact: true }).click();
  await page.waitForTimeout(300);
  if (await page.locator(".cp-chat").filter({ hasText: "Riya", visible: true }).count()) throw new Error("a read chat under Unread");
  await page.getByRole("tab", { name: "Groups" }).click();
  await page.getByText("New group").first().waitFor();
  await shot("groups");
  await page.getByRole("tab", { name: "All chats" }).click();
});
await step("a chat of 325 messages opens at the newest one, and draws only the last of them", async () => {
  await open("Yash");
  await bottom("opened");
  const drawn = await list.locator("[data-box]").count();
  if (drawn > 90) throw new Error(`${drawn} bubbles drawn`);
  await shot("chat");
});
await step("scrolling up brings older ones and keeps your place", async () => {
  for (let i = 0; i < 3; i++) {
    const before = await list.evaluate((e) => {
      e.scrollTop = 500;
      e.dispatchEvent(new Event("scroll"));
      const b = [...e.querySelectorAll("[data-box]")].find((x) => x.getBoundingClientRect().top > 200);
      window.__mark = b.parentElement.parentElement.id;
      return b.getBoundingClientRect().top;
    });
    await page.waitForTimeout(400);
    const after = await page.evaluate(() => document.getElementById(window.__mark).querySelector("[data-box]").getBoundingClientRect().top);
    if (Math.abs(after - before) > 3) throw new Error(`moved by ${Math.round(after - before)}px`);
  }
  if ((await list.locator("[data-box]").count()) < 300) throw new Error("the older ones did not come");
});
await step("sending from far up comes down to what was sent", async () => {
  await list.evaluate((e) => (e.scrollTop = e.scrollHeight / 3));
  await page.getByLabel("Jump to latest").waitFor();
  await shot("scrolled-up");
  await field.fill("Main nikal raha hu");
  await page.getByLabel("Send", { exact: true }).click();
  await list.getByText("Main nikal raha hu").waitFor();
  await bottom("sent");
});
await step("the keyboard opening and a longer message keep the newest in sight", async () => {
  if (!DESKTOP) {
    await page.setViewportSize({ width: 390, height: 480 });
    await bottom("keyboard open");
  }
  await field.fill("Ek\ndo\nteen\nchaar");
  await bottom("four lines typed");
  await page.getByLabel("Send", { exact: true }).click();
  await bottom("sent with the keyboard open");
  if (!DESKTOP) {
    await page.setViewportSize({ width: 390, height: 844 });
    await bottom("keyboard closed");
  }
});
await step("someone writes while I read further up: I stay, and a number says so", async () => {
  await list.evaluate((e) => (e.scrollTop = e.scrollHeight - 2600));
  await page.waitForTimeout(200);
  const at = await list.evaluate((e) => e.scrollTop);
  messages.push(msg(900, YT, YASH, 0, "Kahan pahucha?"));
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await page.getByLabel("Jump to latest").getByText("1").waitFor({ timeout: 9000 });
  if (Math.abs((await list.evaluate((e) => e.scrollTop)) - at) > 3) throw new Error("it moved");
  await page.getByLabel("Jump to latest").click();
  await page.waitForTimeout(900);
  await bottom("jumped");
});
await step("photos: picked, looked at, a few words, sent, opened", async () => {
  const input = page.locator('.ct-foot input[type="file"][multiple]');
  await input.setInputFiles([{ name: "a.jpg", mimeType: "image/jpeg", buffer: pic }, { name: "b.jpg", mimeType: "image/jpeg", buffer: pic }]);
  const look = page.getByRole("dialog", { name: /^Send to/ });
  await look.getByLabel("Photo 2").waitFor();
  await look.getByLabel("Caption").fill("Ye wali jagah");
  await shot("photos-before");
  await look.getByLabel("Send 2 photos").click();
  await list.getByText("Ye wali jagah").waitFor();
  await bottom("photos sent");
  await page.waitForTimeout(600);
  const sent = messages.slice(-2);
  if (!sent.every((m) => m.kind === "file" && m.data.type === "image/jpeg" && m.data.w && m.data.tiny)) throw new Error(JSON.stringify(sent).slice(0, 200));
  if (uploads.length !== 2 || uploads.some((u) => !u.path.startsWith(`chat-files/${YT.replaceAll(":", "_")}/`))) throw new Error(JSON.stringify(uploads));
  if (sent[0].body !== "Ye wali jagah" || sent[1].body) throw new Error("the words are on the wrong photo");
  await shot("photos");
  await list.getByLabel("Open the photo").last().click();
  const full = page.getByRole("dialog", { name: /^Photo from/ });
  await full.waitFor();
  await shot("photo-open");
  await page.goBack();
  await full.waitFor({ state: "detached" });
  await root.waitFor();
});
await step("a photo without a network waits, words sent after it go, and then it goes once", async () => {
  net.files = "down";
  const n = uploads.length;
  await page.locator('.ct-foot input[type="file"][multiple]').setInputFiles([{ name: "c.jpg", mimeType: "image/jpeg", buffer: pic }]);
  await page.getByLabel("Send the photo").click();
  await list.getByLabel("Waiting to send").last().waitFor();
  await field.fill("Net slow hai");
  await page.getByLabel("Send", { exact: true }).click();
  await page.waitForFunction(() => true);
  for (let i = 0; i < 40 && !messages.some((m) => m.body === "Net slow hai"); i++) await page.waitForTimeout(250);
  if (!messages.some((m) => m.body === "Net slow hai")) throw new Error("the words waited for the photo");
  net.files = "ok";
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  for (let i = 0; i < 40 && uploads.length === n; i++) await page.waitForTimeout(250);
  await page.waitForTimeout(600);
  if (uploads.length !== n + 1) throw new Error(`${uploads.length - n} uploads`);
});
await step("before the server takes photos it says so", async () => {
  net.files = "setup";
  await page.locator('.ct-foot input[type="file"][multiple]').setInputFiles([{ name: "d.jpg", mimeType: "image/jpeg", buffer: pic }]);
  await page.getByLabel("Send the photo").click();
  await page.getByText(/not switched on on the server/).waitFor();
  await list.getByText(/Not sent/).waitFor();
  net.files = "ok";
  await list.getByText(/Not sent/).click();
  await list.getByText(/Not sent/).waitFor({ state: "detached" });
});
await step("a voice message: recorded, sent, played", async () => {
  await page.getByLabel("Record a voice message").click();
  await page.getByRole("group", { name: "Recording a voice message" }).waitFor();
  await page.waitForTimeout(2300);
  await shot("recording");
  await page.getByLabel("Send the voice message").click();
  await page.waitForTimeout(1200);
  const m = messages.at(-1);
  if (!/^audio\/(webm|mp4)$/.test(m.data?.type) || m.data.wave.length !== 44 || m.data.secs < 2) throw new Error(JSON.stringify(m.data)?.slice(0, 200));
  await bottom("voice sent");
  await list.getByLabel("Play voice message").last().click();
  await list.getByLabel("Pause").waitFor();
  await page.getByLabel("Speed").click();
  await shot("voice");
  await list.getByLabel("Pause").waitFor({ state: "detached", timeout: 6000 });
  await page.getByLabel("Record a voice message").click();
  await page.getByLabel("Delete the recording").click();
  await field.waitFor();
});
await step("holding a message: react, reply, copy, delete for everyone", async () => {
  await hold("Net slow hai");
  await shot("hold-mine");
  await page.getByLabel("React ❤️").click();
  await list.getByText("❤️").first().waitFor();
  await hold("Kahan pahucha?");
  await shot("hold-theirs");
  await page.getByRole("menuitem", { name: "Reply" }).click();
  await field.fill("Gate 2 pe hu");
  await shot("reply");
  await page.getByLabel("Send", { exact: true }).click();
  await bottom("reply sent");
  if (messages.at(-1).reply_to !== id(1900)) throw new Error("not a reply");
  await hold("Gate 2 pe hu");
  await page.getByLabel("More reactions").click();
  await shot("hold-more");
  await page.getByLabel("More reactions").click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("menuitem", { name: "Delete for everyone" }).click();
  await list.getByText("This message was deleted").waitFor();
  await hold("This message was deleted");
  await page.goBack();
  await page.locator(".ct-focus").waitFor({ state: "detached" });
  await root.waitFor();
});
await step("edit changes the words, and what I was typing comes back", async () => {
  await field.fill("adha likha");
  await hold("Ek");
  await page.getByRole("menuitem", { name: "Edit" }).click();
  await field.fill("Paanch");
  await page.getByLabel("Save", { exact: true }).click();
  await list.getByText("Paanch").waitFor();
  if ((await field.inputValue()) !== "adha likha") throw new Error("the draft is gone");
});
await step("left half typed: the list says Draft, and it is there when I come back", async () => {
  await page.goto(`${BASE}/circle`, { waitUntil: "load" });
  await page.locator(".cp-chat").filter({ hasText: "Draft: adha likha", visible: true }).first().waitFor();
  await open("Yash");
  if ((await field.inputValue()) !== "adha likha") throw new Error("empty");
  await field.fill("");
});
await step("search goes from one match to the next", async () => {
  await page.getByLabel("Chat menu").click();
  await shot("menu");
  await page.getByRole("menuitem", { name: "Search" }).click();
  await page.getByLabel("Search messages").fill("rajma");
  await page.getByText(/^1 of \d+/).waitFor();
  await page.waitForTimeout(900);
  await shot("search");
  await page.getByLabel("Older match").click();
  await page.getByText(/^2 of \d+/).waitFor();
  await page.waitForTimeout(900);
  if (!(await list.locator("mark").filter({ visible: true }).count())) throw new Error("nothing lit up");
  await page.getByLabel("Close search").click();
});
await step("files and photos have a page of their own, and a way back", async () => {
  await page.getByLabel("Chat menu").click();
  await page.getByRole("menuitem", { name: "Files and photos" }).click();
  await page.locator(".ct-wall .cv-photo").nth(3).waitFor();
  await shot("files");
  await page.getByRole("button", { name: "Back to chat" }).click();
});
await step("a group opens where the unread begins", async () => {
  await open("CSE E1");
  const line = await page.locator("#chat-unread").boundingBox();
  const box = await list.boundingBox();
  if (!line || line.y < box.y || line.y > box.y + box.height) throw new Error(`the line is at ${line?.y}`);
  await shot("group");
  await field.fill("@");
  await page.locator(".ct-mentions").getByText("Riya Sharma").click();
  if ((await field.inputValue()) !== "@Riya ") throw new Error(await field.inputValue());
  await page.getByLabel("Send", { exact: true }).click();
  await bottom("sent in the group");
  await hold("@Riya");
  await page.getByText("Nobody has seen it yet").waitFor();
  await page.goBack();
});
await step("an empty chat offers something to say", async () => {
  await page.goto(`${BASE}/circle?chat=${encodeURIComponent(KT)}`, { waitUntil: "load" });
  await page.getByRole("button", { name: "Kya scene hai?" }).waitFor();
  await shot("empty");
  await page.getByRole("button", { name: "Kya scene hai?" }).click();
  await list.getByText("Kya scene hai?").waitFor();
  await shot("first");
  await page.getByLabel("Add a photo, document, task or poll").click();
  await shot("tray");
});
if (DESKTOP)
  await step("on a laptop Enter sends, and Shift and Enter does not", async () => {
    await page.keyboard.press("Escape");
    await field.fill("ek");
    await field.press("Shift+Enter");
    await field.pressSequentially("do");
    await field.press("Enter");
    await page.waitForTimeout(500);
    if (messages.at(-1).body !== "ek\ndo") throw new Error(JSON.stringify(messages.at(-1).body));
  });

await browser.close();
console.log(`${ok} ok, ${problems.length} problems`);
for (const p of problems) console.log(` - ${p}`);
process.exit(problems.length ? 1 : 0);
