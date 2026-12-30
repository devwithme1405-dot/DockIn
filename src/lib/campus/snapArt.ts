import { FILTERS, picture } from "./camera";

/** What can lie on a snap, and how all of it becomes one picture. Positions are shares of the photo; sizes are in units of 1/400 of its width. */
export type TextLook = "big" | "label" | "bar";
interface Spot {
  id: number;
  x: number;
  y: number;
  /** Size. */
  s: number;
  /** Radians. */
  r: number;
}
export type Item = Spot & ({ kind: "text"; text: string; look: TextLook; color: string } | { kind: "pic"; src: string; size: number } | { kind: "card"; title: string; sub: string; pin?: boolean });
export interface Stroke {
  c: string;
  w: number;
  p: [number, number][];
}

export const COLORS = ["#ffffff", "#15171c", "#ff7a33", "#ffd36b", "#e23d56", "#2fc08a", "#3b9bff", "#ff8fb1"];
export const FONT = '"Google Sans Flex", "Outfit", system-ui, sans-serif';
export const SIZE: Record<TextLook, number> = { big: 40, label: 24, bar: 19 };
const WIDE: Record<TextLook, number> = { big: 350, label: 300, bar: 370 };
/** Black or white, whichever reads on `c`. */
export const onColor = (c: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  return r * 0.3 + g * 0.59 + b * 0.11 > 150 ? "#15171c" : "#ffffff";
};

let pen: CanvasRenderingContext2D | null = null;
/** Broken into lines once, for the screen and for the picture alike. */
export function linesOf(text: string, look: TextLook): string[] {
  pen ??= document.createElement("canvas").getContext("2d")!;
  pen.font = `${look === "big" ? 800 : 650} ${SIZE[look]}px ${FONT}`;
  const out: string[] = [];
  for (const para of text.trim().split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (line && pen.measureText(next).width > WIDE[look]) {
        out.push(line);
        line = word;
      } else line = next;
    }
    out.push(line);
  }
  return out.slice(0, 7);
}

function round(x: CanvasRenderingContext2D, l: number, t: number, w: number, h: number, r: number) {
  x.beginPath();
  x.moveTo(l + r, t);
  x.arcTo(l + w, t, l + w, t + h, r);
  x.arcTo(l + w, t + h, l, t + h, r);
  x.arcTo(l, t + h, l, t, r);
  x.arcTo(l, t, l + w, t, r);
  x.closePath();
  x.fill();
}

export function paintStrokes(x: CanvasRenderingContext2D, list: Stroke[], w: number, h: number) {
  x.lineCap = x.lineJoin = "round";
  for (const s of list) {
    x.strokeStyle = x.fillStyle = s.c;
    x.lineWidth = (s.w * w) / 400;
    x.beginPath();
    const p = s.p.map(([a, b]) => [a * w, b * h]);
    if (p.length < 3) {
      x.arc(p[0][0], p[0][1], x.lineWidth / 2, 0, 7);
      x.fill();
      continue;
    }
    x.moveTo(p[0][0], p[0][1]);
    for (let i = 1; i < p.length - 1; i++) x.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
    x.lineTo(p[p.length - 1][0], p[p.length - 1][1]);
    x.stroke();
  }
}

/** Everything on one canvas: what was on the screen is exactly what is sent. */
export async function flatten(photo: HTMLCanvasElement, filter: string, strokes: Stroke[], items: Item[]): Promise<HTMLCanvasElement> {
  const [w, h] = [photo.width, photo.height];
  const f = FILTERS.find((k) => k.id === filter) ?? FILTERS[0];
  if (f.id === "none" && !strokes.length && !items.length) return photo;
  await Promise.all(
    items.map((i) =>
      i.kind === "pic"
        ? picture(i.src)
            .decode()
            .catch(() => {})
        : null,
    ),
  );
  await document.fonts?.load(`700 40px "Google Sans Flex"`).catch(() => {});
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d")!;
  if (f.css) x.filter = f.css;
  x.drawImage(photo, 0, 0);
  x.filter = "none";
  if (f.wash) {
    const g = x.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, f.wash[0]);
    g.addColorStop(1, f.wash[1]);
    x.globalCompositeOperation = f.wash[2] === "normal" ? "source-over" : f.wash[2];
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
    x.globalCompositeOperation = "source-over";
  }
  if (strokes.length) {
    // On a sheet of their own first, so nothing below them is touched.
    paintStrokes(x, strokes, w, h);
  }
  for (const i of items) {
    x.save();
    x.translate(i.x * w, i.y * h);
    x.rotate(i.r);
    x.scale((i.s * w) / 400, (i.s * w) / 400);
    x.textAlign = "center";
    x.textBaseline = "middle";
    if (i.kind === "pic") {
      const p = picture(i.src);
      if (p.naturalWidth) x.drawImage(p, -i.size / 2, -i.size / 2, i.size, i.size);
    } else if (i.kind === "card") {
      x.font = `750 26px ${FONT}`;
      const a = x.measureText(i.title).width;
      x.font = `600 14px ${FONT}`;
      const wide = Math.max(a, x.measureText(i.sub).width) + 36;
      const high = i.sub ? 66 : 48;
      x.fillStyle = "#ffffff";
      round(x, -wide / 2, -high / 2, wide, high, 18);
      x.fillStyle = "#15171c";
      x.font = `750 26px ${FONT}`;
      x.fillText(i.title, 0, i.sub ? -9 : 1);
      x.fillStyle = "#b34406";
      x.font = `600 14px ${FONT}`;
      if (i.sub) x.fillText(i.sub, 0, 16);
    } else {
      const lines = linesOf(i.text, i.look);
      const px = SIZE[i.look];
      const lh = px * 1.22;
      x.font = `${i.look === "big" ? 800 : 650} ${px}px ${FONT}`;
      const wide = Math.max(...lines.map((l) => x.measureText(l).width));
      const high = lines.length * lh;
      if (i.look === "bar") {
        x.fillStyle = "rgba(0,0,0,.58)";
        x.fillRect(-400, -high / 2 - 8, 800, high + 16);
      } else if (i.look === "label") {
        x.fillStyle = i.color;
        round(x, -wide / 2 - 14, -high / 2 - 7, wide + 28, high + 14, 14);
      } else {
        x.shadowColor = "rgba(0,0,0,.45)";
        x.shadowBlur = (10 * w) / 400;
      }
      x.fillStyle = i.look === "label" ? onColor(i.color) : i.look === "bar" ? "#ffffff" : i.color;
      lines.forEach((l, n) => x.fillText(l, 0, (n - (lines.length - 1) / 2) * lh));
    }
    x.restore();
  }
  return c;
}
