"use client";

/** The camera itself, colour filters and face lenses: everything about a snap that is not a screen. */

// ---------- the stream ----------

const SIDE = "dockin-snap-side";
export function lastSide(): boolean {
  try {
    return localStorage.getItem(SIDE) !== "back";
  } catch {
    return true;
  }
}
export function keepSide(front: boolean) {
  try {
    localStorage.setItem(SIDE, front ? "front" : "back");
  } catch {
    /* private mode */
  }
}

let warm: { front: boolean; p: Promise<MediaStream>; taken: boolean } | null = null;
const open = (front: boolean) => {
  const gb = (navigator as { deviceMemory?: number }).deviceMemory ?? 4;
  // A sharper picture than the screen needs, on phones that can carry it.
  const [w, h] = gb >= 6 ? [2560, 1440] : [1920, 1080];
  return navigator.mediaDevices.getUserMedia({ video: { facingMode: front ? "user" : "environment", width: { ideal: w }, height: { ideal: h }, frameRate: { ideal: 30 } }, audio: false });
};
/** Starts the camera before its screen is there. Let go again if nobody comes for it. */
export function askCamera(front = lastSide()): void {
  if (warm && !warm.taken) return;
  if (typeof navigator === "undefined" || !navigator.mediaDevices) return;
  const w = { front, p: open(front), taken: false };
  w.p.catch(() => {});
  warm = w;
  setTimeout(() => {
    if (!w.taken) {
      w.taken = true;
      void w.p.then(stop, () => {});
    }
  }, 5000);
}
export function takeCamera(front: boolean): Promise<MediaStream> {
  if (warm && !warm.taken && warm.front === front) {
    warm.taken = true;
    return warm.p;
  }
  if (!navigator.mediaDevices) return Promise.reject(new Error("no camera"));
  return open(front);
}
export const stop = (s: MediaStream | null) => s?.getTracks().forEach((t) => t.stop());

// ---------- the photo ----------

/** Tall enough for any phone's screen, pixel for pixel. */
const MAX_H = 2000;

/** The part of the camera picture the screen shows. */
export function crop(src: CanvasImageSource, sw: number, sh: number, ratio: number, mirror: boolean, zoom = 1): HTMLCanvasElement {
  const [fw, fh] = sw / sh > ratio ? [sh * ratio, sh] : [sw, sw / ratio];
  const [w, h] = [fw / zoom, fh / zoom];
  const c = document.createElement("canvas");
  c.height = Math.min(MAX_H, Math.round(Math.max(h, 1280)));
  c.width = Math.round(c.height * ratio);
  const x = c.getContext("2d")!;
  x.imageSmoothingQuality = "high";
  if (mirror) {
    x.translate(c.width, 0);
    x.scale(-1, 1);
  }
  x.drawImage(src, (sw - w) / 2, (sh - h) / 2, w, h, 0, 0, c.width, c.height);
  // Whatever is drawn on it next is not to be mirrored.
  x.setTransform(1, 0, 0, 1, 0, 0);
  return c;
}

/** A chosen photo, the right way up: an <img> turns it by itself on every phone, a bitmap does not on iPhones. */
export async function openPhoto(f: Blob): Promise<HTMLImageElement | null> {
  const url = URL.createObjectURL(f);
  const i = new Image();
  i.src = url;
  try {
    await i.decode();
    return i;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const photoBlob = (c: HTMLCanvasElement) =>
  new Promise<Blob>((done, fail) =>
    c.toBlob(
      (b) => {
        // A phone that cannot write webp quietly hands back a PNG ten times the size.
        if (b?.type === "image/webp") done(b);
        else c.toBlob((j) => (j ? done(j) : fail(new Error("photo"))), "image/jpeg", 0.9);
      },
      "image/webp",
      0.88,
    ),
  );

// ---------- colour ----------

/** CSS filters, so what is seen is what is drawn: the same words work on the screen and on the canvas. */
export const FILTERS: { id: string; name: string; css: string; wash?: [string, string, "soft-light" | "normal"] }[] = [
  { id: "none", name: "Original", css: "" },
  { id: "golden", name: "Golden", css: "sepia(0.22) saturate(1.35) contrast(1.02) brightness(1.01)", wash: ["rgba(255,170,60,.20)", "rgba(255,90,40,.10)", "soft-light"] },
  { id: "clear", name: "Clear", css: "saturate(1.28) contrast(1.1) brightness(1.06)" },
  { id: "dream", name: "Dream", css: "saturate(1.12) contrast(0.9) brightness(1.12)", wash: ["rgba(255,190,210,.28)", "rgba(150,200,255,.24)", "soft-light"] },
  { id: "film", name: "Film", css: "contrast(1.12) saturate(0.82) sepia(0.16)", wash: ["rgba(20,60,70,.30)", "rgba(255,180,90,.22)", "soft-light"] },
  { id: "cool", name: "Cool", css: "saturate(1.08) contrast(1.05) hue-rotate(-8deg) brightness(1.03)", wash: ["rgba(60,140,255,.24)", "rgba(40,220,220,.14)", "soft-light"] },
  { id: "mono", name: "Mono", css: "grayscale(1) contrast(1.12) brightness(1.04)" },
  { id: "noir", name: "Noir", css: "grayscale(1) contrast(1.55) brightness(0.92)" },
  { id: "fade", name: "Faded", css: "contrast(0.82) brightness(1.14) saturate(0.78)", wash: ["rgba(255,240,215,.22)", "rgba(255,240,215,.22)", "normal"] },
  { id: "neon", name: "Night out", css: "saturate(1.6) contrast(1.18)", wash: ["rgba(255,60,90,.34)", "rgba(20,120,255,.34)", "soft-light"] },
];

/** The words of a CSS filter as what they do to red, green and blue: nine factors and one thing to add. */
function steps(css: string): { m: number[]; add: number }[] {
  const L = [0.2126, 0.7152, 0.0722];
  /** Towards grey by `k`; past nothing (k < 0) is more colour. */
  const grey = (k: number) => [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => L[c] * k + (r === c ? 1 - k : 0)));
  return [...css.matchAll(/([a-z-]+)\((-?[\d.]+)(?:deg)?\)/g)].map(([, what, n]) => {
    const v = Number(n);
    if (what === "brightness") return { m: [v, 0, 0, 0, v, 0, 0, 0, v], add: 0 };
    if (what === "contrast") return { m: [v, 0, 0, 0, v, 0, 0, 0, v], add: (255 * (1 - v)) / 2 };
    if (what === "saturate") return { m: grey(1 - v), add: 0 };
    if (what === "grayscale") return { m: grey(v), add: 0 };
    if (what === "sepia") return { m: [0.393, 0.769, 0.189, 0.349, 0.686, 0.168, 0.272, 0.534, 0.131].map((x, i) => x * v + (i % 4 ? 0 : 1 - v)), add: 0 };
    // hue-rotate
    const [c, s] = [Math.cos((v * Math.PI) / 180), Math.sin((v * Math.PI) / 180)];
    return { m: [0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928, 0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.14, 0.072 - c * 0.072 - s * 0.283, 0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072], add: 0 };
  });
}
/** A CSS filter worked out dot by dot. `d` is red, green, blue, alpha, over and over. */
export function tint(d: Uint8ClampedArray, css: string): void {
  const all = steps(css);
  const fit = (n: number) => (n < 0 ? 0 : n > 255 ? 255 : n);
  for (let i = 0; i < d.length; i += 4) {
    let [r, g, b] = [d[i], d[i + 1], d[i + 2]];
    for (const { m, add } of all) {
      const [x, y, z] = [m[0] * r + m[1] * g + m[2] * b + add, m[3] * r + m[4] * g + m[5] * b + add, m[6] * r + m[7] * g + m[8] * b + add];
      r = fit(x);
      g = fit(y);
      b = fit(z);
    }
    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = b;
  }
}
/** The photo with its filter. An iPhone shows CSS filters but cannot draw with them, so there it is worked out here. */
export function drawFiltered(x: CanvasRenderingContext2D, photo: HTMLCanvasElement, css: string): void {
  const able = typeof x.filter === "string";
  if (css && able) x.filter = css;
  x.drawImage(photo, 0, 0);
  if (able) x.filter = "none";
  else if (css) {
    const all = x.getImageData(0, 0, photo.width, photo.height);
    tint(all.data, css);
    x.putImageData(all, 0, 0);
  }
}

// ---------- faces ----------

export const LENSES = ["dog", "cat", "shades", "hearts", "crown", "cap", "phones", "flowers", "party", "santa"] as const;
export type Lens = (typeof LENSES)[number];
export const LENS_NAME: Record<Lens, string> = { dog: "Puppy", cat: "Kitty", shades: "Shades", hearts: "Love", crown: "Crown", cap: "Graduate", phones: "Gamer", flowers: "Flowers", party: "Party", santa: "Santa" };

/** Between the eyes, how far apart they are, and how the head leans. In the picture's own pixels, 0 to 1. */
export interface Face {
  x: number;
  y: number;
  /** Eye to eye, as a share of the picture's width. */
  d: number;
  /** Radians. */
  roll: number;
}

type Found = { detections: { boundingBox: { width: number }; landmarks: { x: number; y: number }[] }[] };
interface Detector {
  setOptions(o: { model: string; minDetectionConfidence: number }): void;
  onResults(f: (r: Found) => void): void;
  initialize(): Promise<void>;
  send(i: { image: HTMLCanvasElement }): Promise<void>;
}

let tracker: Promise<(src: CanvasImageSource, w: number, h: number) => Promise<Face[]>> | null = null;
/**
 * Finds faces on the phone itself; no picture goes anywhere. The files come
 * from our own server the first time a lens is chosen and stay cached.
 */
export function faceTracker() {
  tracker ??= (async () => {
    await new Promise<void>((done, fail) => {
      const s = document.createElement("script");
      s.src = "/face/face_detection.js";
      s.onload = () => done();
      s.onerror = () => fail(new Error("face"));
      document.head.append(s);
    });
    const Make = (window as unknown as { FaceDetection: new (o: { locateFile: (f: string) => string }) => Detector }).FaceDetection;
    const d = new Make({ locateFile: (f) => `/face/${f}` });
    d.setOptions({ model: "short", minDetectionConfidence: 0.5 });
    let last: Found = { detections: [] };
    d.onResults((r) => (last = r));
    await d.initialize();
    // A small copy is all it needs, and far cheaper than the whole frame. Always the same
    // square, with the picture in the middle: the detector keeps the shape it saw first.
    const S = 384;
    const small = document.createElement("canvas");
    small.width = small.height = S;
    const x = small.getContext("2d", { willReadFrequently: false })!;
    let busy: Promise<unknown> = Promise.resolve();
    return (src: CanvasImageSource, w: number, h: number) => {
      const run = busy.then(async () => {
        const k = S / Math.max(w, h);
        const [cw, ch] = [Math.round(w * k), Math.round(h * k)];
        const [ox, oy] = [(S - cw) / 2, (S - ch) / 2];
        x.fillRect(0, 0, S, S);
        x.drawImage(src, ox, oy, cw, ch);
        await d.send({ image: small });
        return last.detections.slice(0, 4).map((f): Face => {
          const [a, b] = [f.landmarks[0], f.landmarks[1]].map((p) => ({ x: (p.x * S - ox) / cw, y: (p.y * S - oy) / ch })).sort((p, q) => p.x - q.x);
          const [dx, dy] = [(b.x - a.x) * w, (b.y - a.y) * h];
          // Turned to the side the eyes come together, but the head stays as big as it is.
          return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(Math.hypot(dx, dy) / w, ((f.boundingBox.width * S) / cw) * 0.4), roll: Math.atan2(dy, dx) };
        });
      });
      busy = run.catch(() => {});
      return run;
    };
  })();
  tracker.catch(() => (tracker = null));
  return tracker;
}

const art = new Map<string, HTMLImageElement>();
export function picture(src: string): HTMLImageElement {
  let i = art.get(src);
  if (!i) {
    i = new Image();
    i.decoding = "async";
    i.src = src;
    art.set(src, i);
  }
  return i;
}
/** The lens picture is 6.8 eye-distances wide, with the eyes a little below its middle. */
export function wear(x: CanvasRenderingContext2D, lens: Lens, f: Face, w: number, h: number) {
  const i = picture(`/cp-l-${lens}.webp`);
  if (!i.complete || !i.naturalWidth) return;
  const u = f.d * w;
  x.save();
  x.translate(f.x * w, f.y * h);
  x.rotate(f.roll);
  x.drawImage(i, -3.4 * u, -3.8 * u, 6.8 * u, 6.8 * u);
  x.restore();
}
