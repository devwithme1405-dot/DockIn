/**
 * Draws public/start/*.png from the app's own launch cover (BrandHold), one per
 * iPhone size in src/lib/startImages.ts. Needs `npm start` running.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import sharp from "sharp"; // comes with Next

const BASE = process.env.BASE ?? "http://localhost:3000";
const list = [...readFileSync(new URL("../src/lib/startImages.ts", import.meta.url), "utf8").matchAll(/\[(\d+), (\d+), (\d)\]/g)].map((m) => m.slice(1).map(Number));
const out = new URL("../public/start/", import.meta.url);
mkdirSync(out, { recursive: true });

// Without scripts the page stays on its cover. The leather's grain (the browns below are its average) would make a picture of
// megabytes and cannot be seen here; and the app is drawn at 0.9 on iPhones.
const STYLE = ".brand-hold{background-image:radial-gradient(120% 75% at 50% 32%,#945521 0%,#7c4118 55%,#66340c 100%)!important}.brand-hold>*{transform:scale(0.9)}";
const cover = (await (await fetch(BASE)).text())
  .replace(/<script[\s\S]*?<\/script>/g, "")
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
