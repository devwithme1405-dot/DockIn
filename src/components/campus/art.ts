import { skyAt, type Sky } from "@/lib/campus/sky";
import type { StopKind } from "@/lib/campus/day";

/**
 * The drawings, as SVG text.
 *
 * Text and not JSX on purpose: a scene is two hundred little shapes that never
 * change one at a time, and handing the browser one string is far cheaper on a
 * budget phone than React comparing two hundred elements every minute. Only
 * numbers and constants from this file ever go in — nothing a person or the
 * college typed — so there is nothing to escape. Names, rooms and dishes are
 * drawn by React on top.
 *
 * Indoor colours are CSS variables (campus.css), so dark mode costs nothing here.
 */

// ---------- people ----------

export const HAIR = ["short", "curly", "long", "bun", "cap"] as const;
export type Hair = (typeof HAIR)[number] | "chef" | "guard";
export const SKIN = ["#e8b78f", "#cf9366", "#b06f43", "#80502f"] as const;
export const HOODIES = ["#ff7a33", "#2f7fc1", "#2c8a63", "#d9415d", "#33373f"] as const;

export interface Look {
  hair: Hair;
  skin: string;
  shirt: string;
  pants?: string;
}

/** What the profile stores, made safe: anything odd falls back to the default. */
export function lookFrom(p?: { hair?: number; skin?: number; shirt?: number }): Look {
  return { hair: HAIR[p?.hair ?? 0] ?? "short", skin: SKIN[p?.skin ?? 1] ?? SKIN[1], shirt: HOODIES[p?.shirt ?? 0] ?? HOODIES[0], pants: "#2b3a55" };
}

const DARK = "#231b19";

export function headArt(l: Look, blank = false): string {
  const back =
    l.hair === "long"
      ? `<path d="M-13-3C-13-17 13-17 13-3v19c0 5-5 6-7 4H-6c-2 2-7 1-7-4z" fill="${DARK}"/>`
      : l.hair === "bun"
        ? `<circle cy="-18" r="6" fill="${DARK}"/>`
        : "";
  const top =
    l.hair === "curly"
      ? `<g fill="${DARK}"><circle cx="-9" cy="-7" r="5"/><circle cx="-4" cy="-12" r="5.5"/><circle cx="4" cy="-12" r="5.5"/><circle cx="9" cy="-7" r="5"/><circle cy="-9" r="5"/></g>`
      : l.hair === "cap"
        ? `<path d="M-11.500-3C-12-15 12-15 11.500-3z" fill="#e9573f"/><path d="M2-5h16c1 3-3 4-6 4H2z" fill="#c8432e"/>`
        : l.hair === "chef"
          ? `<path d="M-10-5h20v-7H-10z" fill="#fff"/><path d="M-11-11c-7-3-4-13 3-11 2-6 14-6 16 0 7-2 10 8 3 11z" fill="#fff"/><path d="M-10-7h20v2H-10z" fill="#d8dee2"/>`
          : l.hair === "guard"
            ? `<path d="M-12-6c-1-10 25-10 24 0z" fill="#39465a"/><path d="M-11-6h22v3H-11z" fill="#1f2938"/>`
            : `<path d="M-11.500 0C-14-13-6-16 0-16S14-13 11.500 0C10-6 7-8 3-8-2-7-8-9-11.500 0z" fill="${DARK}"/>`;
  const face = blank ? "" : `<circle cx="-4" cy="1" r="1.4" fill="#1d1513"/><circle cx="4" cy="1" r="1.4" fill="#1d1513"/><path d="M-3.500 5q3.500 3.200 7 0" stroke="#1d1513" stroke-width="1.4" fill="none" stroke-linecap="round"/>`;
  return `${back}<path d="M-4 7h8v9h-8z" fill="${l.skin}"/><path d="M-4 9q4 4 8 0v3q-4 3-8 0z" fill="#0002"/><circle cx="-10.500" cy="1" r="2.500" fill="${l.skin}"/><circle cx="10.500" cy="1" r="2.500" fill="${l.skin}"/><ellipse rx="10.500" ry="11.500" fill="${l.skin}"/>${top}${face}`;
}

export type Pose = "stand" | "walk" | "wave" | "sit";

/** A person, feet at 0,0, about 98 tall standing. `noHead` leaves room for a photo. */
export function personArt(l: Look, pose: Pose = "stand", noHead = false): string {
  const sit = pose === "sit";
  const arm = (d: string, x: number, y: number) => `<path d="${d}" stroke="${l.shirt}" stroke-width="7" stroke-linecap="round" fill="none"/><circle cx="${x}" cy="${y}" r="3.600" fill="${l.skin}"/>`;
  const pants = l.pants ?? "#3a3f4a";
  const torso = `<path d="M-13-${sit ? 40 : 58}c0-6 5-8 13-8s13 2 13 8v${sit ? 30 : 26}h-26z" fill="${l.shirt}"/><path d="M5-${sit ? 48 : 66}c5 1 8 3 8 8v${sit ? 30 : 26}H5z" fill="#0000001a"/>`;
  const legs = sit
    ? `<path d="M-23-5c0-8 11-10 23-10s23 2 23 10c0 6-9 6-23 6s-23 0-23-6z" fill="${pants}"/><path d="M-12-6q12 7 24 0" stroke="#0003" stroke-width="2" fill="none"/><ellipse cx="-17" cy="-1" rx="6" ry="3.500" fill="#fff"/><ellipse cx="17" cy="-1" rx="6" ry="3.500" fill="#fff"/>`
    : pose === "walk"
      ? `<path d="M-3-34-10-3M3-34 11-4" stroke="${pants}" stroke-width="9" stroke-linecap="round"/><ellipse cx="-8" cy="-1" rx="6" ry="3" fill="#fff"/><ellipse cx="14" cy="-1" rx="6" ry="3" fill="#fff"/>`
      : `<path d="M-6-34v31M6-34v31" stroke="${pants}" stroke-width="9.500" stroke-linecap="round"/><ellipse cx="-7" cy="-1" rx="6.500" ry="3" fill="#fff"/><ellipse cx="8" cy="-1" rx="6.500" ry="3" fill="#fff"/>`;
  const arms =
    pose === "wave"
      ? arm("M-12-58-18-42", -18, -37) + arm("M12-59 21-74", 23, -78)
      : sit
        ? arm("M-12-41-17-24", -15, -19) + arm("M12-41 17-24", 15, -19)
        : arm("M-12-58-17-42", -17, -37) + arm("M12-58 17-42", 17, -37);
  const bag = pose === "walk" ? `<path d="M-22-60c0-4 4-6 9-6v30c-6 0-9-2-9-6z" fill="#35506e"/>` : "";
  return `<ellipse rx="${sit ? 26 : 16}" ry="4" fill="#0002"/>${bag}${legs}${torso}${arms}${noHead ? "" : `<g transform="translate(0 ${sit ? -64 : -82})">${headArt(l)}</g>`}`;
}
const put = (art: string, x: number, y: number, z: number) => `<g transform="translate(${x} ${y}) scale(${z})">${art}</g>`;

const COOK: Look = { hair: "chef", skin: SKIN[2], shirt: "#fff", pants: "#444" };
const GUARD: Look = { hair: "guard", skin: SKIN[2], shirt: "#8fa3b8", pants: "#39465a" };

// ---------- outdoors ----------

export const tree = (x: number, y: number, z: number, s: Sky) => {
  const c = s.night ? "#12473f" : s.ground === "#74bf5c" ? "#2f8a4e" : "#5f6b2c";
  return `<g transform="translate(${x} ${y}) scale(${z})"><path d="M-3 0h6v-30h-6z" fill="${s.night ? "#2a2a33" : "#7a4a2b"}"/><path d="M0-86c20 0 31 16 29 33S14-22 0-22s-27-13-29-31S-20-86 0-86z" fill="${c}"/><path d="M6-85c17 3 25 17 23 32S14-22 0-22c16-12 21-39 6-63z" fill="#0002"/></g>`;
};

/** The sun on its way over, or the moon and a few stars. */
function orb(t: number, s: Sky, x0 = 40, x1 = 340, base = 190, h = 165): string {
  if (s.night)
    return `<g fill="#fff"><circle cx="300" cy="22" r="1.500"/><circle cx="262" cy="70" r="1.200"/><circle cx="40" cy="96" r="1.300"/><circle cx="226" cy="34" r="1"/><circle cx="120" cy="60" r="1"/></g><path d="M352 26a20 20 0 1 0 17 30 17 17 0 0 1-17-30z" fill="#fdf3d2"/>`;
  const q = Math.max(0, Math.min(1, (t - 380) / 770));
  const x = Math.round(x0 + q * (x1 - x0));
  const y = Math.round(base - Math.sin(q * Math.PI) * h);
  return `<circle cx="${x}" cy="${y}" r="44" fill="#fff" opacity=".28"/><circle cx="${x}" cy="${y}" r="28" fill="${t > 1040 || t < 430 ? "#fff0b0" : "#fff6cf"}"/>`;
}

const hands = (t: number, r: number) =>
  `<g stroke="#15171c" stroke-linecap="round" stroke-width="3"><path d="M0 0v-${r * 0.47}" transform="rotate(${(t % 720) / 2})"/><path d="M0 0v-${r * 0.72}" stroke-width="2" transform="rotate(${(t % 60) * 6})"/></g>`;

export const H_CAMPUS = 300;
/** Today: the main block, its tower clock telling the real time. */
export function campusArt(t: number): string {
  const s = skyAt(t);
  const n = s.night;
  const shade = n ? "#0a1a38" : "#0002";
  const win = n ? "#ffd76a" : t > 1050 || t < 400 ? "#ffe2a0" : "#4c86ad";
  let w = "";
  for (let r = 0; r < 3; r++) for (let c = 0; c < 11; c++) if (c !== 5) w += `<rect x="${41 + c * 28.5}" y="${178 + r * 25}" width="17" height="15" rx="2.5" fill="${n && (r * 7 + c * 5) % 4 === 0 ? "#29456f" : win}"/>`;
  return `${orb(t, s)}<path d="M-60 206c30-22 88-12 144-24s52-20 88-4 54-14 92-6 74-6 186 22v106H-60z" fill="${s.far}" opacity=".55"/><g transform="translate(97 0)"><path d="M168 96h54v170h-54z" fill="${s.wall}"/><path d="M204 96h18v170h-18z" fill="${shade}"/><path d="M160 98l35-30 35 30z" fill="${n ? "#7a3324" : "#d9502a"}"/><path d="M195 68l35 30h-26z" fill="#0002"/><g transform="translate(195 128)"><circle r="18" fill="#fff"/>${hands(t, 18)}</g></g><path d="M24 164h342v102H24z" fill="${s.wall}"/><path d="M24 164h342v6H24z" fill="#fff" opacity="${n ? 0.12 : 0.6}"/><path d="M222 170h144v96H222z" fill="${shade}" opacity=".45"/>${w}<path d="M174 266v-40a21 21 0 0 1 42 0v40z" fill="${n ? "#ffd76a" : "#15344a"}"/><path d="M194 206h2v60h-2z" fill="${s.wall}"/><path d="M-60 262h510v40H-60z" fill="${s.ground}"/><path d="M180 262h30l-1 40h-28z" fill="${s.path}"/>${tree(14, 272, 1, s)}${tree(62, 276, 0.66, s)}${tree(374, 274, 1.08, s)}${tree(322, 277, 0.62, s)}`;
}

// ---------- the day map ----------

function stopArt(kind: StopKind, i: number, night: boolean): string {
  const win = night ? "#ffd76a" : "#cfe9f8";
  switch (kind) {
    case "cup":
      return `<path d="M-21-26h34v16c0 6-4 10-9 10h-16c-5 0-9-4-9-10z" fill="#fff"/><path d="M13-22c12-3 12 13-1 12" stroke="#fff" stroke-width="4" fill="none"/><path d="M-19-26h30v4h-30z" fill="#a8683a"/><path d="M-11-34c-4-5 4-7 0-13M1-34c-4-5 4-7 0-13" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" opacity=".8"/>`;
    case "dome":
      return `<path d="M-26-6C-24-32 24-32 26-6z" fill="#dfe6ea"/><path d="M6-25C18-22 25-15 26-6H12c0-8-2-14-6-19z" fill="#0001"/><circle cy="-28" r="4" fill="#f7a83c"/><path d="M-31-6h62v6h-62z" fill="#aab6bd"/>`;
    case "plate":
      return `<circle cy="-20" r="20" fill="#dfe6ea"/><circle cy="-20" r="14.500" fill="#fff"/><path d="M-9-19a9 9 0 0 1 9-10v10z" fill="#e8b23a"/><path d="M1-29a9 9 0 0 1 8 10H1z" fill="#e0702b"/><path d="M-9-17H9a9 9 0 0 1-18 0z" fill="#6fae52"/>`;
    case "gate":
      return `<path d="M-28 0v-44h10V0zM18 0v-44h10V0z" fill="#e8c9a6"/><path d="M-32-44h64v-9h-64z" fill="#c9502f"/><path d="M-18-16h36v5h-36z" fill="#fff"/><path d="M-12-16h8v5h-8zM4-16h8v5H4z" fill="#e23d2e"/>`;
    case "hostel":
      return `<path d="M-26 0v-28L0-48l26 20V0z" fill="#e9b9a8"/><path d="M8 0v-42l18 14V0z" fill="#0002"/><path d="M-32-26 0-51l32 25-4 4L0-44l-28 22z" fill="#a8452e"/><path d="M-16-20h12v11h-12zM6-20h12v11H6z" fill="${win}"/>`;
    default: {
      const [c, d] = [["#f4d9bd", "#d9603a"], ["#cfe0ee", "#2f6f9f"], ["#f6e2a9", "#c9882a"], ["#d5e8d2", "#3c8a5c"]][i % 4];
      return `<path d="M-25 0v-36h50V0z" fill="${c}"/><path d="M7 0v-36h18V0z" fill="#0002"/><path d="M-29-36h58v-6h-58z" fill="${d}"/><path d="M-19-29h9v8h-9zM-4-29h9v8h-9zM11-29h9v8h-9zM-19-15h9v8h-9zM11-15h9v8h-9z" fill="${win}"/><path d="M-5 0v-14h10V0z" fill="#26394d"/>`;
    }
  }
}

export function mapArt(a: { sky: Sky; height: number; path: string; walked: number; stops: { kind: StopKind; x: number; y: number }[]; start: boolean }): string {
  const { sky: s, height: h } = a;
  const bush = (x: number, y: number, z: number) => `<g transform="translate(${x} ${y}) scale(${z})" fill="${s.groundDark}"><circle cx="-10" r="9"/><circle r="12" cy="-3"/><circle cx="11" r="9"/></g>`;
  let deco = "";
  for (let y = 134, r = 0; y < h - 40; y += 120, r++) {
    deco += `<ellipse cx="${r % 2 ? 330 : 60}" cy="${y}" rx="78" ry="17" fill="${s.groundDark}" opacity=".6"/>${bush(140, y + 5, 0.8)}${tree(r % 2 ? 366 : 22, y + 16, 0.5, s)}${tree(250, y + 2, 0.4, s)}`;
  }
  let blocks = 0;
  return `<path d="M0 0h390v${h}H0z" fill="${s.ground}"/>${deco}${bush(252, 24, 0.8)}<path d="M181-1h28l-3 75h-22z" fill="${s.path}"/><path d="${a.path}" fill="none" stroke="${s.path}" stroke-width="27" stroke-linecap="round"/>${a.start ? `<path d="${a.path}" fill="none" stroke="#ff7a33" stroke-width="7" stroke-linecap="round" stroke-dasharray="${Math.max(0, Math.round(a.walked))} 9999"/>` : ""}${a.stops.map((p) => `<g transform="translate(${p.x} ${p.y - 9})">${stopArt(p.kind, p.kind === "block" ? blocks++ : 0, s.night)}</g>`).join("")}`;
}

// ---------- the auto ----------

export function autoArt(rider = ""): string {
  return `<ellipse cx="52" cy="2" rx="50" ry="4" fill="#0002"/><path d="M6-34C9-56 18-62 38-62h26c15 0 21 12 26 28z" fill="#f7c52b"/><path d="M16-34c2-14 8-20 20-20h6v20zM49-54h14c9 0 13 9 16 20H49z" fill="#d9f0fb"/>${rider}<path d="M3-36h88c9 2 13 10 13 24H3z" fill="#2f8f5b"/><path d="M3-24h100v4H3z" fill="#f7c52b"/><circle cx="101" cy="-26" r="3.500" fill="#fff6cf"/><g fill="#20242b"><circle cx="24" cy="-9" r="10"/><circle cx="84" cy="-9" r="10"/></g><g fill="#aeb6bd"><circle cx="24" cy="-9" r="4"/><circle cx="84" cy="-9" r="4"/></g>`;
}

// ---------- stickers ----------

const STICKERS = [
  `<path d="M16 14h32l-5 40c-1 4-3 5-6 5H27c-3 0-5-1-6-5z" fill="#d98a48"/><path d="M15 12h34l-1 9H16z" fill="#f7dcb4"/><path d="M36 21h11l-4 33c-1 3-2 5-5 5z" fill="#0000001c"/>`,
  `<g transform="translate(1 56) scale(.6)">${autoArt()}</g>`,
  `<path d="M32 4l22 24-22 28L10 28z" fill="#e23f4e"/><path d="M32 4l22 24H32z" fill="#ffc531"/><path d="M32 28h22L32 56z" fill="#2f7fc1"/><path d="M30 54h4l5 8H25z" fill="#ffc531"/>`,
  `<path d="M32 8c4 0 26 36 26 42s-8 8-26 8-26-2-26-8S28 8 32 8z" fill="#e39a37"/><path d="M34 9c6 5 24 36 24 41s-8 8-22 8c10-12 8-34-2-49z" fill="#c67c22"/><path d="M12 48c8 5 32 5 40 0" stroke="#fbd08a" stroke-width="3" fill="none"/>`,
  `<path d="M42 4l8 6-9 14-8-6z" fill="#e23f4e"/><path d="M33 17l10 8-19 32c-3 5-16-4-12-9z" fill="#eec383"/><path d="M38 21l5 4-19 32c-1 2-4 2-7 1z" fill="#c99957"/><circle cx="50" cy="50" r="9" fill="#e23f4e"/>`,
  `<path d="M8 34a24 24 0 0 1 48 0v14H46V34a14 14 0 0 0-28 0v14H8z" fill="#33506e"/><rect x="5" y="34" width="15" height="22" rx="6" fill="#ff7a33"/><rect x="44" y="34" width="15" height="22" rx="6" fill="#ff7a33"/>`,
];
/** Monday to Saturday. */
export const STICKER_NAME = ["chai", "auto", "kite", "samosa", "bat", "headphones"] as const;
export const stickerArt = (i: number) => `<g stroke="#fff" stroke-width="9" stroke-linejoin="round">${STICKERS[i % 6]}</g>${STICKERS[i % 6]}`;

// ---------- indoors ----------

export const H_HALL = 224;
/** The corridor: up to four doors, the open one is the class that is on. */
export function hallArt(t: number, doors: { color: string; open: boolean; past: boolean }[], me: string, at: number): string {
  const list = doors.length ? doors : Array.from({ length: 4 }, () => ({ color: "var(--sc-door-off)", open: false, past: true }));
  return `<path d="M-60-300h510v500H-60z" fill="var(--sc-hall)"/><path d="M-60 126h510v44H-60z" fill="var(--sc-hall-2)"/><path d="M-60 168h510v90H-60z" fill="var(--sc-floor)"/><path d="M-60 168h510v5H-60z" fill="#0002"/><path d="M-60 186h510" stroke="#0001" stroke-width="2"/>${list
    .map((d, i) => {
      const x = 20 + i * 90;
      return `<path d="M${x - 4} 168V58h78v110z" fill="var(--sc-frame)"/><path d="M${x} 168V62h70v106z" fill="${d.open ? "#fff2ae" : d.past ? "var(--sc-door-off)" : d.color}"/>${
        d.open
          ? `<path d="M${x} 168V62l22 10v106z" fill="${d.color}"/><circle cx="${x + 17}" cy="124" r="2.500" fill="#fff"/>`
          : `<path d="M${x + 12} 76h46v32H${x + 12}z" fill="#fff" opacity="${d.past ? 0.35 : 0.3}"/><circle cx="${x + 60}" cy="124" r="3.500" fill="#fff" opacity=".9"/>`
      }`;
    })
    .join("")}${me && at >= 0 ? put(me, 20 + at * 90 + (list[at]?.open ? 74 : 0), 191, 0.78) : ""}<g transform="translate(346 4) scale(.9)"><circle r="21" fill="#26394d"/><circle r="17.500" fill="#fff"/>${hands(t, 17.5)}</g>`;
}

export const H_MESS = 230;
export function messArt(): string {
  const steam = (x: number) => `<path d="M${x} 124c-6-8 6-12 0-20M${x + 12} 122c-6-8 6-12 0-20" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" opacity=".85"/>`;
  const lamp = (x: number, h: number) => `<path d="M${x}-160V${h}" stroke="#7b4a36" stroke-width="2"/><path d="M${x - 22} ${h + 18}c2-24 42-24 44 0z" fill="#e2603c"/><path d="M${x + 6} ${h}c10 2 15 9 16 18h-9c0-8-2-14-7-18z" fill="#0002"/><circle cx="${x}" cy="${h + 20}" r="6" fill="#fff3c0"/>`;
  let tiles = "";
  for (let i = -2; i < 16; i++) for (let r = 0; r < 3; r++) tiles += `<rect x="${i * 28 + 1}" y="${70 + r * 24}" width="26" height="22" rx="2" fill="var(${(i * 3 + r * 5 + 60) % 11 === 0 ? "--sc-tile-2" : "--sc-tile"})"/>`;
  return `<path d="M-60-200h510v440H-60z" fill="var(--sc-mess)"/><path d="M-60 66h510v80H-60z" fill="var(--sc-grout)"/>${tiles}${lamp(222, -40)}${lamp(300, -22)}${lamp(364, -46)}${put(personArt(COOK, "wave"), 304, 172, 1.18)}<path d="M-60 146h510v90H-60z" fill="#1e7f7b"/><path d="M-60 138h510v13H-60z" fill="#d6dfe2"/><path d="M-60 151h510v5H-60z" fill="#0002"/>${(
    [
      [26, "#dd6b2a"],
      [112, "#e9b233"],
      [198, "#fffdf6"],
    ] as const
  )
    .map(([x, c]) => `<ellipse cx="${x + 33}" cy="132" rx="30" ry="9" fill="${c}"/><path d="M${x} 130h66l-5 14H${x + 5}z" fill="#b9c5ca"/><path d="M${x} 129h66v4H${x}z" fill="#eef3f5"/>${steam(x + 24)}`)
    .join("")}`;
}

export const H_DESK = 230;
/** The study desk: one book for each thing still to do. */
export function deskArt(t: number, left: number): string {
  const s = skyAt(t);
  const C = ["#e2603c", "#2f7fc1", "#f2b632", "#2c8a63", "#d9415d", "#4f8fa8", "#e08a3c"];
  const books = Array.from({ length: Math.min(left, 7) }, (_, i) => {
    const w = 112 - ((i * 17) % 26);
    const x = 30 + ((i * 11) % 17);
    const y = 166 - (i + 1) * 17;
    return `<path d="M${x} ${y}h${w}a4 4 0 0 1 4 4v9a4 4 0 0 1-4 4H${x}z" fill="${C[i % 7]}"/><path d="M${x + w - 9} ${y + 3}h11v11h-11z" fill="#fff6e4"/><path d="M${x + 12} ${y}h6v17h-6z" fill="#fff" opacity=".4"/>`;
  }).join("");
  const plant = `<path d="M62 166v-22h40v22z" fill="#e2603c"/><path d="M82 144c-2-30-26-30-30-22 6 12 18 14 30 22zM82 144c2-36 26-36 32-26-6 14-20 16-32 26zM82 144c-8-26 0-44 4-46 6 12 6 30-4 46z" fill="#2c8a63"/>`;
  return `<defs><linearGradient id="desk-sky" x2="0" y2="1"><stop stop-color="${s.top}"/><stop offset="1" stop-color="${s.low}"/></linearGradient></defs><path d="M-60-200h510v440H-60z" fill="var(--sc-desk)"/><path d="M238-40h124v128H238z" fill="var(--sc-frame)"/><path d="M246-32h108v112H246z" fill="url(#desk-sky)"/><svg x="246" y="-32" width="108" height="112" viewBox="150 0 240 249">${orb(t, s, 200, 340, 170, 120)}<path d="M150 200c50-30 90-10 130-20s80-10 110 10v60H150z" fill="${s.ground}"/></svg><path d="M298-32h4V80h-4zM246 22h108v4H246z" fill="var(--sc-frame)"/><path d="M230 86h140v9H230z" fill="var(--sc-frame)"/><path d="M-60 174h510v60H-60z" fill="#d99b5e"/><path d="M-60 166h510v13H-60z" fill="#ecb67c"/><path d="M-60 179h510v5H-60z" fill="#0002"/>${left ? books : plant}<path d="M178 118h84v46h-84z" fill="#3b424d"/><path d="M183 123h74v36h-74z" fill="#eaf4fb"/><path d="M190 131h34M190 139h50M190 147h26" stroke="#9db7c9" stroke-width="4" stroke-linecap="round"/><path d="M166 164h108v4H166z" fill="#aab3ba"/><path d="M300 166h44v-5h-44z" fill="#c9482f"/><path d="M322 162v-34l24-26" stroke="#c9482f" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M330 90l28 22c-10 14-30 12-38 2-5-7 1-19 10-24z" fill="#e2603c"/>${s.night ? `<path d="M320 116l-42 48h84l-14-46z" fill="#fff2b0" opacity=".4"/>` : ""}<path d="M282 146h16v18c0 2-2 3-4 3h-8c-2 0-4-1-4-3z" fill="#fff"/>`;
}

export const H_LAWN = 330;
/** The lawn and (unless `block` is off) the building behind it. People are placed on top by React. */
export function lawnArt(t: number, block = true): string {
  const s = skyAt(t);
  const win = (x: number) => `<rect x="${x}" y="54" width="42" height="46" rx="7" fill="${s.night ? "#3a4a5c" : "#bfe0f2"}" stroke="#fff" stroke-width="4"/>`;
  return `${orb(t, s, 60, 330, 60, 60)}<path d="M-60 146c40-22 130-14 180-24s90-12 140 0 90 2 190 10v60H-60z" fill="${s.far}" opacity=".5"/>${block ? `<path d="M14 36h216v150H14z" fill="${s.wall}"/><path d="M8 30h228v10H8z" fill="#c9502f"/><path d="M158 40h72v146h-72z" fill="#0000000f"/>${[25, 75, 125, 175].map(win).join("")}` : ""}<path d="M-60 184c130-20 380-20 510 0v300H-60z" fill="${s.ground}"/>${tree(318, 212, 2.05, s)}${tree(374, 204, 0.9, s)}<ellipse cx="196" cy="280" rx="180" ry="34" fill="${s.groundDark}" opacity=".55"/>`;
}

export const H_GATE = 180;
/** The main gate. `open`: the pass is through, the arm is up and you are off. */
export function gateArt(t: number, open: boolean, me: Look): string {
  const s = skyAt(t);
  const n = s.night;
  return `${orb(t, s, 60, 330, 20, 60)}<path d="M232 100V46h24v54zM262 100V22h28v78zM296 100V56h20v44zM322 100V2h26v98zM354 100V40h96v60zM-60 100V60h40v40z" fill="${s.far}" opacity=".7"/><path d="M-60 86h510v96H-60z" fill="${s.ground}"/>${tree(22, 100, 0.92, s)}${tree(66, 98, 0.6, s)}<path d="M-60 70h180v34H-60z" fill="${s.wall}"/><path d="M-60 66h180v7H-60z" fill="#c9502f"/><path d="M-60 104h510v52H-60z" fill="${n ? "#39424f" : "#7f8893"}"/><path d="M-50 129h500" stroke="#fff" stroke-width="4" stroke-dasharray="34 24" opacity=".85"/><path d="M122 106V2h20v104zM236 106V2h20v104z" fill="${s.wall}"/><path d="M136 106V2h6v104zM250 106V2h6v104z" fill="#0002"/><path d="M112 2h154v-26H112z" fill="#c9502f"/><path d="M112-24h154v5H112z" fill="#fff" opacity=".35"/><text x="189" y="-5" font-size="15" font-weight="700" fill="#fff" text-anchor="middle" letter-spacing=".5">MAIN GATE</text>${put(personArt(GUARD, open ? "wave" : "stand"), 164, 110, 0.72)}<path d="M196 124V90h11v34z" fill="#26394d"/><g transform="translate(202 96)"><g class="cp-arm" style="transform:rotate(${open ? -72 : 0}deg)"><path d="M0-4h84v8H0z" fill="#fff"/><path d="M8-4h13v8H8zM34-4h13v8H34zM60-4h13v8H60z" fill="#e23d2e"/></g></g>${
    open
      ? `<g class="cp-ride"><g transform="translate(268 146) scale(.98)">${autoArt(`<g transform="translate(30 -38) scale(.82)">${headArt(me)}</g>`)}</g></g>`
      : put(personArt(me, "walk"), 88, 142, 0.86) + put(autoArt(), 276, 146, 0.98)
  }`;
}

export const H_ROOM = 400;
export function roomArt(t: number): string {
  const n = skyAt(t).night;
  const X = [24, 72, 120, 168, 222, 270, 318, 366];
  const Y = [36, 48, 36, 38, 48, 34, 36, 42];
  return `<path d="M-60-120h510v530H-60z" fill="var(--sc-room)"/><path d="M-60 6c60 34 120 74 190 48s90 30 130 6 90 24 190-6" stroke="#8a5145" stroke-width="2.500" fill="none"/>${X.map((x, i) => `<circle cx="${x}" cy="${Y[i] + 20}" r="6" fill="${n ? "#fff0a8" : ["#ffc531", "#fff", "#ff8a5c", "#fff"][i % 4]}"/>`).join("")}<g transform="rotate(-4 50 130)"><path d="M14 80h70v92H14z" fill="#1e7f7b"/><circle cx="49" cy="116" r="20" fill="#ffc531"/><path d="M14 150c20-18 44-14 70-4v26H14z" fill="#0f5a58"/></g><g transform="rotate(5 340 120)"><path d="M308 72h66v84h-66z" fill="#fff"/><path d="M314 78h54v58h-54z" fill="#2f7fc1"/><path d="M322 136v-28l19-14 19 14v28z" fill="#fff" opacity=".85"/></g><path d="M312 206h62v8h-62z" fill="#b9713f"/><path d="M320 206v-24h9v24zM331 206v-29h8v29z" fill="#e2603c"/><path d="M341 206v-22h10v22z" fill="#2c8a63"/><path d="M356 206v-10h12v10z" fill="#fff"/><path d="M362 196c-8-8-6-16 0-20 6 4 8 12 0 20z" fill="#2c8a63"/><path d="M-60 338h510v72H-60z" fill="#e0a08f"/><path d="M-60 306h510v58H-60z" fill="var(--sc-sheet)"/><path d="M-60 326h510v44H-60z" fill="#2f7fc1"/><path d="M-60 326h510v9H-60z" fill="#fff" opacity=".35"/><rect x="8" y="282" width="92" height="40" rx="16" fill="#fff4ea"/><rect x="8" y="302" width="92" height="20" rx="10" fill="#0001"/>`;
}

// ---------- food ----------

/** A bowl that looks like what is in it, as far as the name tells. */
export function dishArt(name: string): string {
  const k = name.toLowerCase();
  const has = (r: RegExp) => r.test(k);
  const spots = (c: string, L: number[][], r = 2) => `<g fill="${c}">${L.map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="${r}"/>`).join("")}</g>`;
  const L = [[22, 24], [36, 20], [44, 32], [28, 38], [40, 44], [20, 34], [32, 29]];
  const bowl = (c: string, x = "") => `<circle cx="32" cy="32" r="30" fill="#a9b5bc"/><circle cx="32" cy="30.500" r="28.500" fill="#f4f7f8"/><circle cx="32" cy="32" r="24" fill="${c}"/>${x}`;
  const flat = (a: string, b: string, c: string) => `<circle cx="32" cy="35" r="27" fill="${a}"/><circle cx="32" cy="31" r="27" fill="${b}"/>${spots(c, L, 3)}`;
  const green = (n: number) => spots("#4d9a45", [[26, 30], [38, 36], [22, 40], [42, 24]].slice(0, n), 2.4);
  if (has(/roti|chapati|phulka|naan|kulcha|parat|puri|poori|bhatur|thepla/)) return flat("#c4935a", "#ecc68e", "#b67c40");
  if (has(/dosa|uttapam|cheela|chilla|omel/)) return flat("#c98a3c", "#f1c26a", "#d99a3f");
  if (has(/paneer|tofu/)) return bowl("#dd6b2a", `<g fill="#fff3d9"><rect x="19" y="21" width="11" height="10" rx="2" transform="rotate(-14 24 26)"/><rect x="34" y="24" width="11" height="10" rx="2" transform="rotate(12 39 29)"/><rect x="24" y="37" width="11" height="10" rx="2"/></g>${green(2)}`);
  if (has(/\begg|\banda/)) return bowl("#e8eef0", `<ellipse cx="24" cy="30" rx="10" ry="13" fill="#fff"/><circle cx="24" cy="32" r="5.500" fill="#f5b52e"/><ellipse cx="41" cy="35" rx="10" ry="13" fill="#fff"/><circle cx="41" cy="37" r="5.500" fill="#f5b52e"/>`);
  if (has(/rice|chawal|pulao|pulav|biry|khichdi/)) return bowl(has(/biry|pulao|pulav|khichdi|lemon|jeera/) ? "#f7dd8f" : "#fffdf6", `<g stroke="#d3c7ab" stroke-width="2.200" stroke-linecap="round">${L.map((p, i) => `<path d="M${p[0]} ${p[1]}l${i % 2 ? 4 : -3} 2.500"/>`).join("")}</g>${has(/onion|veg|biry|pulao/) ? green(3) : ""}`);
  if (has(/chicken|mutton|fish|kofta|keema/)) return bowl("#b9481f", `<g fill="#7d2f14"><ellipse cx="25" cy="28" rx="8" ry="6"/><ellipse cx="40" cy="36" rx="8" ry="6"/><ellipse cx="28" cy="42" rx="6" ry="5"/></g>${green(2)}`);
  if (has(/rajma|chole|chana m|chhole|lobia/)) return bowl("#9c3f22", spots("#d3734a", L, 3.4));
  if (has(/dal|sambar|sambhar|kadhi|rasam/)) return bowl("#e9b233", spots("#c98a1c", L) + green(2));
  if (has(/\btea\b|chai|coffee|milk|bournvita|lassi|juice|buttermilk|chaas/)) return bowl(has(/milk|lassi|chaas/) ? "#fbf6ea" : has(/juice/) ? "#f5a03a" : "#b9743f", `<path d="M20 26q12-8 24 0" stroke="#fff" stroke-opacity=".45" stroke-width="3" fill="none" stroke-linecap="round"/>`);
  if (has(/curd|raita|dahi/)) return bowl("#fdfcf7", green(3) + spots("#e8a7a0", [[34, 24], [28, 44]], 2));
  if (has(/salad|kachumber|sprout/)) return bowl("#9fcf72", spots("#e23f4e", [[24, 28], [40, 38]], 4) + spots("#fff", [[36, 24], [26, 42]], 3));
  if (has(/jamun|halwa|kheer|sweet|ladd|jalebi|cake|custard|ice cream|seviy/)) return bowl(has(/kheer|custard|ice|seviy/) ? "#fbefd0" : "#f0c680", spots("#8a4220", [[25, 28], [39, 29], [32, 41]], 6));
  if (has(/fruit|banana|apple|papaya|melon/)) return bowl("#ffe7a3", spots("#f08a3c", [[25, 27], [40, 40]], 6) + spots("#7dbb4d", [[40, 26], [25, 41]], 5));
  if (has(/poha|upma|noodle|chow|pasta|maggi|macaroni/)) return bowl("#f3cd48", green(4) + spots("#d9502a", [[42, 38], [28, 34]]));
  if (has(/idli|vada|pakod|cutlet|samosa|tikki|kachori|bread|toast|sandwich|burger|pav/)) return bowl("#f6efe0", `<g fill="${has(/idli/) ? "#fff" : "#d99a48"}"><circle cx="24" cy="28" r="9"/><circle cx="41" cy="30" r="9"/><circle cx="32" cy="43" r="9"/></g>`);
  if (has(/gobhi|gobi|aloo|potato|cauli/)) return bowl("#e0b04a", `<g fill="#fff3d0"><circle cx="24" cy="26" r="6"/><circle cx="31" cy="24" r="5"/><circle cx="40" cy="36" r="6"/><circle cx="33" cy="40" r="5"/></g>${green(3)}`);
  if (has(/palak|bhindi|beans|matar|methi|lauki|capsicum|sabji|sabzi|veg/)) return bowl("#7fa948", spots("#5d8a2f", L, 3) + spots("#f0d9a0", [[34, 34]], 3));
  if (has(/chutney|pickle|achar|papad|sauce/)) return bowl("#7dab4c", spots("#d9502a", L.slice(0, 4), 2.4));
  return bowl("#e7cf9b", spots("#fff6dd", L, 2.8) + spots("#d9502a", [[28, 28], [40, 38]]));
}
