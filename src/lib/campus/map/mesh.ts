/** Builds one big list of coloured triangles. Metres, y up. */

export type P2 = [number, number];

/** How the shader paints a surface. */
export const PLAIN = 0;
export const WINDOWS = 1;
export const ROOMS = 2;
export const GLASS = 3;
export const WATER = 5;
export const LEAF = 6;
export const GLOW = 7;
export const SIGN = 8;
export const LIT = 9;

export const STRIDE = 28;

export class Mesh {
  n = 0;
  private buf = new ArrayBuffer(STRIDE * 4096);
  private f = new Float32Array(this.buf);
  private b = new Uint8Array(this.buf);
  private s = new Int8Array(this.buf);

  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: number, kind = 0, u = 0, w = 0) {
    if ((this.n + 1) * STRIDE > this.buf.byteLength) {
      const next = new ArrayBuffer(this.buf.byteLength * 2);
      new Uint8Array(next).set(this.b);
      this.buf = next;
      this.f = new Float32Array(next);
      this.b = new Uint8Array(next);
      this.s = new Int8Array(next);
    }
    const i = this.n++ * 7;
    this.f[i] = x;
    this.f[i + 1] = y;
    this.f[i + 2] = z;
    const j = i * 4 + 12;
    this.s[j] = nx * 127;
    this.s[j + 1] = ny * 127;
    this.s[j + 2] = nz * 127;
    this.b[j + 4] = c >> 16;
    this.b[j + 5] = (c >> 8) & 255;
    this.b[j + 6] = c & 255;
    this.b[j + 7] = kind;
    this.f[i + 5] = u;
    this.f[i + 6] = w;
  }
  data() {
    return new Uint8Array(this.buf, 0, this.n * STRIDE);
  }

  /** Four corners in order; uv runs 0..u along the first edge and 0..w up the second. */
  quad(a: number[], b: number[], c: number[], d: number[], n: number[], col: number, kind = 0, u = 0, w = 0) {
    this.v(a[0], a[1], a[2], n[0], n[1], n[2], col, kind, 0, 0);
    this.v(b[0], b[1], b[2], n[0], n[1], n[2], col, kind, u, 0);
    this.v(c[0], c[1], c[2], n[0], n[1], n[2], col, kind, u, w);
    this.v(a[0], a[1], a[2], n[0], n[1], n[2], col, kind, 0, 0);
    this.v(c[0], c[1], c[2], n[0], n[1], n[2], col, kind, u, w);
    this.v(d[0], d[1], d[2], n[0], n[1], n[2], col, kind, 0, w);
  }

  /** Walls and top. `cell` is a window's width, `floor` a storey, both in metres. */
  box(x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, wall: number, top = wall, kind = 0, cell = 4, floor = 3.4) {
    const nx = Math.max(1, Math.round((x1 - x0) / cell));
    const nz = Math.max(1, Math.round((z1 - z0) / cell));
    const h = Math.max(1, Math.round((y1 - y0) / floor));
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], wall, kind, nx, h);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], wall, kind, nx, h);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], wall, kind, nz, h);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], wall, kind, nz, h);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], top);
  }

  /** Flat and convex, on the ground. */
  flat(pts: P2[], col: number, y = 0, kind = 0) {
    for (let i = 1; i < pts.length - 1; i++) for (const q of [pts[0], pts[i], pts[i + 1]]) this.v(q[0], y, q[1], 0, 1, 0, col, kind, q[0] / 6, q[1] / 6);
  }
  rect(x0: number, z0: number, x1: number, z1: number, col: number, kind = 0) {
    this.flat([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], col, 0, kind);
  }
  disc(x: number, z: number, r: number, col: number, y = 0, seg = 28, rz = r) {
    this.flat(Array.from({ length: seg }, (_, i): P2 => [x + Math.cos((i / seg) * 6.2832) * r, z + Math.sin((i / seg) * 6.2832) * rz]), col, y);
  }
  ring(x: number, z: number, r: number, w: number, col: number, a0 = 0, a1 = 6.2832, seg = 36) {
    const at = (a: number, q: number) => [x + Math.cos(a) * q, 0, z + Math.sin(a) * q];
    for (let i = 0; i < seg; i++) {
      const a = a0 + ((a1 - a0) * i) / seg;
      const b = a0 + ((a1 - a0) * (i + 1)) / seg;
      this.quad(at(a, r), at(b, r), at(b, r - w), at(a, r - w), [0, 1, 0], col);
    }
  }
  /** A road or a painted line through points. */
  line(pts: P2[], w: number, col: number, y = 0) {
    for (let i = 0; i < pts.length - 1; i++) {
      const [a, b] = [pts[i], pts[i + 1]];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const ox = ((b[1] - a[1]) / l) * (w / 2);
      const oz = (-(b[0] - a[0]) / l) * (w / 2);
      this.quad([a[0] + ox, y, a[1] + oz], [b[0] + ox, y, b[1] + oz], [b[0] - ox, y, b[1] - oz], [a[0] - ox, y, a[1] - oz], [0, 1, 0], col);
      if (i && w > 2) this.disc(a[0], a[1], w / 2, col, y, 14);
    }
  }
  dashes(a: P2, b: P2, w: number, on: number, off: number, col: number) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const at = (d: number): P2 => [a[0] + ((b[0] - a[0]) * d) / l, a[1] + ((b[1] - a[1]) * d) / l];
    for (let d = 0; d < l; d += on + off) this.line([at(d), at(Math.min(l, d + on))], w, col);
  }
  frame(x0: number, z0: number, x1: number, z1: number, w: number, col: number) {
    this.line([[x0, z0], [x1, z0]], w, col);
    this.line([[x1, z0], [x1, z1]], w, col);
    this.line([[x1, z1], [x0, z1]], w, col);
    this.line([[x0, z1], [x0, z0]], w, col);
  }

  tube(x: number, z: number, r0: number, r1: number, y0: number, y1: number, col: number, seg = 8, top = col, kind = 0) {
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * 6.2832;
      const b = ((i + 1) / seg) * 6.2832;
      const m = (a + b) / 2;
      // A cone's side also faces up a little.
      const up = Math.min(0.9, Math.max(0, (r0 - r1) / (y1 - y0 + r0 - r1 || 1)));
      const c = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)];
      this.quad([x + c[2] * r0, y0, z + c[3] * r0], [x + c[0] * r0, y0, z + c[1] * r0], [x + c[0] * r1, y1, z + c[1] * r1], [x + c[2] * r1, y1, z + c[3] * r1], [Math.cos(m) * (1 - up), up, Math.sin(m) * (1 - up)], col, kind);
    }
    if (r1 > 0.05) this.disc(x, z, r1, top, y1, seg);
  }

  /** A round blob, smooth shaded. */
  ball(x: number, y: number, z: number, r: number, col: number, kind = 0, seg = 8, rows = 5, squash = 1) {
    const at = (i: number, j: number) => {
      const a = (i / seg) * 6.2832;
      const b = (j / rows) * Math.PI;
      return [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)];
    };
    const put = (q: number[]) => this.v(x + q[0] * r, y + q[1] * r * squash, z + q[2] * r, q[0], q[1], q[2], col, kind);
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < seg; i++) {
        const [a, b, c, d] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
        if (j) [a, b, c].forEach(put);
        if (j < rows - 1) [a, c, d].forEach(put);
      }
  }
}

/** Convex hull, for the shadow a box throws. */
export function hull(pts: P2[]): P2[] {
  const s = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: P2, a: P2, b: P2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: P2[]) => {
    const h: P2[] = [];
    for (const q of list) {
      while (h.length > 1 && cross(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop();
      h.push(q);
    }
    h.pop();
    return h;
  };
  return [...half(s), ...half(s.reverse())];
}
