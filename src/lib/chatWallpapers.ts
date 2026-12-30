"use client";

import { isCampus } from "@/lib/campus/flag";
import { type ChatLook, hexA } from "@/lib/chatLookTypes";
import type { Wallpaper } from "@/lib/chatLookTypes";
import type { Palette } from "@/lib/chatPalettes";

export const WALLPAPERS: { id: Wallpaper; name: string }[] = [
  { id: "doodles", name: "Doodles" },
  { id: "dots", name: "Dots" },
  { id: "grid", name: "Notebook" },
  { id: "waves", name: "Waves" },
  { id: "stripes", name: "Lines" },
  { id: "circles", name: "Bubbles" },
  { id: "gradient", name: "Gradient" },
  { id: "photo", name: "My photo" },
  { id: "plain", name: "Plain" },
];

// Small study doodles: book, pencil, coffee, star, bulb, paper plane, heart, music note.
const DOODLES = `
<path d="M14 22h22v26H14zM25 22v26M14 22c4-3 7-3 11 0 4-3 7-3 11 0"/>
<path d="M70 14l14 14-24 24-8 2 2-8zM66 18l14 14"/>
<path d="M118 20h20v14a10 10 0 0 1-20 0zM138 24h4a4 4 0 0 1 0 8h-4M122 12c0-3 3-3 3-6M130 12c0-3 3-3 3-6"/>
<path d="M30 92l4 9 10 1-8 6 3 10-9-6-9 6 3-10-8-6 10-1z"/>
<path d="M88 84a12 12 0 1 1 14 12v6h-8v-6a12 12 0 0 1-6-12zM92 108h8"/>
<path d="M126 92l32-12-12 30-6-10zM140 100l18-20"/>
<path d="M30 150c-6-6-12-2-12 4 0 7 12 13 12 13s12-6 12-13c0-6-6-10-12-4z"/>
<path d="M86 162v-22l16-4v20M86 162a4 4 0 1 1-4-4M102 156a4 4 0 1 1-4-4"/>
<circle cx="140" cy="150" r="9"/><path d="M136 150h8M140 146v8"/>
<path d="M60 64h8M64 60v8M112 62l4 4M116 62l-4 4M10 72h6M44 132l6 2M118 128h6"/>`;

// The same sheet for the campus look: college block, auto, kite, chai glass, samosa, bat and ball, tray.
const CAMPUS_DOODLES = `
<path d="M12 50V26h34v24zM8 26l21-13 21 13M26 50V38h7v12M18 32h4M36 32h4"/>
<path d="M78 46c1-16 7-20 20-20h12c7 0 10 7 13 15v5zM92 26v15h-13M100 26v15h14"/><circle cx="88" cy="47" r="4"/><circle cx="115" cy="47" r="4"/>
<path d="M146 14l13 16-13 18-11-18zM146 14v34M135 30h24M146 48c-6 5 4 8-2 13"/>
<path d="M16 88h22l-4 27H20zM18 97h18M23 82c-3-4 3-6 0-10M31 82c-3-4 3-6 0-10"/>
<path d="M72 114c4-15 11-25 17-30 7 5 14 15 18 30-9 6-26 6-35 0zM80 108c6 3 12 3 18 0"/>
<path d="M134 112l20-26 6 5-20 26zM156 84l6-8"/><circle cx="130" cy="98" r="4"/>
<circle cx="29" cy="149" r="15"/><path d="M29 134v30M29 149h15"/>
<path d="M78 142h28v18H78zM78 148h28M84 154h8M92 142v-5"/>
<path d="M134 158v-14l10-6 10 6v14zM140 158v-8h8v8"/>
<path d="M60 66h7M63.500 62.500v7M120 128l3 3M123 128l-3 3M6 128h5"/>`;

function svgUrl(body: string, size: number, color: string, alpha: number): string {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}' viewBox='0 0 ${size} ${size}' fill='none' stroke='${color}' stroke-opacity='${alpha}' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'>${body}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg.replace(/\s+/g, " "))}")`;
}

const WAVES = `<path d="M0 30c25-14 50 14 75 0s50-14 75 0M0 80c25-14 50 14 75 0s50-14 75 0M0 130c25-14 50 14 75 0s50-14 75 0"/>`;
const CIRCLES = `<circle cx="30" cy="30" r="18"/><circle cx="110" cy="40" r="10"/><circle cx="70" cy="100" r="24"/><circle cx="135" cy="125" r="14"/><circle cx="20" cy="135" r="8"/>`;

export function wallpaperOf(look: ChatLook, p: Palette, picture: string | null): { image: string; size: string } {
  const a = p.wallAlpha * look.pattern;
  switch (look.wallpaper) {
    case "plain":
      return { image: "none", size: "auto" };
    case "dots":
      return { image: `radial-gradient(${hexA(p.wall, a * 1.6)} 1.4px, transparent 1.6px)`, size: "18px 18px" };
    case "grid":
      return {
        image: `linear-gradient(${hexA(p.wall, a)} 1px, transparent 1px), linear-gradient(90deg, ${hexA(p.wall, a)} 1px, transparent 1px)`,
        size: "22px 22px",
      };
    case "stripes":
      return { image: `repeating-linear-gradient(135deg, ${hexA(p.wall, a * 0.9)} 0 1.5px, transparent 1.5px 16px)`, size: "auto" };
    case "waves":
      return { image: svgUrl(WAVES, 150, p.wall, a * 2.2), size: "150px 150px" };
    case "circles":
      return { image: svgUrl(CIRCLES, 160, p.wall, a * 2), size: "160px 160px" };
    case "gradient":
      return {
        image: `radial-gradient(120% 80% at 0% 0%, ${hexA(p.accent, 0.22 * look.pattern)}, transparent 60%), radial-gradient(120% 80% at 100% 100%, ${hexA(p.tick, 0.2 * look.pattern)}, transparent 60%)`,
        size: "auto",
      };
    case "photo":
      if (!picture) return { image: "none", size: "auto" };
      return { image: `linear-gradient(rgb(0 0 0 / ${look.dim}), rgb(0 0 0 / ${look.dim})), url("${picture}")`, size: "cover" };
    default:
      return { image: svgUrl(isCampus() ? CAMPUS_DOODLES : DOODLES, 170, p.wall, a * 1.7), size: "170px 170px" };
  }
}
