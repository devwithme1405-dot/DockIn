import { GLASS, GLOW, hull, LEAF, LIT, Mesh, PLAIN, ROOMS, SIGN, WATER, WINDOWS, type P2 } from "./mesh";
import { HOSTELS, mx, mz, UNIT } from "./places";

/**
 * The campus as triangles: ground, shadows, night glow, buildings and trees.
 * Everything is made once from numbers; nothing is downloaded.
 */

export interface World {
  ground: Mesh;
  shade: Mesh;
  glow: Mesh;
  solid: Mesh;
  /** Railings, tables, lamps: only drawn close up. */
  fine: Mesh;
  signs: Mesh;
  /** x, z, size, tint for each tree. */
  trees: Float32Array;
  tree: Mesh;
  /** The same tree in a quarter of the triangles, for far away. */
  treeFar: Mesh;
}

/** Same numbers every time, so the campus never reshuffles. */
function dice(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** An opening in a ground floor: x0 y0 x1 y1 on the plan, and the sides it is open to (n is towards the cricket ground). */
interface Hole {
  at: [number, number, number, number];
  open: "n" | "s" | "e" | "w" | "ns";
}
const HOLES: Record<string, Hole[]> = {
  // Straight through, all in one line.
  C3: [{ at: [461, 219, 468, 241], open: "ns" }],
  C1: [{ at: [461, 271, 468, 293], open: "ns" }],
  D1: [{ at: [461, 318, 468, 340], open: "ns" }],
  D3: [{ at: [461, 357, 468, 379], open: "ns" }],
  // Doors, set into the building.
  C6: [{ at: [540, 268, 546, 275], open: "w" }, { at: [556, 268, 562, 275], open: "e" }],
  C8: [{ at: [589, 230, 595, 237], open: "w" }],
  C9: [{ at: [624, 245, 631, 251], open: "s" }],
  C11: [{ at: [641, 286, 648, 292], open: "s" }],
  E1: [{ at: [710.5, 282, 717.5, 288], open: "s" }, { at: [710.5, 193, 717.5, 199], open: "n" }],
};

/** How far a shadow runs for each metre of height. */
const SX = 0.62;
const SZ = -0.42;

const C = {
  land: 0xeee3c3,
  field: [0xdfd79a, 0xcfdc9a, 0xe8d9a0, 0xc2d58c],
  town: 0xe9e4da,
  grass: 0x93d071,
  lawn: 0x76bf57,
  turf: 0x5fb04a,
  turf2: 0x6bbb55,
  road: 0xa9b4c0,
  kerb: 0xf1f1ec,
  walk: 0xcdd1d6,
  plaza: 0xf3e4c6,
  sand: 0xecc98f,
  white: 0xffffff,
  wall: 0xfff3e0,
  rim: 0xfffaf0,
  study: 0xf47b48,
  blue: 0x3f9be2,
  teal: 0x2fa79b,
  hostel: 0xffc845,
  mess: 0xee5b4b,
  sport: 0x3aa76d,
  dark: 0x33404f,
};

/** Painted on roofs. Eight across; the names after them are twice as wide. */
const LETTERS = ["A", "B", "H", "K", "N", "P", "GYM", ...Object.keys(HOSTELS)];
const NAMES = ["MESS", "PAID MESS", "DOMINO'S", "INFINITY", "GREENOX", "SNAP EATS", "HOC", "HOTSPOT", "QUENCH", "TUCK SHOP", "LRC", "LAUNDRY", "SOUTHERN STORIES", "POWER", "SUBWAY", "STAGE", "RANGEELA",
  // Melting Pot
  "B2B", "BIG BEAR\nBITES", "BURRITO\nBRO", "CAKE\nSHOP", "PIZZA\nGALLERIA", "EGGSPERT", "THE COFFEE\nVAULT", "THE MOMO\nBOX", "KOBY", "THE CHATPATA\nAFFAIR", "BBF"];
/** The sheet they are written on: four rows of letters, then the names, four to a row. */
export const SIGN_ROWS = 4 + Math.ceil(NAMES.length / 4);
export const SIGN_WORDS = { small: LETTERS, wide: NAMES };

/**
 * Built in slices: every `yield` is a point where the phone may do something
 * else, so opening the map never holds up a tap or a scroll.
 */
export function* buildWorld(): Generator<void, World> {
  const g = new Mesh();
  const sh = new Mesh();
  const gl = new Mesh();
  const big = new Mesh();
  const fine = new Mesh();
  // Small things go to a list of their own, which is skipped when seen from far away.
  const s = {
    quad: big.quad.bind(big),
    v: big.v.bind(big),
    box: (...a: Parameters<Mesh["box"]>) => (a[2] - a[0] < 4.5 && a[3] - a[1] < 4.5 && a[5] - a[4] < 4 ? fine : Math.min(a[2] - a[0], a[3] - a[1]) < 0.5 && a[5] - a[4] < 1 ? fine : big).box(...a),
    tube: (...a: Parameters<Mesh["tube"]>) => (Math.max(a[2], a[3]) < 1.5 ? fine : big).tube(...a),
    ball: (...a: Parameters<Mesh["ball"]>) => fine.ball(...a),
  };
  const signs = new Mesh();
  const trees: number[] = [];
  const R = dice(7);
  const X = mx;
  const Z = mz;
  const pts = (...a: [number, number][]): P2[] => a.map(([x, y]) => [X(x), Z(y)]);

  // ---------- helpers, in plan units ----------
  const area = (x0: number, y0: number, x1: number, y1: number, c: number, k = 0) => g.rect(X(x0), Z(y0), X(x1), Z(y1), c, k);
  const shadow = (x0: number, z0: number, x1: number, z1: number, h: number, y0 = 0) => {
    const c: P2[] = [];
    for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]] as P2[]) c.push([x + y0 * SX, z + y0 * SZ], [x + h * SX, z + h * SZ]);
    sh.flat(hull(c), 0);
  };
  const lump = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, c: number, top = c, kind = PLAIN, cell = 4, floor = 3.4) => {
    s.box(x0, z0, x1, z1, y0, y1, c, top, kind, cell, floor);
    shadow(x0, z0, x1, z1, y1, y0);
  };
  const tree = (x: number, y: number, size = 1) => {
    const k = size * (0.85 + R() * 0.4);
    trees.push(X(x), Z(y), k, R());
    const [cx, cz, r] = [X(x) + 3.6 * k * SX, Z(y) + 3.6 * k * SZ, 2.5 * k];
    sh.disc(cx, cz, r * 1.12, 0, 0, 9, r * 0.95);
  };
  const row = (x0: number, y0: number, x1: number, y1: number, n: number, size = 1) => {
    for (let i = 0; i < n; i++) tree(x0 + ((x1 - x0) * i) / Math.max(1, n - 1), y0 + ((y1 - y0) * i) / Math.max(1, n - 1), size);
  };
  const lamp = (x: number, y: number) => {
    const [a, b] = [X(x), Z(y)];
    s.tube(a, b, 0.16, 0.12, 0, 5.4, 0x56616e, 5);
    s.ball(a, 5.7, b, 0.55, 0xfff3c4, LIT, 6, 4);
    for (let i = 0; i < 12; i++) {
      const at = (j: number): P2 => [a + Math.cos((j / 12) * 6.2832) * 11, b + Math.sin((j / 12) * 6.2832) * 11];
      gl.v(a, 0, b, 0, 1, 0, 0xffc56b, GLOW, 1, 0);
      gl.v(...([at(i)[0], 0, at(i)[1]] as const), 0, 1, 0, 0xffc56b, GLOW, 0, 0);
      gl.v(...([at(i + 1)[0], 0, at(i + 1)[1]] as const), 0, 1, 0, 0xffc56b, GLOW, 0, 0);
    }
  };
  const painted: [number, number, number][] = [];
  const roofs: [number, number, number, number, number, number][] = [];
  type Way = "x" | "z" | "-z";
  const decal = (x: number, z: number, h: number, a: number, b: number, u: number, v: number, du: number, dv: number, way: Way = "x", ink = 0xffffff) => {
    // Read from Gate 1, looking down the campus: up is +x, right is +z. A shop facing z reads from its own front.
    const at = (i: number, j: number, q: number, r: number) => {
      const [px, pz] = way === "x" ? [i * a, j * b] : way === "z" ? [j * b, -i * a] : [-j * b, i * a];
      signs.v(x + px, h + 0.12, z + pz, 0, 1, 0, ink, SIGN, u + q * du, v + r * dv);
    };
    at(-1, -1, 0, 1);
    at(-1, 1, 1, 1);
    at(1, 1, 1, 0);
    at(-1, -1, 0, 1);
    at(1, 1, 1, 0);
    at(1, -1, 0, 0);
  };
  const sign = (word: string, x: number, y: number, h: number, size: number) => {
    painted.push([X(x), Z(y), size * 0.5]);
    const i = LETTERS.indexOf(word);
    decal(X(x), Z(y), h, size / 2, size / 2, (i % 8) / 8, Math.floor(i / 8) / SIGN_ROWS, 1 / 8, 1 / SIGN_ROWS);
  };
  /** A long name; metres, so shops can place their own. */
  const name = (word: string, x: number, z: number, h: number, size: number, way: Way = "x", ink?: number) => {
    painted.push([x, z, size * 0.6]);
    const i = NAMES.indexOf(word);
    decal(x, z, h, size / 4, size / 2, (i % 4) / 4, (4 + Math.floor(i / 4)) / SIGN_ROWS, 1 / 4, 1 / SIGN_ROWS, way, ink);
  };
  /** A building: walls with windows, a pale rim, a coloured roof and the clutter on it. */
  const block = (x0: number, y0: number, x1: number, y1: number, h: number, roof: number, kind = WINDOWS, wall = C.wall, clutter = 1, holes?: Hole[]) => {
    const [a, b, c, d] = [X(x0), Z(y0), X(x1), Z(y1)];
    const [cell, floor] = kind === ROOMS ? [3.6, 3.3] : [4.6, 4];
    if (holes?.length) {
      // The ground floor is built in pieces round its openings; the floors above are whole.
      const up = floor * 1.3;
      const cut = holes.map((o) => o.at.map((v, i) => (i % 2 ? Z(v) : X(v))));
      const xs = [...new Set([a, c, ...cut.flatMap((v) => [v[0], v[2]])])].filter((v) => v >= a && v <= c).sort((p, q) => p - q);
      const zs = [...new Set([b, d, ...cut.flatMap((v) => [v[1], v[3]])])].filter((v) => v >= b && v <= d).sort((p, q) => p - q);
      for (let i = 0; i < xs.length - 1; i++)
        for (let j = 0; j < zs.length - 1; j++) {
          const [mx0, mz0] = [(xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2];
          if (!cut.some((v) => mx0 > v[0] && mx0 < v[2] && mz0 > v[1] && mz0 < v[3])) s.box(xs[i], zs[j], xs[i + 1], zs[j + 1], 0, up, wall, wall, kind, cell, up);
        }
      s.box(a, b, c, d, up, h, wall, roof, kind, cell, floor);
      holes.forEach((o, n) => {
        const [p, q, t, u] = cut[n];
        // An orange frame flush with the wall on every open side, and a glass door at the back of a dead end.
        for (const side of o.open) {
          if (side === "n" || side === "s") {
            const [z0, z1] = side === "n" ? [q - 0.12, q + 0.3] : [u - 0.3, u + 0.12];
            s.box(p, z0, p + 0.45, z1, 0, up, 0xff7a33);
            s.box(t - 0.45, z0, t, z1, 0, up, 0xff7a33);
            s.box(p, z0, t, z1, up - 0.5, up + 0.1, 0xff7a33);
          } else {
            const [x0, x1] = side === "w" ? [p - 0.12, p + 0.3] : [t - 0.3, t + 0.12];
            s.box(x0, q, x1, q + 0.45, 0, up, 0xff7a33);
            s.box(x0, u - 0.45, x1, u, 0, up, 0xff7a33);
            s.box(x0, q, x1, u, up - 0.5, up + 0.1, 0xff7a33);
          }
        }
        if (o.open.length > 1) return;
        const G = 0x8ecdf2;
        if (o.open === "s") s.box(p + 0.5, q, t - 0.5, q + 0.25, 0, up - 0.6, G, G, GLASS, 1.8, up);
        if (o.open === "n") s.box(p + 0.5, u - 0.25, t - 0.5, u, 0, up - 0.6, G, G, GLASS, 1.8, up);
        if (o.open === "w") s.box(t - 0.25, q + 0.5, t, u - 0.5, 0, up - 0.6, G, G, GLASS, 1.8, up);
        if (o.open === "e") s.box(p, q + 0.5, p + 0.25, u - 0.5, 0, up - 0.6, G, G, GLASS, 1.8, up);
      });
    } else s.box(a, b, c, d, 0, h, wall, roof, kind, cell, floor);
    shadow(a, b, c, d, h + 0.9);
    const w = 0.75;
    for (const [p, q, r, t] of [[a - 0.25, b - 0.25, c + 0.25, b + w], [a - 0.25, d - w, c + 0.25, d + 0.25], [a - 0.25, b, a + w, d], [c - w, b, c + 0.25, d]]) s.box(p, q, r, t, h - 0.25, h + 0.9, C.rim);
    if (clutter && c - a > 9 && d - b > 9) roofs.push([a, b, c, d, h, kind]);
  };
  /** Water tanks, solar panels and coolers, kept clear of the letters. */
  const dress = ([a, b, c, d, h, kind]: (typeof roofs)[number]) => {
    const [lw, ld] = [c - a, d - b];
    const free = (x: number, z: number, r: number) => !painted.some((q) => Math.abs(q[0] - x) < q[2] + r && Math.abs(q[1] - z) < q[2] + r);
    const long = lw > ld;
    // One tidy bank of panels at one end of the roof.
    const n = Math.min(4, Math.floor(((long ? ld : lw) - 5) / 4.4));
    for (let i = 0; i < n; i++)
      for (let j = 0; j < 3; j++) {
        const [px, pz] = long ? [a + 4.5 + j * 4.6, b + 4.4 + i * 4.4] : [a + 4.7 + i * 4.4, b + 4 + j * 4.2];
        if (px > c - 3 || pz > d - 3 || !free(px, pz, 2)) continue;
        s.quad([px - 1.9, h + 0.3, pz + 1.4], [px + 1.9, h + 0.3, pz + 1.4], [px + 1.9, h + 1.4, pz - 1.4], [px - 1.9, h + 1.4, pz - 1.4], [0, 0.93, 0.36], 0x2f6aa6);
        s.quad([px + 1.9, h, pz - 1.4], [px - 1.9, h, pz - 1.4], [px - 1.9, h + 1.4, pz - 1.4], [px + 1.9, h + 1.4, pz - 1.4], [0, 0, -1], 0xc6d0da);
      }
    const spots = Math.min(5, Math.floor((lw * ld) / 260));
    for (let i = 0; i < spots; i++) {
      const k = 0.4 + 0.55 * ((i + 0.5) / spots);
      const [px, pz] = long ? [a + lw * k, i % 2 ? b + 3.2 : d - 3.2] : [i % 2 ? a + 3.2 : c - 3.2, b + ld * k];
      if (!free(px, pz, 1.4)) continue;
      if (kind === ROOMS) {
        s.tube(px, pz, 1.1, 1.1, h, h + 2, 0x39434f, 9, 0x4a5563);
        s.tube(px, pz, 0.5, 0.45, h + 2, h + 2.3, 0x39434f, 6);
      } else s.box(px - 1.2, pz - 0.9, px + 1.2, pz + 0.9, h, h + 1.3, 0xf0f3f5, 0xcfd8de);
    }
  };
  const car = (x: number, y: number, c: number, along = true) => {
    const [a, b] = [X(x), Z(y)];
    const [l, w] = along ? [2.1, 0.95] : [0.95, 2.1];
    lump(a - l, b - w, a + l, b + w, 0.3, 1.15, c);
    s.box(a - l * 0.55, b - w * 0.85, a + l * 0.55, b + w * 0.85, 1.15, 1.85, 0x2c3a49, c);
  };
  /** A small shop: counter, glass, striped awning on its open side and the name on top.
   *  `two` is its second colour, on the edge and in the stripes; `ink` the name's. */
  const shop = (word: string, x0: number, y0: number, x1: number, y1: number, c: number, open: "x" | "-x" | "z" | "-z", { two = 0, ink = 0xffffff, h = 4.2 }: { two?: number; ink?: number; h?: number } = {}) => {
    const [a, b, d, e] = [X(x0), Z(y0), X(x1), Z(y1)];
    lump(a, b, d, e, 0, h, 0xfff8ec, c, GLASS, 2.6, h);
    s.box(a - 0.3, b - 0.3, d + 0.3, e + 0.3, h - 0.9, h + 0.35, two || c, c);
    const long = open === "z" || open === "-z";
    const [from, to] = long ? [a, d] : [b, e];
    const n = Math.max(4, Math.round((to - from) / 1.3));
    const face = open === "z" ? e : open === "-z" ? b : open === "x" ? d : a;
    const k = open[0] === "-" ? -1 : 1;
    for (let i = 0; i < n; i++) {
      const [p, q] = [from + ((to - from) * i) / n, from + ((to - from) * (i + 1)) / n];
      const pt = (t: number, out: number, y: number) => (long ? [t, y, face + out * k] : [face + out * k, y, t]);
      s.quad(pt(p, 0.3, 3.2), pt(q, 0.3, 3.2), pt(q, 2.3, 2.4), pt(p, 2.3, 2.4), long ? [0, 0.9, 0.4 * k] : [0.4 * k, 0.9, 0], i % 2 ? (two ? c : 0xffffff) : two || c);
    }
    if (long) lump(a + 0.6, face + 0.4 * k - 0.4, d - 0.6, face + 0.4 * k + 0.4, 0, 1.1, 0xd9a066, 0xf4d9b0);
    else lump(face + 0.4 * k - 0.4, b + 0.6, face + 0.4 * k + 0.4, e - 0.6, 0, 1.1, 0xd9a066, 0xf4d9b0);
    if (long) name(word, (a + d) / 2, (b + e) / 2, h + 0.35, Math.min((e - b) * 2.4, (d - a) * 0.96), open as Way, ink);
    else name(word, (a + d) / 2, (b + e) / 2, h + 0.35, Math.min((d - a) * 2.4, (e - b) * 0.96), "x", ink);
  };
  const crane = (x: number, y: number, h: number, reach: number, turn: number) => {
    const [a, b] = [X(x), Z(y)];
    const Y = 0xffb81f;
    s.box(a - 2, b - 2, a + 2, b + 2, 0, 1, 0xb9b4aa);
    for (const [i, j] of [[-0.8, -0.8], [0.8, -0.8], [0.8, 0.8], [-0.8, 0.8]]) s.box(a + i - 0.16, b + j - 0.16, a + i + 0.16, b + j + 0.16, 1, h, Y);
    for (let q = 2; q < h; q += 2.6) s.box(a - 0.9, b - 0.9, a + 0.9, b + 0.9, q, q + 0.24, Y);
    s.box(a - 1, b - 1, a + 1, b + 1, h, h + 2, 0xf6f8fa, 0xe8513f, GLASS, 1, 2);
    const [c, d] = [Math.cos(turn), Math.sin(turn)];
    const arm = (r0: number, r1: number, w: number, y0: number, y1: number, col: number) => {
      const q = (r: number, o: number, yy: number) => [a + c * r - d * o, yy, b + d * r + c * o];
      s.quad(q(r0, w, y0), q(r1, w, y0), q(r1, w, y1), q(r0, w, y1), [-d, 0, c], col);
      s.quad(q(r1, -w, y0), q(r0, -w, y0), q(r0, -w, y1), q(r1, -w, y1), [d, 0, -c], col);
      s.quad(q(r0, w, y1), q(r1, w, y1), q(r1, -w, y1), q(r0, -w, y1), [0, 1, 0], col);
      s.quad(q(r1, w, y0), q(r1, -w, y0), q(r1, -w, y1), q(r1, w, y1), [c, 0, d], col);
      s.quad(q(r0, -w, y0), q(r0, w, y0), q(r0, w, y1), q(r0, -w, y1), [-c, 0, -d], col);
      sh.flat(hull([q(r0, 0.7, 0), q(r1, 0.7, 0), q(r1, -0.7, 0), q(r0, -0.7, 0)].map((v): P2 => [v[0] + y0 * SX, v[2] + y0 * SZ])), 0);
    };
    arm(1, reach, 0.45, h + 2, h + 2.7, Y);
    arm(-9, -1, 0.45, h + 2, h + 2.7, Y);
    arm(-9, -5.5, 1.1, h + 0.4, h + 2.2, 0x8a939c);
    const [e, f] = [a + c * reach * 0.72, b + d * reach * 0.72];
    s.box(e - 0.07, f - 0.07, e + 0.07, f + 0.07, h * 0.55, h + 2, 0x39434f);
    s.box(e - 1.6, f - 0.5, e + 1.6, f + 0.5, h * 0.55 - 0.7, h * 0.55, 0xc9743c);
    shadow(a - 0.8, b - 0.8, a + 0.8, b + 0.8, h);
  };
  /** A building going up: bare floors on columns, rods on top, green net all round. */
  const rising = (x0: number, y0: number, x1: number, y1: number, floors: number) => {
    const [a, b, c, d] = [X(x0), Z(y0), X(x1), Z(y1)];
    const H = 3.9;
    const [nx, nz] = [Math.max(1, Math.round((c - a) / 7.5)), Math.max(1, Math.round((d - b) / 7.5))];
    s.box(a, b, c, d, 0, 0.35, 0xb4afa6, 0xc9c4ba);
    for (let f = 1; f <= floors; f++) s.box(a, b, c, d, f * H - 0.45, f * H, 0xcfcac0, 0xbdb8ae);
    for (let i = 0; i <= nx; i++)
      for (let j = 0; j <= nz; j++) {
        const [x, z] = [Math.min(c - 0.4, Math.max(a + 0.4, a + ((c - a) * i) / nx)), Math.min(d - 0.4, Math.max(b + 0.4, b + ((d - b) * j) / nz))];
        s.box(x - 0.4, z - 0.4, x + 0.4, z + 0.4, 0, floors * H + (R() < 0.6 ? 1.6 : 0.2), 0xa9a49a);
        for (const k of [-0.22, 0.22]) s.box(x + k - 0.05, z - 0.05, x + k + 0.05, z + 0.05, floors * H, floors * H + 2.9, 0xb5653a);
      }
    // Brickwork has started on the lower floors.
    for (let f = 0; f < floors - 1; f++) for (let i = 0; i < nx; i++) {
      if (R() < 0.5) continue;
      const [p, q] = [a + ((c - a) * i) / nx + 0.5, a + ((c - a) * (i + 1)) / nx - 0.5];
      s.box(p, b + 0.15, q, b + 0.4, f * H, f * H + (R() < 0.5 ? 1.8 : 3.4), 0xd1734c);
      s.box(p, d - 0.4, q, d - 0.15, f * H, f * H + (R() < 0.5 ? 1.8 : 3.4), 0xd1734c);
    }
    // Green safety net all round, the top floor still open.
    const top = Math.max(1, floors - 0.45) * H;
    const sides: [P2, P2, P2][] = [[[a - 0.7, b - 0.7], [a - 0.7, d + 0.7], [-1, 0]], [[c + 0.7, d + 0.7], [c + 0.7, b - 0.7], [1, 0]], [[a - 0.7, d + 0.7], [c + 0.7, d + 0.7], [0, 1]], [[c + 0.7, b - 0.7], [a - 0.7, b - 0.7], [0, -1]]];
    for (const [p, q, o] of sides) {
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const n = Math.max(1, Math.round(l / 5));
      const at = (t: number, k: number, y: number) => [p[0] + (q[0] - p[0]) * t + o[0] * k, y, p[1] + (q[1] - p[1]) * t + o[1] * k];
      for (let i = 0; i < n; i++) s.quad(at(i / n, 0, 0.3), at((i + 1) / n, 0, 0.3), at((i + 1) / n, 0, top), at(i / n, 0, top), [o[0], 0, o[1]], i % 2 ? 0x45a869 : 0x51b877);
      for (let i = 0; i <= n; i++) {
        const v = at(i / n, 0.2, 0);
        s.box(v[0] - 0.09, v[2] - 0.09, v[0] + 0.09, v[2] + 0.09, 0, top + 1, 0xf1c04a);
      }
      for (let y = 3; y < top; y += 3.9) {
        const [u, v] = [at(0, 0.2, y), at(1, 0.2, y)];
        s.box(Math.min(u[0], v[0]) - 0.06, Math.min(u[2], v[2]) - 0.06, Math.max(u[0], v[0]) + 0.06, Math.max(u[2], v[2]) + 0.06, y, y + 0.16, 0xf1c04a);
      }
    }
    shadow(a, b, c, d, floors * H);
  };
  /** Sheets round a building site, green and red unless said otherwise; `open` stops at the last corner. */
  const fence = (list: [number, number][], { open = false, two = [0x27b062, 0xf2453b], rim = 0xffffff, h = 3.8, thick = 0.22 } = {}) => {
    let i = 0;
    for (let n = 0; n < list.length - (open ? 1 : 0); n++) {
      const [a, b] = [list[n], list[(n + 1) % list.length]].map(([x, y]): P2 => [X(x), Z(y)]);
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const [ux, uz] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
      const step = l / Math.max(1, Math.round(l / 7));
      for (let d = 0; d < l - 0.1; d += step) {
        const at = (t: number, k: number, y: number) => [a[0] + ux * t - uz * k, y, a[1] + uz * t + ux * k];
        const c = two[i++ % 2];
        const e = d + step;
        s.quad(at(d, 0.15, 0), at(e, 0.15, 0), at(e, 0.15, h), at(d, 0.15, h), [-uz, 0, ux], c);
        s.quad(at(e, -0.15, 0), at(d, -0.15, 0), at(d, -0.15, h), at(e, -0.15, h), [uz, 0, -ux], c);
        s.quad(at(d, thick, h), at(e, thick, h), at(e, -thick, h), at(d, -thick, h), [0, 1, 0], rim);
      }
      sh.flat([a, b, [b[0] + 3 * SX, b[1] + 3 * SZ], [a[0] + 3 * SX, a[1] + 3 * SZ]], 0);
    }
  };
  /** All green, along a road. */
  const green = { open: true, two: [0x1fa056, 0x2bb567], rim: 0x4fd08a, h: 3.4, thick: 0.6 };
  const boards = (x0: number, y0: number, x1: number, y1: number) => fence([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
  const heap = (x: number, y: number, r: number, c: number) => {
    s.tube(X(x), Z(y), r, 0.05, 0, r * 0.62, c, 9);
    sh.disc(X(x) + r * 0.3 * SX, Z(y) + r * 0.3 * SZ, r, 0, 0, 9);
  };
  const table = (x: number, y: number, c: number) => {
    const [a, b] = [X(x), Z(y)];
    s.tube(a, b, 0.9, 0.9, 0.8, 0.95, 0xffffff, 8);
    s.tube(a, b, 0.08, 0.08, 0, 2.7, 0x8d99a5, 4);
    s.tube(a, b, 1.9, 0.02, 2.4, 3.3, c, 8);
    sh.disc(a + 2.6 * SX, b + 2.6 * SZ, 1.9, 0, 0, 8);
  };
  const court = (x0: number, y0: number, x1: number, y1: number, c: number, net: "x" | "z" | null, inner = c) => {
    const [a, b, d, e] = [X(x0), Z(y0), X(x1), Z(y1)];
    g.rect(a, b, d, e, c);
    const m = 1.1;
    if (inner !== c) g.rect(a + m, b + m, d - m, e - m, inner);
    g.frame(a + m, b + m, d - m, e - m, 0.28, C.white);
    if (!net) return;
    const [cx, cz] = [(a + d) / 2, (b + e) / 2];
    if (net === "x") {
      g.line([[cx - (d - a) * 0.22, b + m], [cx - (d - a) * 0.22, e - m]], 0.22, C.white);
      g.line([[cx + (d - a) * 0.22, b + m], [cx + (d - a) * 0.22, e - m]], 0.22, C.white);
      lump(cx - 0.07, b + 0.6, cx + 0.07, e - 0.6, 0.15, 1.15, 0xf6f8fa);
    } else {
      g.line([[a + m, cz - (e - b) * 0.22], [d - m, cz - (e - b) * 0.22]], 0.22, C.white);
      g.line([[a + m, cz + (e - b) * 0.22], [d - m, cz + (e - b) * 0.22]], 0.22, C.white);
      lump(a + 0.6, cz - 0.07, d - 0.6, cz + 0.07, 0.15, 1.15, 0xf6f8fa);
    }
  };

  // ======================================================================
  yield;
  // Outside the campus: the real roads around it, fields, and two villages
  // ======================================================================
  g.rect(-2600, -2600, 2800, 2800, C.land);
  yield;
  // Fields south, east and across the main road.
  for (const [x0, z0, x1, z1, n, m] of [
    [40, 372, 300, 520, 3, 2],
    [360, 372, 790, 520, 4, 2],
    [590, -430, 780, 330, 2, 6],
    [-760, -60, -398, 760, 3, 7],
    [-320, 570, 40, 900, 3, 3],
    [430, 570, 800, 900, 3, 3],
    [880, -700, 1500, 900, 4, 8],
  ])
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        const [w, d] = [(x1 - x0) / n, (z1 - z0) / m];
        const [a, b] = [x0 + i * w + 3, z0 + j * d + 3];
        const c = C.field[Math.floor(R() * 4)];
        g.rect(a, b, a + w - 6, b + d - 6, c);
        if (R() < 0.6) for (let k = 6; k < w - 8; k += 9) g.line([[a + k, b + 3], [a + k, b + d - 9]], 1.6, C.field[Math.floor(R() * 4)]);
        if (R() < 0.5) trees.push(a + R() * w * 0.9, b + R() * d * 0.9, 1 + R() * 0.6, R());
      }
  g.rect(-325, -760, 760, -488, C.town);
  g.rect(-325, -452, 300, -172, C.town);
  g.rect(45, 566, 425, 900, C.town);
  g.rect(-760, -760, -398, -80, C.town);

  const main: P2[] = [[-239, -820], [-303, -690], [-335, -574], [-357, -420], [-361, -265], [-361, 0], [-361, 279], [-363, 530], [-391, 782], [-443, 1200]];
  const wide = (p: P2[], w: number) => {
    g.line(p, w + 3, C.kerb);
    g.line(p, w, C.road);
  };
  const village = (x0: number, z0: number, x1: number, z1: number, step: number) => {
    const hues = [0xf6c9a8, 0xf3e0b5, 0xbfdcea, 0xf4b6a6, 0xd9e6c3, 0xfaf0dc];
    for (let x = x0; x < x1; x += step)
      for (let z = z0; z < z1; z += step) {
        if (R() < 0.2) {
          if (R() < 0.6) trees.push(x + 5, z + 5, 0.9 + R() * 0.5, R());
          continue;
        }
        const [w, d, h] = [8 + R() * 8, 8 + R() * 8, 4 + Math.floor(R() * 3) * 3.4];
        const [a, b] = [x + R() * 4, z + R() * 4];
        const c = hues[Math.floor(R() * 6)];
        s.box(a, b, a + w, b + d, 0, h, c, R() < 0.3 ? 0xd98b66 : 0xede6da, WINDOWS, 5, 3.6);
        shadow(a, b, a + w, b + d, h);
      }
  };
  yield;
  for (const z of [-700, -640, -580, -530]) wide([[-300, z], [700, z]], 4);
  yield;
  for (const x of [-210, -90, 40, 170, 310, 450, 590]) wide([[x, -745], [x, -470]], 4);
  yield;
  for (const x of [-250, -60, 130]) wide([[x, -470], [x, -205]], 4);
  wide([[-357, -330], [290, -330]], 4);
  yield;
  village(-290, -690, 690, -480, 30);
  yield;
  village(-300, -445, 280, -205, 32);
  yield;
  for (const z of [640, 720, 800]) wide([[60, z], [410, z]], 4);
  yield;
  for (const x of [130, 230, 330]) wide([[x, 540], [x, 880]], 4);
  yield;
  village(62, 575, 410, 870, 31);
  yield;
  // Factories across the road and the warehouse behind the campus.
  for (const [x, z, w, d] of [[-470, -330, 70, 90], [-590, -330, 80, 90], [-480, -200, 85, 70], [-610, -190, 80, 60], [-500, -520, 90, 110], [-640, -500, 90, 90]]) {
    s.box(x - w / 2, z - d / 2, x + w / 2, z + d / 2, 0, 12, 0xeef1f3, 0xb9cbd8, WINDOWS, 9, 6);
    shadow(x - w / 2, z - d / 2, x + w / 2, z + d / 2, 12);
  }
  wide([[-361, -265], [-700, -265]], 6);
g.rect(292, -455, 585, 455, C.town);
  wide([[300, -470], [300, 540]], 10);
  for (const [a, b, c, d] of [[326, -430, 480, -300], [326, -270, 560, -150], [330, -115, 565, 30], [330, 70, 540, 215], [330, 255, 470, 335], [332, 352, 406, 440]]) {
    s.box(a, b, c, d, 0, 13, 0xf1f4f6, 0xd9d2c4, PLAIN);
    for (let z = b + 16; z < d - 4; z += 24) s.box(a + 1, z, c - 1, z + 0.8, 13, 13.4, 0xb8b1a2);
    for (let z = b + 8; z < d - 8; z += 12) s.box(a - 0.3, z, a, z + 7, 0, 5, 0x7f8c98);
    shadow(a, b, c, d, 13);
  }
  // Wild green land behind the campus, with its ponds.
  g.rect(-325, 246, 12, 520, 0xa9cf83);
  g.rect(12, 366, 288, 520, 0xb9d58d);
  for (const [x, z, r0, r1] of [[205, 425, 46, 30], [252, 470, 30, 34], [150, 480, 26, 18]]) {
    g.disc(x, z, r0 + 3, 0x8fbf70, 0, 22, r1 + 3);
    g.disc(x, z, r0, 0x4f9d8c, 0, 22, r1);
  }
  for (let i = 0; i < 46; i++) {
    const [x, z] = [-315 + R() * 320, 258 + R() * 250];
    trees.push(x, z, 1.1 + R() * 0.9, R());
  }
  yield;
  // Dabra Main Road, Kirpali Marg, the canal, and the main road over them.
  wide([[-350, -470], [820, -470]], 9);
  wide([[-363, 542], [300, 540], [820, 556], [1400, 580]], 11);
  wide([[368, 452], [368, 545]], 6);
  g.line([[900, -1200], [848, -212], [790, 730], [740, 1400]], 26, 0xdfe7cf);
  g.line([[900, -1200], [848, -212], [790, 730], [740, 1400]], 15, 0x7cc8ea, 0);
  g.line(main, 34, C.kerb);
  g.line(main, 30, C.road);
  g.line(main, 3.4, 0x9ccf7d);
  yield;
  for (let i = 0; i < main.length - 1; i++) {
    const off = (p: P2, d: number): P2 => [p[0] + d, p[1]];
    for (const d of [-8.4, 8.4]) g.dashes(off(main[i], d), off(main[i + 1], d), 0.5, 6, 8, C.white);
  }
  yield;
  for (let z = -640; z < 760; z += 26) trees.push(z < -574 ? -335 + (-574 - z) * 0.35 : z < -265 ? -359 + (z < -420 ? 12 : 0) : -361, z, 0.55, R());
  yield;
  for (let z = -560; z < 740; z += 34) if (Math.abs(z - 120) > 26 && Math.abs(z) > 24) trees.push(-384, z, 1.05 + R() * 0.3, R());

  // ======================================================================
  yield;
  // Campus ground
  // ======================================================================
  g.flat(pts([31, -34], [310, -34], [310, 443], [25, 436]), C.grass);
  g.flat(pts([310, 27], [759, -20], [748, 449], [310, 443]), C.grass);
  g.flat(pts([444, 442], [748, 446], [742, 580], [446, 566]), C.grass);
  yield;
  // Every place you can walk or drive, all in one plain look: a pale edge, then smooth grey. No road paint.
  const walks: [number, number, number, number][] = [
    // Ring road and gates.
    [17, 155, 725, 169], [437, 169, 734, 177], [45, 155, 54, 432], [45, 423, 734, 432], [725, 169, 734, 320], [17, 288, 55, 318], [45, -30, 54, 155], [725, 304, 775, 317],
    // Between the buildings.
    [118, 247, 126, 332], [118, 247, 263, 333], [265, 247, 273, 409], [340, 182, 348, 421], [263, 290, 350, 312], [120, 410, 340, 422], [331, 340, 348, 421],
    [347, 293, 437, 314], [418.6, 245, 437, 423], [418.6, 169, 425, 246], [437, 278, 668, 318], [556, 292, 566, 423], [437, 418, 734, 424],
    [585, 293, 725, 318], [654, 317, 664, 418], [652, 424, 730, 533], [664, 418, 742, 432], [348, 182, 412, 192], [417.2, 119, 424.8, 150],
    // Through and around the hostels.
    [460.5, 176, 468.5, 219], [460.5, 241, 468.5, 271], [458, 340, 500, 344.5], [460.5, 340, 468.5, 380], [458.5, 379.5, 475.5, 420],
    [525, 232, 532, 280], [562, 215, 589, 226], [581, 215, 588.5, 280], [611, 251, 643, 256.5], [611, 251, 616, 280], [710, 282, 718, 296], [710, 176, 718, 199], [561, 266, 588.5, 278], [624, 244, 631, 252], [641, 285, 648, 293], [532, 266, 547, 277], [581, 229, 596, 238],
  ];
  const back = pts([741, 314], [738.6, 430], [735.4, 571.5], [453, 558.5], [451.2, 427]);
  const EDGE = 0.75 / UNIT;
  yield;
  for (const [a, b, c, d] of walks) area(a - EDGE, b - EDGE, c + EDGE, d + EDGE, C.kerb);
  g.line(back, 9.4, C.kerb);
  yield;
  for (const [a, b, c, d] of walks) area(a, b, c, d, C.walk);
  g.line(back, 7.9, C.walk);
  yield;
  // Lawns between buildings, with the same pale edge.
  for (const [a, b, c, d] of [
    [130, 250, 172, 269], [179, 250, 206, 269], [212, 250, 249, 269], [305, 222, 338, 240], [308, 247, 336, 276],
    [301, 313, 314, 327], [321, 313, 334, 327], [301, 332, 314, 346], [321, 332, 334, 346], [295, 352, 308, 394],
    [412, 190, 417.6, 293], [412, 315, 417.6, 420], [349, 193, 358, 290], [509, 217, 523.5, 274], [533.5, 233, 538.5, 264], [564, 228, 579.5, 264],
    [590, 254, 610, 288], [500, 320, 533, 393], [674, 181, 702, 290], [621, 391, 652.5, 417], [664.5, 319, 734, 374], [613, 195, 641, 227],
  ]) {
    area(a - EDGE / 2, b - EDGE / 2, c + EDGE / 2, d + EDGE / 2, C.kerb);
    area(a, b, c, d, C.lawn);
  }
  yield;
  // Cricket ground, nets, food court, and the building site past it.
  area(72, 44, 308, 137, C.turf2);
  yield;
  {
    const [cx, cy] = [189, 90.5];
    for (let i = 0; i < 5; i++) g.disc(X(cx), Z(cy), 96 - i * 18.5, i % 2 ? C.turf2 : C.turf, 0, 52, 37.5 - i * 7);
    const edge: P2[] = [];
    for (let i = 0; i <= 64; i++) edge.push([X(cx) + Math.cos((i / 64) * 6.2832) * 91, Z(cy) + Math.sin((i / 64) * 6.2832) * 35.5]);
    g.line(edge, 0.7, C.white);
    area(cx - 14, cy - 2.6, cx + 14, cy + 2.6, C.sand);
    for (const x of [cx - 11, cx + 11]) {
      g.line([[X(x), Z(cy - 2.4)], [X(x), Z(cy + 2.4)]], 0.35, C.white);
      const w = x < cx ? x - 1.5 : x + 1.5;
      for (const d of [-0.4, 0, 0.4]) s.box(X(w) - 0.09, Z(cy) + d - 0.09, X(w) + 0.09, Z(cy) + d + 0.09, 0, 1.4, 0xf4d9a4);
    }
    // Scoreboard and a small shade for the batting side.
    lump(X(314), Z(46), X(319), Z(62), 2.4, 8, 0x2b3440, 0x46525f);
    for (const y of [48, 60]) s.box(X(316) - 0.25, Z(y) - 0.25, X(316) + 0.25, Z(y) + 0.25, 0, 2.4, 0x7d8894);
    lump(X(353), Z(115), X(374), Z(131), 0, 4.2, 0xe9eef2, 0x6fa3c9, WINDOWS, 4, 4.2);
  }
  yield;
  {
    const dirt = 0xe3c597;
    g.flat(pts([468, 34], [600, 20], [742, 2], [740, 151], [468, 151]), dirt);
    area(482, 112, 726, 128, 0xd2b184);
    for (const y of [116, 124]) g.line([[X(484), Z(y)], [X(724), Z(y)]], 0.9, 0xbf9c6e);
    g.flat(pts([508, 48], [560, 48], [560, 92], [508, 92]), 0xb98f62);
    g.flat(pts([512, 52], [556, 52], [556, 88], [512, 88]), 0xa67d53);
    for (let x = 518; x < 554; x += 11) for (let y = 57; y < 86; y += 9) {
      s.box(X(x) - 1, Z(y) - 1, X(x) + 1, Z(y) + 1, 0, 0.7, 0xb4afa6);
      for (const [i, j] of [[-0.5, -0.5], [0.5, 0.5], [0.5, -0.5], [-0.5, 0.5]]) s.box(X(x) + i - 0.07, Z(y) + j - 0.07, X(x) + i + 0.07, Z(y) + j + 0.07, 0.7, 3.6, 0xb5653a);
    }
    rising(578, 44, 632, 72, 4);
    rising(578, 72, 600, 102, 3);
    rising(662, 40, 716, 66, 2);
    crane(568, 64, 34, 40, 0.5);
    crane(648, 84, 28, 30, -2.5);
    heap(618, 92, 5, 0xd9b27a);
    heap(632, 97, 3.8, 0xb8b2a8);
    heap(500, 100, 4.4, 0xc79a67);
    heap(488, 60, 5.5, 0xc79a67);
    for (let i = 0; i < 4; i++) lump(X(672 + i * 9), Z(84), X(678 + i * 9), Z(94), 0, 1.4 + (i % 2) * 0.8, i % 2 ? 0xd1734c : 0xc8c3b9);
    // Site office, a digger and two trucks.
    lump(X(478), Z(132), X(494), Z(139), 0, 3.2, 0x3f9be2, 0xe9f4fb, WINDOWS, 3, 3.2);
    for (const [x, y] of [[610, 120], [690, 120]]) {
      lump(X(x) - 3.4, Z(y) - 1.3, X(x) + 1.6, Z(y) + 1.3, 0.9, 2.9, 0xffb81f, 0xc79a67);
      lump(X(x) + 1.8, Z(y) - 1.2, X(x) + 3.6, Z(y) + 1.2, 0.6, 2.9, 0xe8513f, 0xe8513f, GLASS, 2, 2.4);
    }
    lump(X(536) - 1.8, Z(100) - 1.4, X(536) + 1.8, Z(100) + 1.4, 0.8, 2.8, 0xffb81f);
    s.box(X(536) - 2.2, Z(100) - 1.6, X(536) + 2.2, Z(100) + 1.6, 0, 0.9, 0x39434f);
    s.box(X(536) - 0.3, Z(100) - 6, X(536) + 0.3, Z(100) - 1, 2.6, 3.3, 0xffb81f);
    s.box(X(536) - 0.7, Z(100) - 6.8, X(536) + 0.7, Z(100) - 5.6, 0.7, 3, 0x7d8894);
    fence([[468, 151], [468, 36], [740, 36], [740, 151]], { open: true });
    // Along the road the sheets are all green, and they run on right round Melting Pot, open only where its path goes in.
    fence([[740, 151], [447, 151], [447, 34], [408, 34], [408, 126], [415.5, 126]], green);
    fence([[426.5, 126], [447, 126]], green);
    // The road from Gate 2 runs straight to Zero Point: nothing turns off it on this side, where the building goes on.
    fence([[64, 208], [57, 205], [57, 172], [402, 172], [402, 181]], green);
  }
  area(311, 78, 337, 111, C.sand);
  yield;
  for (const y of [81, 91, 101]) {
    area(313, y, 335, y + 5, 0xb7d487);
    for (const e of [y - 1.5, y + 6.5]) {
      for (const x of [313, 324, 335]) s.box(X(x) - 0.12, Z(e) - 0.12, X(x) + 0.12, Z(e) + 0.12, 0, 3.6, 0x5b6673);
      s.box(X(313), Z(e) - 0.05, X(335), Z(e) + 0.05, 3.3, 3.6, 0x5b6673);
    }
  }
  area(412, 38, 442, 120, C.sand);
  // Melting Pot, as it stands: three shops across the far end look to its entrance, the
  // others stand along both sides and look in at the seats.
  shop("B2B", 413, 38.5, 423.5, 44, 0xe23d2e, "z");
  shop("BIG BEAR\nBITES", 424.5, 38.5, 433, 44, 0xf0542a, "z", { two: 0xff8a2b });
  shop("BBF", 434, 38.5, 441.5, 44, 0xff8a1f, "z", { two: 0xd8301f });
  yield;
  shop("BURRITO\nBRO", 412.5, 48.5, 418.5, 58, 0xffc22e, "x", { two: 0xf47a1f, ink: 0x8a3200 });
  shop("CAKE\nSHOP", 412.5, 59, 418.5, 68.5, 0x35a05f, "x");
  yield;
  (
    [
      ["PIZZA\nGALLERIA", 0xc8372c, {}],
      ["EGGSPERT", 0xffc531, {}],
      ["THE COFFEE\nVAULT", 0x17462f, { two: 0x14181a }],
      ["THE MOMO\nBOX", 0xffffff, { two: 0xe23d2e, ink: 0xd22f22 }],
      ["KOBY", 0xffffff, { two: 0x2f7fc1, ink: 0x1f6cb0 }],
      ["THE CHATPATA\nAFFAIR", 0xff7a33, {}],
    ] as const
  ).forEach(([word, c, more], i) => shop(word, 435.5, 48.5 + i * 11.9, 441.5, 59.5 + i * 11.9, c, "-x", more));
  yield;
  // A few long grey tables, a long bench on either side, and a way down the middle.
  for (const [x, y] of [[423.4, 58], [423.4, 84], [423.4, 110], [430.6, 58], [430.6, 84], [430.6, 110], [416, 84], [416, 110]]) {
    const [a, b] = [X(x), Z(y)];
    s.box(a - 0.5, b - 5.6, a + 0.5, b + 5.6, 0.7, 0.82, 0xb4bcc4);
    for (const k of [-4.6, 0, 4.6]) s.box(a - 0.35, b + k - 0.1, a + 0.35, b + k + 0.1, 0, 0.7, 0x7d868f);
    for (const k of [-1.15, 1.15]) {
      s.box(a + k - 0.26, b - 5.6, a + k + 0.26, b + 5.6, 0.38, 0.5, 0x98a1aa);
      for (const m of [-4.6, 0, 4.6]) s.box(a + k - 0.18, b + m - 0.1, a + k + 0.18, b + m + 0.1, 0, 0.38, 0x7d868f);
    }
    shadow(a - 1.4, b - 5.6, a + 1.4, b + 5.6, 0.6);
  }
  yield;
  // Zero Point: the circle everyone meets at.
  g.disc(X(421), Z(162), 17.5, C.walk, 0, 40);
  g.disc(X(421), Z(162), 12.5, C.plaza, 0, 36);
  s.tube(X(421), Z(162), 9, 9, 0, 0.8, 0xffffff, 26, C.turf);
  s.tube(X(421), Z(162), 5.4, 5.2, 0.8, 1.5, 0xffffff, 20, 0xf4594b);
  s.tube(X(421), Z(162), 3.4, 3.2, 1.5, 2.1, 0xffffff, 16, 0xffc531);
  s.tube(X(421), Z(162), 0.7, 0.35, 2.1, 7.4, 0xffffff, 8);
  s.ball(X(421), 8.2, Z(162), 1.25, 0xff7a33, LIT, 10, 7);
  shadow(X(421) - 0.5, Z(162) - 0.5, X(421) + 0.5, Z(162) + 0.5, 8);

  yield;
  // The boundary, all the way round: a cream wall on a dark foot, tiles along its top, a
  // pillar every few steps, and a clipped hedge on the campus side.
  const wallLine = (list: P2[]) => {
    for (let i = 0; i < list.length - 1; i++) {
      const [a, b] = [list[i], list[i + 1]];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
      const q = (p: P2, k: number, y: number) => [p[0] + n[0] * k, y, p[1] + n[1] * k];
      /** A long bar beside the line, from k0 to k1 across and y0 to y1 up. */
      const bar = (k0: number, k1: number, y0: number, y1: number, c: number, top = c) => {
        s.quad(q(a, k1, y0), q(b, k1, y0), q(b, k1, y1), q(a, k1, y1), [n[0], 0, n[1]], c);
        s.quad(q(b, k0, y0), q(a, k0, y0), q(a, k0, y1), q(b, k0, y1), [-n[0], 0, -n[1]], c);
        s.quad(q(a, k1, y1), q(b, k1, y1), q(b, k0, y1), q(a, k0, y1), [0, 1, 0], top);
      };
      bar(-0.75, 0.75, 0, 0.7, 0xb98a6a);
      bar(-0.5, 0.5, 0.7, 3, 0xfff0d8);
      bar(-0.95, 0.95, 3, 3.4, 0xc95f3c, 0xe07a4f);
      // The lines are drawn the same way round, so the campus is always on this side.
      bar(-3, -1.1, 0, 1.3, 0x3f9a4b, 0x55b45c);
      const many = Math.max(1, Math.round(l / 17));
      for (let j = i ? 1 : 0; j <= many; j++) {
        const [x, z] = [a[0] + ((b[0] - a[0]) * j) / many, a[1] + ((b[1] - a[1]) * j) / many];
        s.box(x - 1.3, z - 1.3, x + 1.3, z + 1.3, 0, 4.4, 0xfff0d8, 0xffffff);
      }
      sh.flat([a, b, [b[0] + 3.4 * SX, b[1] + 3.4 * SZ], [a[0] + 3.4 * SX, a[1] + 3.4 * SZ]], 0);
    }
  };
  wallLine(pts([31, -34], [28.5, 152]));
  wallLine(pts([28.4, 172], [26.6, 286]));
  wallLine(pts([26.3, 320], [25, 436], [444, 443], [446, 566], [742, 580], [749, 319]));
  wallLine(pts([749.4, 302], [759, -20], [600, 0], [310, 27], [310, -34], [31, -34]));
  yield;
  // Gate 1 has the big flat canopy.
  for (const y of [290, 318]) for (const x of [25, 39.5]) s.tube(X(x), Z(y), 0.75, 0.75, 0, 7.4, 0xffffff, 10);
  lump(X(21.5), Z(285), X(42.5), Z(322), 7.4, 8.7, 0xf3f6f8, 0x4d5b69);
  s.box(X(21.3), Z(285), X(21.5), Z(322), 7.6, 8.5, 0xff7a33);
  s.box(X(42.5), Z(285), X(42.7), Z(322), 7.6, 8.5, 0xff7a33);
  yield;
  for (const y of [293, 306]) for (let i = 0; i < 9; i++) s.box(X(33) - 0.08, Z(y + i) - 0.08, X(33) + 0.08, Z(y + i) + 0.08, 0, 2.4, C.dark);
  yield;
  for (const y of [293, 306]) s.box(X(33) - 0.1, Z(y), X(33) + 0.1, Z(y + 8.2), 2.2, 2.45, C.dark);
  lump(X(30), Z(276), X(44), Z(286), 0, 4.2, 0xfff6e8, 0x4d5b69, GLASS, 3, 4.2);
  yield;
  for (const [x, y] of [[28.5, 162], [749.2, 310.5]]) {
    for (const d of [-9.4, 9.4]) lump(X(x) - 1, Z(y + d) - 1, X(x) + 1, Z(y + d) + 1, 0, 6, 0xfff3e0, 0xd9704b);
    s.box(X(x) - 0.7, Z(y - 9.4), X(x) + 0.7, Z(y + 9.4), 5, 6.3, 0xff7a33);
  }
  yield;
  // Gates 2 and 3 stay shut: two steel leaves from pillar to pillar.
  for (const [gx, gy] of [[28.5, 162], [749.2, 310.5]]) {
    const [x, a, b] = [X(gx), Z(gy - 8.2), Z(gy + 8.2)];
    const m = (a + b) / 2;
    lump(x - 0.16, a, x + 0.16, b, 0, 5, 0x4d5b69);
    for (const [p, q] of [[a + 0.5, m - 0.25], [m + 0.25, b - 0.5]]) for (const y of [0.5, 2, 3.5]) for (const k of [-0.24, 0.24]) s.box(x + k - 0.06, p, x + k + 0.06, q, y, y + 1.2, 0x62717f);
    for (const k of [-0.4, 0.4]) s.box(x + k - 0.1, m - 0.8, x + k + 0.1, m + 0.8, 2.2, 3, 0xf2453b);
  }
  yield;
  // Inside it, on the left, a road runs on to the end of the boundary. Students may not use it.
  {
    const [a, c, z] = [X(44.4), X(54.6), Z(148)];
    for (const x of [a, c]) s.tube(x, z, 0.32, 0.32, 0, 2.2, 0xffffff, 8, 0xf2453b);
    for (let i = 0; i < 8; i++) for (const y of [0.7, 1.5]) s.box(a + ((c - a) * i) / 8, z - 0.12, a + ((c - a) * (i + 1)) / 8, z + 0.12, y, y + 0.42, i % 2 ? 0xffffff : 0xf2453b);
    const m = (a + c) / 2;
    for (const k of [-1.1, 1.1]) s.box(m + k - 0.08, z - 0.1, m + k + 0.08, z + 0.1, 0, 4.4, 0x56616e);
    s.box(m - 1.5, z + 0.1, m + 1.5, z + 0.3, 2.5, 4.6, 0xf2453b);
    s.box(m - 1, z + 0.3, m + 1, z + 0.42, 3.35, 3.75, 0xffffff);
    shadow(a, z - 0.2, c, z + 0.2, 2);
  }

  // ======================================================================
  yield;
  // Buildings
  // ======================================================================
  yield;
  // O Block is still going up: one closed site between the road inside Gate 1 and the hangar.
  area(62, 206, 117, 384, 0xe3c597);
  yield;
  rising(80, 212, 112, 244, 4);
  yield;
  rising(88, 244, 108, 276, 3);
  yield;
  rising(80, 276, 112, 316, 2);
  yield;
  rising(88, 316, 108, 348, 3);
  yield;
  rising(80, 348, 112, 380, 3);
  yield;
  heap(71, 228, 4, 0xd9b27a);
  heap(71, 300, 3.6, 0xd9b27a);
  heap(70, 364, 3.2, 0xb8b2a8);
  boards(64, 208, 116, 383);
  yield;
  // Grass on the left of O Block, a car park on its right.
  area(58, 180, 116, 202, C.lawn);
  yield;
  for (const [x, y] of [[66, 192], [80, 187], [94, 193], [108, 188]]) tree(x, y, 0.95);
  yield;
  // Car park.
  for (const [y0, y1] of [[386, 407]]) {
    area(58, y0, 116, y1, 0xb9bfc6);
    for (let x = 60; x <= 114; x += 4.5) for (const y of [y0 + 1, y1 - 7]) g.line([[X(x), Z(y)], [X(x), Z(y + 6)]], 0.25, C.white);
    for (let x = 62.2; x < 113; x += 4.5) for (const y of [y0 + 4, y1 - 4]) if (R() < 0.62) car(x, y, [0xffffff, 0xe8513f, 0x3f7fc1, 0x4a5563, 0xffc531, 0xd4dbe1][Math.floor(R() * 6)], false);
  }
  yield;
  // P and N, facing each other across the lawn.
  block(130, 211, 263, 246, 19, C.study);
  yield;
  block(175, 185, 217, 211, 19, C.study);
  sign("P", 190, 228, 19, 24);
  yield;
  block(130, 332, 263, 367, 19, C.study);
  yield;
  block(175, 367, 217, 404, 19, C.study);
  sign("N", 200, 350, 19, 24);
  yield;
  for (const [x0, x1] of [[131, 164], [228, 261]])
    for (const [y0, y1] of [[187, 208], [383, 403]]) {
      lump(X(x0), Z(y0), X(x1), Z(y1), 0, 8, 0xf6f1e8, 0xffffff, WINDOWS, 5, 4);
      s.box(X(x0) - 0.3, Z(y0) - 0.3, X(x1) + 0.3, Z(y1) + 0.3, 8, 8.7, 0xffffff);
      for (let i = 1; i < 6; i++) s.box(X(x0) + i * 4.7 - 0.12, Z(y0), X(x0) + i * 4.7 + 0.12, Z(y1), 8.7, 8.85, 0xdfe4e8);
    }
  yield;
  // Q and L, also being built.
  g.flat(pts([274, 183], [334, 183], [334, 210], [304, 210], [304, 289], [274, 289]).slice(0, 4), 0xe3c597);
  area(274, 208, 304, 289, 0xe3c597);
  area(304, 208, 334, 220, 0xe3c597);
  yield;
  rising(277, 188, 330, 207, 4);
  yield;
  rising(277, 207, 301, 284, 4);
  yield;
  crane(311, 216, 32, 30, 2.4);
  yield;
  fence([[274, 184], [334, 184], [334, 220], [304, 220], [304, 289], [274, 289]]);
  yield;
  // The German hangar: a long white tent.
  {
    const [a, b, c, d] = [X(137), Z(279), X(242), Z(318)];
    const [cz, r] = [(b + d) / 2, (d - b) / 2];
    const n = 12;
    for (let i = 0; i < n; i++) {
      const [p, q] = [(i / n) * Math.PI, ((i + 1) / n) * Math.PI];
      const m = (p + q) / 2;
      const at = (t: number) => [cz + Math.cos(t) * r, 2.6 + Math.sin(t) * 9.6];
      const [e, f] = [at(p), at(q)];
      for (let k = 0; k < 7; k++) {
        const [x0, x1] = [a + ((c - a) * k) / 7, a + ((c - a) * (k + 1)) / 7];
        s.quad([x0, e[1], e[0]], [x1, e[1], e[0]], [x1, f[1], f[0]], [x0, f[1], f[0]], [0, Math.sin(m), Math.cos(m)], k % 2 ? 0xf1ece2 : 0xffffff);
      }
      for (const [x, nx] of [[a, -1], [c, 1]]) {
        const o = [x, 2.6, cz];
        const t = [[x, e[1], e[0]], [x, f[1], f[0]]];
        for (const w of [o, ...t]) s.v(w[0], w[1], w[2], nx, 0, 0, 0xf7f3ea);
      }
    }
    s.box(a, b, c, d, 0, 2.7, 0xf7f3ea);
    s.box(a - 0.2, cz - 5, a, cz + 5, 0, 5, 0x46525f);
    shadow(a, b + 2, c, d - 2, 10);
  }
  yield;
  // M Block.
  block(273, 314, 294.5, 408, 17, C.teal);
  yield;
  block(294.5, 395, 309, 408, 13, C.teal, WINDOWS, C.wall, 0);
  yield;
  block(309, 352, 331, 408, 17, C.teal);
  name("PAID MESS", X(283.7), Z(361), 17, 33);
  yield;
  // The paid mess is its ground floor.
  s.box(X(272.2), Z(316), X(273), Z(406), 0, 4, 0xfff8ec, 0xe8513f, GLASS, 3, 4);
  yield;
  for (let i = 0; i < 26; i++) s.quad([X(273), 4.3, Z(316) + i * 2.95], [X(273), 4.3, Z(316) + (i + 1) * 2.95], [X(273) - 2.6, 3.2, Z(316) + (i + 1) * 2.95], [X(273) - 2.6, 3.2, Z(316) + i * 2.95], [-0.4, 0.9, 0], i % 2 ? 0xffffff : 0xe8513f);
  name("LRC", X(320), Z(380), 17, 32);
  yield;
  for (let i = 0; i < 4; i++) table(298 + (i % 2) * 8, 362 + Math.floor(i / 2) * 18, [0xe8513f, 0xffc531][i % 2]);
  yield;
  // A Block, with the library inside it, then B: two solid blocks.
  block(358, 191, 412, 293, 21, C.blue);
  yield;
  block(358, 315, 412, 420, 21, C.blue);
  sign("A", 385, 222, 21, 34);
  sign("B", 385, 348, 21, 34);
  for (const y of [262, 388]) {
    s.box(X(378), Z(y - 9), X(392), Z(y + 9), 21, 22.1, C.rim);
    s.box(X(379.2), Z(y - 7.8), X(390.8), Z(y + 7.8), 22.1, 22.5, 0x8ecdf2, 0xa9dcf7, GLASS, 3, 0.5);
  }
  // Between the two there is no building: tall white pillars carry a few thin beams, and people walk through.
  for (const x of [366, 378.5, 391.5, 404]) {
    for (const y of [297.5, 310.5]) {
      s.box(X(x) - 0.65, Z(y) - 0.65, X(x) + 0.65, Z(y) + 0.65, 0, 19.6, 0xffffff);
      shadow(X(x) - 0.65, Z(y) - 0.65, X(x) + 0.65, Z(y) + 0.65, 19.6);
    }
    big.box(X(x) - 0.55, Z(293), X(x) + 0.55, Z(315), 19.6, 20.8, C.rim);
    shadow(X(x) - 0.55, Z(293), X(x) + 0.55, Z(315), 20.8, 19.6);
  }
  for (const y of [297.5, 310.5]) big.box(X(366) - 0.55, Z(y) - 0.55, X(404) + 0.55, Z(y) + 0.55, 19.6, 20.8, C.rim);
  s.box(X(371), Z(188.5), X(399), Z(191), 0, 14, 0x8ecdf2, 0xe9f4fb, GLASS, 3, 3.5);
  yield;
  // Hostels: every wing equally thick and equally tall.
  for (const [id, parts] of Object.entries(HOSTELS)) {
    for (const [a, b, c, d] of parts) block(a, b, c, d, 23.1, C.hostel, ROOMS, 0xfff8ec, 1, HOLES[id]);
    const [a, b, c, d] = parts[parts.length - 1];
    sign(id, (a + c) / 2, (b + d) / 2, 23.1, 17);
  }
  yield;
  // H Block is a cross, not a box.
  block(702, 376, 722, 387, 19.8, C.hostel, ROOMS, 0xfff8ec, 0);
  block(692, 387, 732, 405, 19.8, C.hostel, ROOMS, 0xfff8ec);
  block(702, 405, 722, 416, 19.8, C.hostel, ROOMS, 0xfff8ec, 0);
  sign("H", 712, 396, 19.8, 15);
  yield;
  // Small courts beside the rooms.
  court(471, 245, 484, 267, 0xd2483c, "z", 0x2f6fb5);
  yield;
  court(474, 345.5, 491, 356, 0xd2483c, "x", 0x2f6fb5);
  yield;
  // Rangeela Lounge: the front of C6's ground floor, every colour on its wall. Its way in is by the side doors.
  {
    const [a, z, c] = [X(540), Z(287), X(562)];
    s.box(a + 0.4, z, c - 0.4, z + 0.25, 0.2, 3.7, 0x8ecdf2, 0x8ecdf2, GLASS, 2.2, 3.5);
    const hues = [0xf2453b, 0xff7a33, 0xffc531, 0x2fa79b, 0x4a9fe6, 0xf07aa0];
    for (let i = 0; i < 12; i++) s.box(a + ((c - a) * i) / 12, z, a + ((c - a) * (i + 1)) / 12, z + 0.4, 3.7, 5.1, hues[i % 6]);
    for (const [x, k] of [[a, -1], [c, 1]]) for (let i = 0; i < 5; i++) s.box(Math.min(x, x + 0.35 * k), Z(276.5) + i * 1.7, Math.max(x, x + 0.35 * k), Z(276.5) + (i + 1) * 1.7, 3.7, 5.1, hues[(i + 2) % 6]);
    for (let i = 0; i < 9; i++) s.ball(a + 1 + (i * (c - a - 2)) / 8, 5.4, z + 0.3, 0.22, 0xffe3a0, LIT, 6, 4);
    name("RANGEELA", (a + c) / 2, Z(278), 23.1, 15, "z");
  }
  yield;
  // The stage in the yard between C4, C5 and C6.
  {
    const [a, b, c, d] = [X(520), Z(218.5), X(537), Z(231)];
    lump(a, b, c, d, 0, 1.2, 0xb5543c, 0xd9704b);
    s.box(a + 0.5, b + 0.4, c - 0.5, b + 0.8, 1.2, 6.2, 0x2b3a55);
    for (const x of [a + 0.4, c - 0.4]) for (const z of [b + 0.5, d - 0.5]) s.box(x - 0.18, z - 0.18, x + 0.18, z + 0.18, 1.2, 6.6, 0xd5d9dd);
    for (const z of [b + 0.5, d - 0.5]) s.box(a, z - 0.2, c, z + 0.2, 6.4, 6.8, 0xd5d9dd);
    for (const x of [a + 0.4, c - 0.4]) s.box(x - 0.2, b + 0.5, x + 0.2, d - 0.5, 6.4, 6.8, 0xd5d9dd);
    for (let i = 0; i < 5; i++) s.ball(a + 1.8 + (i * (c - a - 3.6)) / 4, 6.1, d - 0.5, 0.38, [0xffc531, 0xf2453b, 0x4a9fe6][i % 3], LIT, 7, 5);
    for (const k of [0, 1]) s.box((a + c) / 2 - 2, d + k * 0.7, (a + c) / 2 + 2, d + 0.7 + k * 0.7, 0, 0.8 - k * 0.4, 0xe4dccb);
    for (const x of [a + 1.6, c - 1.6]) s.box(x - 0.7, d - 2.2, x + 0.7, d - 1.2, 1.2, 3.4, 0x1d2329);
    shadow(a, b, c, b + 0.8, 6.4);
    name("STAGE", (a + c) / 2, (b + d) / 2 + 0.4, 1.2, 10, "z");
  }
  yield;
  // On its left, in front of C4: the small spot where birthday cakes are cut.
  {
    const [a, b] = [X(514), Z(240)];
    s.tube(a, b, 3.1, 3.1, 0, 0.3, 0xffffff, 18, 0xffd9c7);
    s.tube(a, b, 1.1, 1.1, 0.3, 1.2, 0xffffff, 12, 0xfff3e0);
    s.tube(a, b, 0.8, 0.8, 1.2, 1.75, 0xf59bb0, 12, 0xffffff);
    s.tube(a, b, 0.5, 0.5, 1.75, 2.2, 0xffffff, 12, 0xf59bb0);
    s.tube(a, b, 0.07, 0.07, 2.2, 2.7, 0xffc531, 5);
    s.ball(a, 2.85, b, 0.16, 0xffb52e, LIT, 6, 4);
    for (let i = 0; i <= 10; i++) {
      const t = (i / 10) * Math.PI;
      s.ball(a + Math.cos(t) * 2.7, 0.7 + Math.sin(t) * 3.5, b - 2.2, 0.5, [0xf2453b, 0xffc531, 0x4a9fe6, 0xffffff][i % 4], PLAIN, 7, 5);
    }
  }
  yield;
  // Under D3 to the laundry, which leans on D4.
  shop("LAUNDRY", 468.5, 385, 476, 408, 0x3f9be2, "-x");
  yield;
  for (const y of [388, 393, 398]) s.box(X(462) - 0.05, Z(y), X(462) + 0.05, Z(y + 3), 0.9, 2.2, y % 2 ? 0xffffff : 0xffc531);
  yield;
  // Southern Stories, on the corner of D1.
  area(483.5, 318, 499, 344.5, C.plaza);
  yield;
  shop("SOUTHERN STORIES", 483.4, 325, 490, 340, 0xe08a1e, "x");
  yield;
  for (const y of [324, 331, 338]) table(495.5, y, y === 331 ? 0xffffff : 0xe08a1e);
  yield;
  court(617, 257.5, 641, 269, 0x2f9c74, "x", 0x39ad82);
  yield;
  // The mess: the big hall, a wing on its left with a garden above it, and a smaller hall below that opens
  // onto a terrace of umbrellas.
  block(588, 329, 652, 389, 10, C.mess, GLASS, 0xfff1dc);
  block(566, 370, 588, 389, 7, 0xd84a3b, GLASS, 0xfff1dc, 0);
  block(588, 389, 609, 412, 7, 0xd84a3b, GLASS, 0xfff1dc, 0);
  block(609, 391, 620, 403, 4.5, 0xf3b9a8, GLASS, 0xfff1dc, 0);
  s.box(X(594), Z(326.4), X(646), Z(329), 4, 4.6, 0xffc531);
  name("MESS", X(614), Z(357), 10, 42);
  yield;
  // Kitchen side: coolers and exhausts in a row along the right edge of the roof.
  for (let i = 0; i < 7; i++) s.box(X(645), Z(335 + i * 7.2), X(649.5), Z(339.5 + i * 7.2), 10, 11.8, 0xe7ecef, 0xc3ccd3);
  for (const y of [338, 352, 366]) {
    s.tube(X(641), Z(y), 0.7, 0.7, 10, 12.6, 0x9aa5af, 8);
    s.ball(X(641), 12.7, Z(y), 0.85, 0xc9d2d9);
  }
  // The garden in the corner of the L: raised beds, trees, a sunken court.
  area(567, 330, 586.5, 368.5, C.lawn);
  area(569, 340, 585, 342.5, C.walk);
  area(569, 353, 585, 355.5, C.walk);
  area(575, 357.5, 586, 367, 0x9fb2bd);
  g.frame(X(575), Z(357.5), X(586), Z(367), 0.5, C.white);
  for (const [x, y] of [[571, 334], [582, 335], [571, 348], [582, 348], [571, 362]]) tree(x, y, 0.8);
  // The terrace.
  area(588, 412.5, 609, 418, C.plaza);
  for (let i = 0; i < 10; i++) {
    const [a, b] = [X(590.5 + (i % 5) * 4), Z(i < 5 ? 414 : 417)];
    s.tube(a, b, 0.8, 0.8, 0.75, 0.9, 0xffffff, 8);
    s.tube(a, b, 1.35, 0.02, 2.2, 2.9, i % 2 ? 0xffffff : 0xe8513f, 8);
    s.tube(a, b, 0.07, 0.07, 0, 2.3, 0x8d99a5, 4);
  }
  // A small pale-blue shed by the road.
  lump(X(635), Z(397), X(646), Z(414), 0, 3.6, 0xf2f5f7, 0x8fb3dc);
  yield;
  // Quench stands on its own, between the mess and H Block.
  area(664, 380, 689, 419, C.plaza);
  yield;
  shop("QUENCH", 668, 384, 676, 402, 0xf2a900, "x");
  yield;
  for (const y of [385, 393, 401]) table(680.5, y, 0xffc531);
  yield;
  for (const y of [389, 397]) table(685.5, y, 0xffffff);
  yield;
  // Shops.
  shop("DOMINO'S", 149, 327.5, 167, 333, 0x1f6fb8, "-z");
  yield;
  shop("INFINITY", 144, 366.5, 166, 373, 0x2b3440, "z");
  yield;
  for (const x of [147, 155, 163]) table(x, 377, 0xffc531);
  yield;
  shop("GREENOX", 240, 245.5, 262, 252, 0x2c9a56, "z");
  yield;
  for (const x of [243, 251, 259]) table(x, 256, 0x7fce8f);
  yield;
  shop("SUBWAY", 244, 327.5, 262, 333, 0x2c9a56, "-z");
  yield;
  // Snap Eats and HOC, with round benches under small umbrellas between them and B Block.
  area(331, 346, 358, 394, C.plaza);
  yield;
  for (const [word, y, c, other] of [["SNAP EATS", 350, 0xe8513f, 0xffffff], ["HOC", 374, 0x2b3440, 0xffc531]] as const) {
    shop(word, 340, y, 346.8, y + 15, c, "x");
    for (let i = 0; i < 5; i++) {
      const [a, b] = [X(i % 2 ? 355.4 : 351.2), Z(y + 0.6 + i * 3.6)];
      s.tube(a, b, 1.35, 1.35, 0, 0.5, 0xd9a066, 12, 0xeec08a);
      s.tube(a, b, 0.75, 0.75, 0.5, 0.95, 0xffffff, 10);
      s.tube(a, b, 0.07, 0.07, 0.9, 2.3, 0x8d99a5, 4);
      s.tube(a, b, 1.35, 0.02, 2.1, 2.8, i % 2 ? other : c === 0x2b3440 ? 0xff7a33 : c, 8);
      sh.disc(a + 2.2 * SX, b + 2.2 * SZ, 1.35, 0, 0, 8);
    }
  }
  yield;
  shop("HOTSPOT", 489, 276, 512, 283, 0xe8513f, "z");
  yield;
  for (let i = 0; i < 5; i++) table(489 + i * 6, 288, [0xe8513f, 0xffffff, 0xffc531][i % 3]);
  yield;
  // The tuck shop is C7's own ground floor: glass, a striped awning, and the hostel door on its right.
  {
    const [a, b, c] = [X(563.5), Z(215), X(579.5)];
    s.box(a, b, c, b + 0.4, 0, 3.8, 0xfff8ec, 0xff7a33, GLASS, 2.4, 3.8);
    lump(a - 0.3, b, c + 0.3, b + 3.4, 3.8, 4.3, 0xff7a33, 0xff7a33);
    for (let i = 0; i < 10; i++) {
      const [p, q] = [a - 0.3 + ((c - a + 0.6) * i) / 10, a - 0.3 + ((c - a + 0.6) * (i + 1)) / 10];
      s.quad([p, 4.2, b + 3.4], [q, 4.2, b + 3.4], [q, 3.1, b + 4.6], [p, 3.1, b + 4.6], [0, 0.7, 0.7], i % 2 ? 0xffffff : 0xff7a33);
    }
    name("TUCK SHOP", (a + c) / 2, b + 1.8, 4.3, 7.4, "z");
  }
  lump(X(432.6), Z(197), X(437), Z(210), 0, 5, 0xffffff, 0xe8513f, GLASS, 3, 5);
  s.box(X(432), Z(202.7), X(432.6), Z(204.3), 5.4, 8.4, 0xe8513f);
  s.box(X(432), Z(203.5) - 1.5, X(432.6), Z(203.5) + 1.5, 6.4, 7.4, 0xe8513f);

  yield;
  for (const [x, y] of [[315, 254], [329, 268], [328, 252]]) tree(x, y, 0.9);
  yield;
  for (const [x, y] of [[307, 320], [327, 320], [307, 339], [327, 339]]) tree(x + 0.5, y, 0.95);

  // ======================================================================
  yield;
  // Sports
  // ======================================================================
  yield;
  for (let i = 0; i < 8; i++) area(489 + i * 17, 440, 506 + i * 17, 542, i % 2 ? C.turf : C.turf2);
  yield;
  {
    const [a, b, c, d] = [X(494), Z(446), X(620), Z(537)];
    const m = (b + d) / 2;
    g.frame(a, b, c, d, 0.5, C.white);
    g.line([[(a + c) / 2, b], [(a + c) / 2, d]], 0.5, C.white);
    g.ring((a + c) / 2, m, 9.1, 0.5, C.white);
    for (const [x, k] of [[a, 1], [c, -1]]) {
      g.frame(Math.min(x, x + 15 * k), m - 18, Math.max(x, x + 15 * k), m + 18, 0.5, C.white);
      g.frame(Math.min(x, x + 5 * k), m - 8, Math.max(x, x + 5 * k), m + 8, 0.5, C.white);
      for (const z of [m - 3.6, m + 3.6]) s.box(x - 0.14, z - 0.14, x + 0.14, z + 0.14, 0, 2.6, 0xffffff);
      s.box(x - 0.14, m - 3.6, x + 0.14, m + 3.6, 2.4, 2.7, 0xffffff);
      s.quad([x - 1.8 * k, 0, m - 3.6], [x - 1.8 * k, 0, m + 3.6], [x, 2.5, m + 3.6], [x, 2.5, m - 3.6], [-k * 0.8, 0.6, 0], 0xe6edf2);
    }
  }
  yield;
  // Long blue benches down the side by the courts, two steps high.
  for (let i = 0; i < 4; i++) {
    const [a, c] = [X(495 + i * 31.6), X(495 + i * 31.6 + 29)];
    lump(a, Z(539.2), c, Z(540.6), 0, 0.6, 0x2f7fc1, 0x4a9fe6);
    lump(a, Z(540.6), c, Z(542.2), 0, 1.3, 0x2467ab, 0x4a9fe6);
  }
  yield;
  // The power house: a long grey block with vents, exhausts and transformers.
  {
    const [a, b, c, d] = [X(467.5), Z(446), X(480), Z(540)];
    area(465, 443, 484, 543, 0xc9ccd0);
    lump(a, b, c, d, 0, 8, 0xa7adb4, 0x8b929a);
    for (const [p, q, t, u] of [[a - 0.2, b - 0.2, c + 0.2, b + 0.6], [a - 0.2, d - 0.6, c + 0.2, d + 0.2], [a - 0.2, b, a + 0.6, d], [c - 0.6, b, c + 0.2, d]]) s.box(p, q, t, u, 7.8, 8.7, 0xc3c8cd);
    for (let i = 0; i < 9; i++) {
      const z = b + 4 + i * 8.9;
      for (const x of [a - 0.12, c]) {
        if (i % 3 === 1) s.box(x, z, x + 0.12, z + 4.4, 0, 4.6, 0x59636e);
        else for (let k = 0; k < 4; k++) s.box(x, z, x + 0.12, z + 4.2, 3.4 + k * 0.7, 3.75 + k * 0.7, 0x6f7983);
      }
    }
    for (const y of [454, 467, 526]) {
      s.tube(a + 1.9, Z(y), 0.75, 0.75, 8, 13, 0x6f7983, 9, 0x3a434d);
      s.tube(a + 1.9, Z(y), 0.9, 0.9, 11.6, 12.2, 0xf2453b, 9);
      shadow(a + 1.3, Z(y) - 0.6, a + 2.5, Z(y) + 0.6, 13);
    }
    for (const y of [460, 474, 518, 532]) {
      s.box(c - 7, Z(y) - 1, c - 1.4, Z(y) + 5, 8, 9.7, 0xe3e6e9, 0xd5d9dd);
      for (const [k, l] of [[-5.6, 0.6], [-2.8, 0.6], [-5.6, 3.4], [-2.8, 3.4]]) s.tube(c + k, Z(y) + l, 1.05, 1.05, 9.7, 9.95, 0x59636e, 9, 0x39434f);
    }
    name("POWER", (a + c) / 2, Z(496), 8, 20);
    // The yellow sign everyone knows.
    for (const y of [480, 508]) {
      s.box(c + 0.05, Z(y) - 1.1, c + 0.2, Z(y) + 1.1, 5, 7.2, 0xffc531);
      s.quad([c + 0.24, 6.9, Z(y) + 0.2], [c + 0.24, 6, Z(y) - 0.5], [c + 0.24, 5.9, Z(y)], [c + 0.24, 6.1, Z(y) + 0.3], [1, 0, 0], 0x15171c);
      s.quad([c + 0.24, 6.2, Z(y) - 0.1], [c + 0.24, 6.1, Z(y) + 0.55], [c + 0.24, 5.3, Z(y) - 0.2], [c + 0.24, 5.9, Z(y)], [1, 0, 0], 0x15171c);
    }
    // Transformers in a small yard at the end.
    for (const y of [444, 542]) for (const x of [470, 476]) {
      s.box(X(x) - 1.1, Z(y) - 0.7, X(x) + 1.1, Z(y) + 0.7, 0.3, 2.4, 0x7d8894);
      for (const k of [-0.6, 0, 0.6]) s.tube(X(x) + k, Z(y), 0.16, 0.12, 2.4, 3.2, 0xd98b66, 6);
    }
  }
  yield;
  for (const [x, y] of [[486, 437], [628, 437], [486, 545], [628, 545]]) {
    s.tube(X(x), Z(y), 0.3, 0.2, 0, 17, 0x7d8894, 6);
    s.box(X(x) - 1.8, Z(y) - 0.4, X(x) + 1.8, Z(y) + 0.4, 16.4, 18.4, 0xf3f6f8);
    shadow(X(x) - 0.2, Z(y) - 0.2, X(x) + 0.2, Z(y) + 0.2, 17);
  }
  yield;
  for (const [a, c] of [[505, 541], [567, 621]]) {
    const n = a === 505 ? 2 : 3;
    for (let i = 0; i < n; i++) court(a + ((c - a) * i) / n + 0.6, 544, a + ((c - a) * (i + 1)) / n - 0.6, 553.5, 0x2f7fc1, "x");
  }
  yield;
  for (const [y0, y1] of [[445, 487], [491, 533]]) {
    court(631, y0, 652.5, y1, 0x3b8fcb, null, 0xf0904a);
    const [cx, a, b] = [X(641.7), Z(y0), Z(y1)];
    g.line([[X(632.5), (a + b) / 2], [X(651), (a + b) / 2]], 0.28, C.white);
    g.ring(cx, (a + b) / 2, 2.4, 0.28, C.white);
    g.ring(cx, a + 2, 7, 0.28, C.white, 0.05, 3.09, 20);
    g.ring(cx, b - 2, 7, 0.28, C.white, 3.19, 6.23, 20);
    for (const [z, k] of [[a + 1.4, 1], [b - 1.4, -1]]) {
      s.tube(cx, z, 0.16, 0.16, 0, 3.4, 0x56616e, 5);
      s.box(cx - 1, z + 0.5 * k - 0.08, cx + 1, z + 0.5 * k + 0.08, 2.8, 4.1, 0xffffff);
      s.tube(cx, z + 1.1 * k, 0.45, 0.45, 2.95, 3.08, 0xff7a33, 8);
    }
  }
  yield;
  block(657, 439, 680, 530, 15, C.sport);
  yield;
  block(680, 450, 696, 530, 12, C.sport, GLASS);
  yield;
  block(696, 450, 727, 475, 12, C.sport);
  sign("K", 668.5, 470, 15, 17);
  sign("GYM", 688, 505, 12, 12);
  area(699, 484, 729, 524, 0xf7ead0);
  area(702, 489, 725, 520, 0x3fb3df, WATER);
  g.frame(X(702), Z(489), X(725), Z(520), 0.8, C.white);
  yield;
  for (let i = 1; i < 5; i++) g.dashes([X(702 + i * 4.6), Z(490)], [X(702 + i * 4.6), Z(519)], 0.3, 1.6, 1, i % 2 ? 0xf4594b : 0xffffff);
  yield;
  for (let i = 0; i < 4; i++) table(726.6, 490 + i * 9, [0xffc531, 0xffffff][i % 2]);
  yield;
  for (let i = 0; i < 3; i++) court(633 + i * 29, 536, 660 + i * 29, 552.5, 0x1f5fae, "x", 0x2f7fc1);
  yield;
  for (const [y0, y1] of [[210, 223], [230.5, 243.5], [251, 264]]) {
    court(676, y0, 701, y1, 0x2467ab, "x", 0x3f8fd6);
    for (const x of [676, 701]) s.box(X(x) - 0.08, Z(y0), X(x) + 0.08, Z(y1), 2.7, 2.95, 0x33404f);
    for (const x of [676, 701]) for (const y of [y0, (y0 + y1) / 2, y1]) s.box(X(x) - 0.1, Z(y) - 0.1, X(x) + 0.1, Z(y) + 0.1, 0, 2.95, 0x33404f);
  }
  yield;
  court(692, 321, 720.5, 350, 0x2f7fc1, "x", 0xf0904a);
  yield;
  court(665, 322, 689, 343.5, 0x2f9c74, "x", 0x39ad82);
  yield;
  court(665, 345.5, 689, 367, 0x2f9c74, "x", 0x39ad82);
  yield;
  // The open gym: its own rubber floor, a low fence with one way in, and a full set of machines.
  {
    const [a, b, c, d] = [X(691.5), Z(354), X(721.5), Z(370)];
    g.rect(a, b, c, d, 0xffd45c);
    g.frame(a + 0.5, b + 0.5, c - 0.5, d - 0.5, 0.25, C.white);
    const rail = (x0: number, z0: number, x1: number, z1: number) => {
      const l = Math.hypot(x1 - x0, z1 - z0);
      const n = Math.max(1, Math.round(l / 2.2));
      for (let i = 0; i <= n; i++) {
        const [x, z] = [x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n];
        s.box(x - 0.09, z - 0.09, x + 0.09, z + 0.09, 0, 1.75, 0x2c8a63);
      }
      for (const y of [0.35, 0.95, 1.6]) s.box(Math.min(x0, x1) - 0.05, Math.min(z0, z1) - 0.05, Math.max(x0, x1) + 0.05, Math.max(z0, z1) + 0.05, y, y + 0.1, 0x3aa76d);
      sh.flat(hull([[x0, z0], [x1, z1], [x0 + 1.7 * SX, z0 + 1.7 * SZ], [x1 + 1.7 * SX, z1 + 1.7 * SZ]]), 0);
    };
    rail(a, b, c, b);
    rail(c, b, c, d);
    rail(a, d, c, d);
    rail(a, b, a, (b + d) / 2 - 1.6);
    rail(a, (b + d) / 2 + 1.6, a, d);
    for (const k of [-1.6, 1.6]) s.tube(a, (b + d) / 2 + k, 0.2, 0.2, 0, 2.5, 0xff7a33, 7);
    const [RED, BLUE, GREY, PAD] = [0xe8513f, 0x2f7fc1, 0x46525f, 0x2b3440];
    const post = (x: number, z: number, h: number, col: number) => s.box(x - 0.1, z - 0.1, x + 0.1, z + 0.1, 0, h, col);
    const bar = (x0: number, z0: number, x1: number, z1: number, y: number, col: number) => s.box(Math.min(x0, x1) - 0.07, Math.min(z0, z1) - 0.07, Math.max(x0, x1) + 0.07, Math.max(z0, z1) + 0.07, y, y + 0.14, col);
    const top = b + (d - b) * 0.27;
    const low = b + (d - b) * 0.73;
    // Back row: monkey bars, pull-up bars at three heights, parallel bars, a sit-up bench.
    for (const x of [a + 2, a + 7.4]) for (const z of [top - 0.8, top + 0.8]) post(x, z, 2.7, RED);
    for (const z of [top - 0.8, top + 0.8]) bar(a + 2, z, a + 7.4, z, 2.6, RED);
    for (let i = 1; i < 8; i++) bar(a + 2 + i * 0.68, top - 0.8, a + 2 + i * 0.68, top + 0.8, 2.6, GREY);
    for (let i = 0; i < 3; i++) {
      const x = a + 10 + i * 1.7;
      bar(x, top, x + 1.7, top, 2.7 - i * 0.45, GREY);
      post(x, top, 2.85 - i * 0.2, BLUE);
      if (i === 2) post(x + 1.7, top, 2, BLUE);
    }
    for (const z of [top - 0.45, top + 0.45]) {
      for (const x of [a + 17.6, a + 19.8]) post(x, z, 1.35, RED);
      bar(a + 17.4, z, a + 20, z, 1.3, RED);
    }
    s.quad([a + 22, 0.5, top + 0.45], [a + 24.2, 1.05, top + 0.45], [a + 24.2, 1.05, top - 0.45], [a + 22, 0.5, top - 0.45], [-0.25, 0.97, 0], BLUE);
    s.box(a + 22.1, top - 0.1, a + 22.3, top + 0.1, 0, 0.5, GREY);
    s.box(a + 23.9, top - 0.1, a + 24.1, top + 0.1, 0, 1, GREY);
    // Front row: chest press, leg press, air walker, cross trainer, twister, cycle.
    const seat = (x: number, z: number, col: number, k: 1 | -1) => {
      s.box(x - 0.4, z - 0.4, x + 0.4, z + 0.4, 0.55, 0.72, PAD);
      s.box(x - 0.45 * k - 0.08, z - 0.4, x - 0.45 * k + 0.08, z + 0.4, 0.7, 1.7, PAD);
      s.box(x - 0.1, z - 0.1, x + 0.1, z + 0.1, 0, 0.55, col);
    };
    seat(a + 4, low, BLUE, 1);
    post(a + 3, low, 2.3, BLUE);
    bar(a + 3, low - 0.8, a + 3, low + 0.8, 2.2, BLUE);
    for (const k of [-0.8, 0.8]) bar(a + 3, low + k, a + 4.4, low + k, 1.35, GREY);
    seat(a + 8, low - 0.2, RED, 1);
    post(a + 9.7, low - 0.2, 1.7, RED);
    s.box(a + 9.4, low - 0.7, a + 9.55, low + 0.3, 0.5, 1.1, GREY);
    for (const k of [-0.7, 0.7]) post(a + 12.6, low + k, 1.7, BLUE);
    bar(a + 12.6, low - 0.7, a + 12.6, low + 0.7, 1.6, BLUE);
    for (const k of [-0.3, 0.3]) {
      s.box(a + 12.55, low + k - 0.05, a + 12.65, low + k + 0.05, 0.3, 1.6, GREY);
      s.box(a + 12.2, low + k - 0.16, a + 13, low + k + 0.16, 0.2, 0.32, PAD);
    }
    s.tube(a + 16, low, 0.55, 0.55, 0.3, 0.55, GREY, 10);
    for (const k of [-0.35, 0.35]) {
      s.box(a + 15.1, low + k - 0.14, a + 16.9, low + k + 0.14, 0.45, 0.57, PAD);
      post(a + 16.9, low + k, 1.8, RED);
    }
    s.tube(a + 19.6, low, 0.55, 0.55, 0, 0.24, BLUE, 12, PAD);
    post(a + 19, low, 1.5, BLUE);
    bar(a + 19, low - 0.5, a + 19, low + 0.5, 1.45, GREY);
    s.tube(a + 23.1, low, 0.42, 0.42, 0.35, 0.6, GREY, 10);
    s.box(a + 22.5, low - 0.1, a + 22.7, low + 0.1, 0, 1.05, RED);
    s.box(a + 22.35, low - 0.22, a + 22.85, low + 0.22, 1.05, 1.18, PAD);
    post(a + 23.8, low, 1.5, RED);
    bar(a + 23.8, low - 0.4, a + 23.8, low + 0.4, 1.45, GREY);
  }

  // ======================================================================
  yield;
  // Trees and lamps
  // ======================================================================
  roofs.forEach(dress);
  yield;
  for (const y of [146.5, 152.2]) row(68, y, 282, y, 21, 0.95);
  yield;
  row(288, 151.5, 398, 151.5, 11, 0.95);
  yield;
  row(73, 178, 392, 178, 31, 0.9);
  yield;
  row(72, 37, 330, 37, 21, 1);
  yield;
  row(36, 180, 34, 268, 8, 1);
  yield;
  row(35, 330, 33.5, 428, 8, 1);
  yield;
  row(59, 208, 59, 276, 5, 0.8);
  yield;
  row(59, 330, 59, 382, 4, 0.8);
  yield;
  row(72, 437, 436, 441.5, 27, 0.95);
  yield;
  row(460.5, 442, 460.5, 550, 9, 0.8);
  yield;
  row(752, 4, 748, 296, 21, 1);
  yield;
  row(731.5, 436, 729.5, 556, 10, 0.85);
  yield;
  row(470, 431, 652, 431, 15, 0.9);
  yield;
  // The wide walk is open from C1 to C11; then one line of trees down its middle to Gate 3.
  row(672, 305.5, 720, 305.5, 8, 0.85);
  yield;
  row(566.5, 393, 566.5, 414, 3, 0.8);
  yield;
  row(576, 396, 584, 412, 2, 0.8);
  yield;
  row(432, 188, 432, 244, 6, 0.8);
  yield;
  row(415.2, 195, 415.2, 288, 8, 0.75);
  yield;
  row(415.2, 319, 415.2, 416, 8, 0.75);
  yield;
  row(353, 200, 353, 284, 6, 0.75);
  yield;
  row(122, 188, 122, 262, 6, 0.8);
  yield;
  row(268.5, 192, 268.5, 238, 4, 0.8);
  yield;
  row(134, 274, 248, 274, 9, 0.6);
  yield;
  row(136, 323, 248, 323, 9, 0.6);
  yield;
  row(654, 440, 654, 528, 9, 0.7);
  yield;
  for (const [x, y] of [[137, 260], [164, 260], [185, 257], [200, 263], [219, 259], [234, 262], [312, 230], [331, 231], [491, 262], [515, 262], [518, 252], [536, 242], [536, 266], [569, 236], [575, 250], [571, 258], [596, 262], [604, 278], [508, 342], [526, 330], [506, 368], [526, 376], [512, 388], [696, 381], [728, 381], [695, 411], [728, 411], [628, 396], [628, 411], [680, 190], [697, 200], [680, 276], [698, 283], [727, 335], [728, 360], [622, 218], [631, 226], [615, 411]]) tree(x, y, 0.85);
  yield;
  row(470, 25, 744, -8, 24, 1.05);
  yield;
  row(466, 60, 466, 142, 7, 0.95);
  yield;
  for (let i = 0; i < 26; i++) tree(343 + R() * 60, 38 + R() * 68, 0.9 + R() * 0.5);
  yield;
  for (let i = 0; i < 40; i++) tree(62 + R() * 240, -26 + R() * 54, 0.9 + R() * 0.5);
  yield;
  for (const [x, y] of [[60, 162], [120, 162], [180, 162], [240, 162], [300, 162], [360, 162], [122, 240], [122, 310], [200, 326], [269, 240], [269, 340], [269, 400], [344, 220], [344, 270], [334, 338], [334, 412], [421, 215], [421, 262], [421, 303], [421, 345], [421, 395], [470, 306], [520, 306], [574, 306], [630, 306], [690, 315.5], [560.5, 350], [560.5, 405], [659, 360], [640, 420], [500, 427], [560, 427], [427, 60], [427, 108], [729, 220], [734, 345], [733, 480], [660, 556], [548, 555], [50, 240], [50, 360], [200, 428], [330, 428], [680, 425]]) lamp(x, y);

  // One tree, drawn many times.
  const t = new Mesh();
  t.tube(0, 0, 0.34, 0.26, 0, 2.4, 0x8a5a36, 5);
  t.ball(0, 4, 0, 2.2, 0xffffff, LEAF, 8, 6, 1.02);
  t.ball(0.9, 5.3, 0.3, 1.45, 0xffffff, LEAF, 7, 5);
  t.ball(-1, 4.9, -0.5, 1.4, 0xffffff, LEAF, 7, 5);

  const far = new Mesh();
  far.tube(0, 0, 0.34, 0.3, 0, 2.4, 0x8a5a36, 3, 0x8a5a36);
  far.ball(0, 4.3, 0, 2.35, 0xffffff, LEAF, 6, 4, 1.05);
  return { ground: g, shade: sh, glow: gl, solid: big, fine, signs, trees: new Float32Array(trees), tree: t, treeFar: far };
}

/** Things that move: closed walks and drives, in plan units. */
export interface Route {
  kind: "walk" | "cart" | "car" | "auto" | "bus";
  color: number;
  speed: number;
  at: number;
  path: P2[];
  /** There and back instead of round and round. */
  back?: boolean;
}
const ring: [number, number][] = [[49.5, 166], [49.5, 427], [738.6, 427], [741, 316], [729, 306], [729, 173.5], [440, 173.5], [421, 178], [404, 166]];
const road = (off: number): [number, number][] => [[-361 + off, -260], [-361 + off, 520]].map(([x, z]) => [x / UNIT + 421, z / UNIT + 162]);
const SHIRTS = [0xff7a33, 0x2f7fc1, 0x2c8a63, 0xd9415d, 0x33373f, 0xffc531];
export const ROUTES: Route[] = [
  { kind: "cart", color: 0xffffff, speed: 6, at: 0.1, path: ring },
  { kind: "cart", color: 0xffc531, speed: 5, at: 0.62, path: ring },
  { kind: "bus", color: 0xffc531, speed: 13, at: 0.2, path: road(5) },
  { kind: "car", color: 0xe8513f, speed: 17, at: 0.55, path: road(11.5) },
  { kind: "auto", color: 0x2f8f5b, speed: 11, at: 0.8, path: road(5) },
  { kind: "car", color: 0xffffff, speed: 16, at: 0.3, path: road(-5).reverse() },
  { kind: "auto", color: 0x2f8f5b, speed: 10, at: 0.66, path: road(-11.5).reverse() },
  { kind: "car", color: 0x3f7fc1, speed: 18, at: 0.05, path: road(-11.5).reverse() },
  ...(
    [
      [[122, 254], [122, 270], [122, 320], [260, 320]],
      [[269, 254], [269, 300], [269, 405]],
      [[260, 300], [344, 300], [430, 302], [560, 303]],
      [[344, 188], [344, 330], [335, 340], [335, 414]],
      [[421, 185], [421, 300], [421, 410]],
      [[440, 304], [575, 308], [660, 313], [722, 313]],
      [[561.5, 296], [561.5, 418]],
      [[421, 145], [423, 124], [427, 117], [427, 50]],
      [[430, 420], [574, 421], [650, 418]],
      [[52.5, 190], [52.5, 410]],
      [[488, 293], [512, 293], [540, 297]],
      [[620, 324], [580, 322], [563, 300]],
      [[464, 416], [464, 343], [496, 342]],
      [[493, 322], [493, 342]],
      [[464.5, 180], [464.5, 300], [464.5, 342]],
      [[528, 296], [528, 236], [517, 238]],
      [[70, 162], [230, 162], [400, 161]],
      [[150, 80], [205, 92], [260, 104]],
      [[180, 110], [222, 74]],
      [[142, 380], [168, 380]],
      [[238, 260], [262, 262]],
      [[510, 470], [600, 500], [520, 520], [580, 455]],
      [[640, 455], [645, 480], [637, 470]],
    ] as [number, number][][]
  ).map((path, i): Route => ({ kind: "walk", color: SHIRTS[i % 6], speed: 1.5 + (i % 4) * 0.25, at: (i * 0.37) % 1, path, back: true })),
];
