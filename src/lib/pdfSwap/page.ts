import type { FontInfo } from "@/lib/pdfSwap/fonts";
import { operations, type Tok } from "@/lib/pdfSwap/tokens";

// ---------------------------------------------------------------------------
// Page model

export type Mat = [number, number, number, number, number, number];
const ID: Mat = [1, 0, 0, 1, 0, 0];
const mul = (m: Mat, n: Mat): Mat => [
  m[0] * n[0] + m[1] * n[2],
  m[0] * n[1] + m[1] * n[3],
  m[2] * n[0] + m[3] * n[2],
  m[2] * n[1] + m[3] * n[3],
  m[4] * n[0] + m[5] * n[2] + n[4],
  m[4] * n[1] + m[5] * n[3] + n[5],
];
export const apply = (m: Mat, x: number, y: number) => ({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] });

export interface Glyph {
  ch: string;
  /** Which string token (by index into `strings`), and the code's position in it. */
  str: number;
  code: number;
  /** Text-space advance (already scaled by size, Tc, Tw, Tz). */
  adv: number;
  /** Text matrix × CTM at the glyph's origin. */
  m: Mat;
  size: number;
  hscale: number;
  rise: number;
  font: string;
  color: [number, number, number];
  render: number;
  /**
   * False when text in a font we can't measure came earlier on this line
   * without a fresh position since: this glyph's place is then a guess, and a
   * name is never written at a guessed place.
   */
  sure: boolean;
}

export interface StrTok {
  tok: Tok & { t: "str" };
  font: FontInfo;
  /** How the string is shown: inside a TJ array, or by Tj / ' / ". */
  how: "TJ" | "Tj" | "'" | '"';
  op: { s: number; e: number; args: Tok[] };
  size: number;
  hscale: number;
  /** Per-code removal plan. */
  remove: Set<number>;
  /** Extra spacing after a removed run (keyed by its last code), so the rest of the line makes room. */
  extra: Map<number, number>;
  /** Positioned by Td, Tm, T-star or BT right before it (not continuing earlier text). */
  fresh: boolean;
  /** Index of its first glyph in the page's glyph list. */
  firstGlyph: number;
  /** Text-space advance for each code index (for the spacing left behind). */
  adv: number[];
}

interface PageText {
  glyphs: Glyph[];
  strings: StrTok[];
  /** Text with spaces / newlines inferred from positions, and what each char is. */
  text: string;
  owner: number[]; // glyph index, or -1 for an inferred space / newline
  /** q left open at the end (or Q with no q: negative), so new drawing starts from a clean state. */
  openQ: number;
  underQ: number;
}

export function readPage(src: string, fonts: Map<string, FontInfo>): PageText {
  const glyphs: Glyph[] = [];
  const strings: StrTok[] = [];
  let ctm: Mat = ID;
  let fill: [number, number, number] = [0, 0, 0];
  // q / Q save and restore the whole graphics state, text state included.
  type Saved = { ctm: Mat; fill: [number, number, number]; fontKey: string; size: number; tc: number; tw: number; th: number; tl: number; rise: number; render: number };
  const stack: Saved[] = [];
  let underQ = 0;
  let drift = false;
  let tm: Mat = ID;
  let tlm: Mat = ID;
  let fontKey = "";
  let size = 0;
  let tc = 0;
  let tw = 0;
  let th = 1;
  let tl = 0;
  let rise = 0;
  let render = 0;
  let fresh = true;

  const nums = (args: Tok[]) => args.filter((a) => a.t === "num").map((a) => (a as { v: number }).v);

  const show = (tok: Tok & { t: "str" }, how: StrTok["how"], op: StrTok["op"]) => {
    const font = fonts.get(fontKey);
    if (!font) {
      // A font we can't read: move along by a rough width, and remember that
      // whatever follows on this line (until the next fresh position) is a guess.
      tm = mul([1, 0, 0, 1, (tok.v.length * 0.5 * size + tc) * th, 0], tm);
      drift = true;
      return;
    }
    const st: StrTok = { tok, font, how, op, size, hscale: th, remove: new Set(), extra: new Map(), adv: [], fresh, firstGlyph: glyphs.length };
    fresh = false;
    const idx = strings.push(st) - 1;
    const b = tok.v;
    const step = font.twoByte ? 2 : 1;
    for (let k = 0, ci = 0; k + step - 1 < b.length; k += step, ci++) {
      const code = font.twoByte ? (b[k] << 8) | b[k + 1] : b[k];
      const w = font.width(code) / 1000;
      const isSpace = !font.twoByte && code === 32;
      const adv = (w * size + tc + (isSpace ? tw : 0)) * th;
      const m = mul(tm, ctm);
      const ch = font.toUni.get(code) ?? (font.twoByte ? "" : String.fromCharCode(code));
      glyphs.push({ ch, str: idx, code: ci, adv, m, size, hscale: th, rise, font: fontKey, color: fill, render, sure: !drift });
      st.adv.push(adv);
      tm = mul([1, 0, 0, 1, adv, 0], tm);
    }
  };

  for (const { op, args, s, e } of operations(src)) {
    const v = nums(args);
    switch (op) {
      case "q":
        stack.push({ ctm, fill, fontKey, size, tc, tw, th, tl, rise, render });
        break;
      case "Q": {
        const top = stack.pop();
        if (top) ({ ctm, fill, fontKey, size, tc, tw, th, tl, rise, render } = top);
        else underQ++;
        break;
      }
      case "cm":
        if (v.length === 6) ctm = mul(v as Mat, ctm);
        break;
      case "g":
        if (v.length === 1) fill = [v[0], v[0], v[0]];
        break;
      case "rg":
        if (v.length === 3) fill = [v[0], v[1], v[2]];
        break;
      case "k":
        if (v.length === 4) fill = [(1 - v[0]) * (1 - v[3]), (1 - v[1]) * (1 - v[3]), (1 - v[2]) * (1 - v[3])];
        break;
      case "sc":
      case "scn":
        if (v.length === 3) fill = [v[0], v[1], v[2]];
        else if (v.length === 1) fill = [v[0], v[0], v[0]];
        break;
      case "BT":
        tm = ID;
        tlm = ID;
        drift = false;
        break;
      case "Tf": {
        const nm = args.find((a) => a.t === "name") as { v: string } | undefined;
        if (nm) fontKey = nm.v;
        if (v.length) size = v[v.length - 1];
        break;
      }
      case "Tc":
        tc = v[0] ?? 0;
        break;
      case "Tw":
        tw = v[0] ?? 0;
        break;
      case "Tz":
        th = (v[0] ?? 100) / 100;
        break;
      case "TL":
        tl = v[0] ?? 0;
        break;
      case "Ts":
        rise = v[0] ?? 0;
        break;
      case "Tr":
        render = v[0] ?? 0;
        break;
      case "Td":
        tlm = mul([1, 0, 0, 1, v[0] ?? 0, v[1] ?? 0], tlm);
        tm = tlm;
        fresh = true;
        drift = false;
        break;
      case "TD":
        tl = -(v[1] ?? 0);
        tlm = mul([1, 0, 0, 1, v[0] ?? 0, v[1] ?? 0], tlm);
        tm = tlm;
        fresh = true;
        drift = false;
        break;
      case "Tm":
        if (v.length === 6) {
          tlm = v as Mat;
          tm = tlm;
          fresh = true;
          drift = false;
        }
        break;
      case "T*":
        tlm = mul([1, 0, 0, 1, 0, -tl], tlm);
        tm = tlm;
        fresh = true;
        drift = false;
        break;
      case "Tj": {
        const str = args.find((a) => a.t === "str") as (Tok & { t: "str" }) | undefined;
        if (str) show(str, "Tj", { s, e, args });
        break;
      }
      case "'":
      case '"': {
        if (op === '"' && v.length >= 2) {
          tw = v[0];
          tc = v[1];
        }
        tlm = mul([1, 0, 0, 1, 0, -tl], tlm);
        tm = tlm;
        fresh = true;
        drift = false;
        const str = args.find((a) => a.t === "str") as (Tok & { t: "str" }) | undefined;
        if (str) show(str, op, { s, e, args });
        break;
      }
      case "TJ": {
        const arr = args.find((a) => a.t === "arr") as { v: Tok[] } | undefined;
        if (!arr) break;
        for (const item of arr.v) {
          if (item.t === "str") show(item, "TJ", { s, e, args });
          else if (item.t === "num") tm = mul([1, 0, 0, 1, (-item.v / 1000) * size * th, 0], tm);
        }
        break;
      }
    }
  }

  // Reading order is drawing order (true for Word / Docs exports); spaces and
  // line breaks are inferred from where each glyph lands.
  let text = "";
  const owner: number[] = [];
  glyphs.forEach((g, i) => {
    const prev = glyphs[i - 1];
    if (prev) {
      const a = apply(prev.m, prev.adv, 0);
      const b = apply(g.m, 0, 0);
      const em = Math.max(1, Math.abs(g.size * Math.hypot(g.m[1], g.m[3])));
      const dy = Math.abs(b.y - a.y);
      const dx = b.x - a.x;
      if (dy > em * 0.5) {
        text += "\n";
        owner.push(-1);
      } else if (dx > em * 0.18 && !/\s$/.test(text)) {
        text += " ";
        owner.push(-1);
      }
    }
    for (const c of g.ch) {
      text += c;
      owner.push(i);
    }
  });
  return { glyphs, strings, text, owner, openQ: stack.length, underQ };
}
