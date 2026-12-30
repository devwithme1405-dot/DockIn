/**
 * The home-screen widgets of the new look, drawn without Android: the real
 * CampusWidgets.java runs on a real summary, and its layouts are laid out in
 * Chrome. Close to the phone, not the phone: it uses Roboto and flexbox.
 *
 *   node scripts/campus-check.mjs                      # writes <scene>-widgets.json
 *   node scripts/widget-preview.mjs /tmp/dockin-campus/mid-widgets.json 2026-11-17T13:05 out.png [dark]
 */
import { chromium } from "playwright";
import sharp from "sharp";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const [file, now, out, theme] = process.argv.slice(2);
const SIZES = (process.env.SIZES ?? "snap:165x185,map:165x185,snap:340x185,map:340x185,attendance:340x185,next:340x185,snap:250x95,map:340x95,attendance:165x95,attendance:165x185,next:250x185,pass:165x185,today:340x185,tasks:340x185,mess:340x185,friends:340x185,attendance:165x260,today:340x290,friends:340x250,mess:165x185,next:165x120,today:165x185,attendance:250x95,mess:340x95,tasks:165x120").split(",");
const here = fileURLToPath(new URL(".", import.meta.url));
const dir = mkdtempSync(join(tmpdir(), "widgets-"));
const src = join(dir, "src");
// The stubs, the ones that really work over them, then the app. The clock is the one asked for.
cpSync(join(here, "android-stubs"), src, { recursive: true });
cpSync(join(here, "widget-preview/stubs"), src, { recursive: true });
cpSync(join(here, "../android/app/src/main/java"), src, { recursive: true });
const pkg = join(src, "com/dockin/student");
for (const f of ["Widgets.java", "CampusWidgets.java"])
  writeFileSync(join(pkg, f), readFileSync(join(pkg, f), "utf8").replaceAll("Calendar.getInstance()", "WidgetClock.now()").replaceAll("System.currentTimeMillis()", "WidgetClock.now().getTimeInMillis()"));
const [Y, M, D, h, m] = now.split(/\D/).map(Number);
writeFileSync(join(pkg, "WidgetClock.java"), `package com.dockin.student; class WidgetClock { static java.util.Calendar now() { java.util.Calendar k = java.util.Calendar.getInstance(); k.clear(); k.set(${Y}, ${M - 1}, ${D}, ${h}, ${m}); return k; } }`);
const summary = JSON.parse(readFileSync(file, "utf8"));
if (theme) summary.theme = theme;
writeFileSync(join(dir, "summary.json"), JSON.stringify(summary));
// The pictures the widgets use, as PNG: Java cannot read webp.
const pub = join(here, "../public");
for (const f of readdirSync(pub).filter((x) => /^(cp-(i|home|room|crew)|campus-map).*\.webp$/.test(x))) await sharp(join(pub, f)).png().toFile(join(dir, f.replace(".webp", ".png")));
execFileSync("javac", ["-nowarn", "-encoding", "UTF-8", "-d", join(dir, "out"), "-sourcepath", src, join(pkg, "WidgetPreview.java")], { stdio: ["ignore", "ignore", "pipe"] });
const views = JSON.parse(execFileSync("java", ["-Djava.awt.headless=true", "-cp", join(dir, "out"), "com.dockin.student.WidgetPreview", join(dir, "summary.json"), ...SIZES], { maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "inherit"] }).toString());

const res = join(here, "../android/app/src/main/res");
const read = (d) => Object.fromEntries(readdirSync(join(res, d)).filter((f) => f.startsWith("cw_")).map((f) => [f.replace(".xml", ""), readFileSync(join(res, d, f), "utf8")]));
const browser = await chromium.launch(process.env.CHROME && existsSync(process.env.CHROME) ? { executablePath: process.env.CHROME } : {});
const page = await browser.newPage({ viewport: { width: 1130, height: 800 }, deviceScaleFactor: 1.6 });
await page.setContent(`<style>*{box-sizing:border-box;margin:0}body{font-family:Roboto,sans-serif;background:linear-gradient(120deg,#7d92a8,#b9a99a);padding:16px;display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start}</style>`);
const cut = await page.evaluate(
  ({ views, layouts, drawables }) => {
    const css = (n) => `#${(n >>> 0).toString(16).padStart(8, "0").replace(/^(..)(.{6})$/, "$2$1")}`;
    const px = (v) => (v ? parseFloat(v) : 0);
    const bad = [];
    const build = (view) => {
      const ids = {};
      const make = (x, across, inFrame) => {
        const a = (n) => x.getAttribute(`android:${n}`);
        const e = document.createElement("div");
        const s = e.style;
        const id = a("id")?.split("/")[1];
        if (id && !ids[id]) ids[id] = e;
        e.dataset.tag = x.tagName;
        e.dataset.id = id ?? "";
        const dim = (v, main) => (v === "match_parent" ? "100%" : v === "wrap_content" ? "auto" : `${px(v)}px${main ? "" : ""}`);
        s.width = dim(a("layout_width"));
        s.height = dim(a("layout_height"));
        s.flexShrink = "0";
        if (a("layout_weight")) Object.assign(s, { flex: "1 1 0", minWidth: "0", minHeight: "0", [across ? "width" : "height"]: "auto" });
        s.minWidth = a("minWidth") ? `${px(a("minWidth"))}px` : s.minWidth;
        s.marginTop = `${px(a("layout_marginTop"))}px`;
        s.marginLeft = `${px(a("layout_marginStart"))}px`;
        const p = px(a("padding"));
        s.padding = [a("paddingTop"), a("paddingRight"), a("paddingBottom"), a("paddingLeft")].map((v) => `${v ? px(v) : p}px`).join(" ");
        const shape = (name) => {
          const d = new DOMParser().parseFromString(drawables[name.split("/")[1]], "text/xml");
          s.background = d.querySelector("solid").getAttribute("android:color");
          s.borderRadius = d.querySelector("corners").getAttribute("android:radius").replace("dp", "px");
        };
        if (inFrame) Object.assign(s, { position: "absolute", inset: "0" });
        if (a("background")) shape(a("background"));
        const kids = [...x.children];
        if (x.tagName === "FrameLayout") s.position = "relative";
        if (x.tagName === "LinearLayout") {
          const row = a("orientation") === "horizontal";
          Object.assign(s, { display: "flex", flexDirection: row ? "row" : "column", justifyContent: a("gravity") === "bottom" ? "flex-end" : "flex-start", alignItems: a("gravity")?.startsWith("center") ? "center" : row ? "flex-start" : "stretch" });
          for (const k of kids) e.append(make(k, row));
        } else for (const k of kids) e.append(make(k, false, true));
        if (x.tagName === "ImageView" && a("src")) shape(a("src"));
        if (x.tagName === "ImageView") e.dataset.fit = a("scaleType");
        if (x.tagName === "TextView") {
          const t = document.createElement("span");
          e.append(t);
          Object.assign(s, { fontSize: `${px(a("textSize"))}px`, fontWeight: a("textStyle") === "bold" ? 700 : 400, lineHeight: `calc(1.172em + ${px(a("lineSpacingExtra"))}px)`, color: a("textColor") ?? "#888", overflow: "hidden", textAlign: a("gravity") === "center" ? "center" : "left" });
          Object.assign(t.style, { display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: a("maxLines") ?? "99", overflow: "hidden", overflowWrap: "anywhere" });
          if (a("gravity") === "bottom") Object.assign(s, { display: "flex", alignItems: "flex-end" });
        }
        return e;
      };
      const root = make(new DOMParser().parseFromString(layouts[view.layout], "text/xml").documentElement, false);
      for (const [op, id, v] of view.ops) {
        const e = ids[id];
        if (!e) {
          bad.push(`${view.layout} has no ${id}`);
          continue;
        }
        if (op === "text") e.firstChild.textContent = v;
        else if (op === "color") e.style.color = css(v);
        else if (op === "size") e.style.fontSize = `${v}px`;
        else if (op === "setMaxLines") e.firstChild.style.WebkitLineClamp = v;
        else if (op === "setColorFilter") e.style.background = css(v);
        else if (op === "show") {
          if (v === 8) e.style.setProperty("display", "none", "important");
          else e.style.display = e.dataset.tag === "LinearLayout" ? "flex" : e.dataset.id === "w_then" ? "flex" : "block";
        } else if (op === "pad") e.style.padding = v.split(";")[1];
        else if (op === "clear") e.replaceChildren();
        else if (op === "add") e.append(build(v).root);
        else if (op === "img") {
          const i = new Image();
          i.src = v;
          Object.assign(i.style, { width: "100%", height: "100%", objectFit: e.dataset.fit === "fitXY" ? "fill" : "contain", display: "block" });
          if (e.dataset.id === "w_bg") e.style.background = "none";
          if (e.dataset.id === "w_qr" && !/px/.test(e.style.width)) Object.assign(e.style, { width: "auto", aspectRatio: "1", maxWidth: "100%" });
          e.replaceChildren(i);
        } else bad.push(`unknown ${op}`);
      }
      return { root };
    };
    for (const w of views) {
      const { root } = build(w.view);
      Object.assign(root.style, { width: `${w.w}px`, height: `${w.h}px`, overflow: "hidden", borderRadius: "24px" });
      document.body.append(root);
      const r = root.getBoundingClientRect();
      const inner = root.children[1];
      const last = [...inner.querySelectorAll("*")].filter((e) => e.offsetParent && e.getBoundingClientRect().height).reduce((b, e) => Math.max(b, e.getBoundingClientRect().bottom), 0);
      if (last > r.bottom - 6) bad.push(`${w.name} ${w.w}x${w.h}: ${Math.round(last - r.bottom)}px past the bottom edge`);
    }
    return bad;
  },
  { views, layouts: read("layout"), drawables: read("drawable") },
);
await page.waitForTimeout(300);
await page.screenshot({ path: out, fullPage: true });
// EACH=dir: every one on its own as well, on nothing, for the phone's widget list.
if (process.env.EACH) {
  await page.addStyleTag({ content: "body{background:none!important}" });
  const all = await page.locator("body > div").all();
  for (const [i, e] of all.entries()) writeFileSync(join(process.env.EACH, `cwp_${views[i].name}.webp`), await sharp(await e.screenshot({ omitBackground: true })).webp({ quality: 86 }).toBuffer());
}
await browser.close();
rmSync(dir, { recursive: true });
console.log(cut.length ? cut.join("\n") : "every widget fits");
