/**
 * Draws public/start/*.png from the app's own launch cover (BrandHold), one per
 * iPhone size in src/lib/startImages.ts, and the home-screen icon from the mark. Needs `npm start` running.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import sharp from "sharp"; // comes with Next

const BASE = process.env.BASE ?? "http://localhost:3000";
const list = [...readFileSync(new URL("../src/lib/startImages.ts", import.meta.url), "utf8").matchAll(/\[(\d+), (\d+), (\d)\]/g)].map((m) => m.slice(1).map(Number));
const out = new URL("../public/start/", import.meta.url);
mkdirSync(out, { recursive: true });

// Without scripts the page stays on its cover, dressed here as an iPhone's (app/campus.css); the app is drawn at 0.9 on iPhones.
const STYLE = ".brand-hold>*{transform:scale(0.9)}";
const cover = (await (await fetch(BASE)).text())
  .replace(/<script[\s\S]*?<\/script>/g, "")
  .replace("<html ", '<html data-ui="campus" ')
  .replace(/(<html [^>]*class=")|<html /, (all, cls) => (cls ? `${cls}ios ` : '<html class="ios" '))
  .replace(/<head>/, `<head><base href="${BASE}/">`)
  .replace("</head>", `<style>${STYLE}</style></head>`);

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
for (const [width, height, deviceScaleFactor] of list) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor });
  await page.setContent(cover, { waitUntil: "load" });
  const name = `${width * deviceScaleFactor}x${height * deviceScaleFactor}.png`;
  const small = await sharp(await page.screenshot()).png({ palette: true, colours: 128, dither: 0.6, compressionLevel: 9 }).toBuffer();
  writeFileSync(new URL(name, out), small);
  console.log(name, `${Math.round(small.length / 1024)} KB`);
  await page.close();
}
await browser.close();

// The icon on an iPhone's home screen: square, iOS rounds it.
const mark = readFileSync(new URL("../src/components/campus/Mark.tsx", import.meta.url), "utf8").match(/const ART = `([^`]+)`/)[1];
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#17998b"/><stop offset="1" stop-color="#0a4f49"/></linearGradient></defs><rect width="108" height="108" fill="url(#g)"/><svg width="108" height="108" viewBox="18 18 72 72">${mark}</svg></svg>`;
await sharp(Buffer.from(icon), { density: 300 }).resize(180, 180).png({ compressionLevel: 9 }).toFile(new URL("../public/apple-icon.png", import.meta.url).pathname);
