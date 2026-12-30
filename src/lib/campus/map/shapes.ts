import { Mesh, type P2 } from "@/lib/campus/map/mesh";
import { mx, mz } from "@/lib/campus/map/places";
import type { Route } from "@/lib/campus/map/world";

// ---------- things that move ----------

interface Measured {
  pts: P2[];
  len: number[];
  total: number;
}
export function measure(r: Route): Measured {
  const pts = r.path.map(([x, y]): P2 => [mx(x), mz(y)]);
  if (r.kind === "cart") pts.push(pts[0]);
  const len = [0];
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, len, total: len[len.length - 1] };
}
export function along(m: { r: Route } & Measured, t: number) {
  let d = m.r.at * m.total * (m.r.back ? 2 : 1) + t * m.r.speed;
  let sign = 1;
  if (m.r.back) {
    d %= m.total * 2;
    if (d > m.total) [d, sign] = [m.total * 2 - d, -1];
  } else d %= m.total;
  let i = 1;
  while (i < m.len.length - 1 && m.len[i] < d) i++;
  const [a, b] = [m.pts[i - 1], m.pts[i]];
  const l = m.len[i] - m.len[i - 1] || 1;
  const k = (d - m.len[i - 1]) / l;
  return { x: a[0] + (b[0] - a[0]) * k, z: a[1] + (b[1] - a[1]) * k, c: ((b[0] - a[0]) / l) * sign, s: ((b[1] - a[1]) / l) * sign };
}

/** Little models, facing +x. Pure magenta is painted with the route's colour. */
export function shapes() {
  const INK = 0xff00ff;
  const wheel = (m: Mesh, xs: number[], w: number, r: number) => {
    for (const x of xs) for (const z of [-w, w]) m.box(x - r, z - 0.14, x + r, z + 0.14, 0, r * 2, 0x2a313a);
  };
  const walk = new Mesh();
  walk.box(-0.22, -0.32, 0.22, 0.32, 0, 0.95, 0x2b3a55);
  walk.tube(0, 0, 0.5, 0.36, 0.9, 2, INK, 8);
  walk.ball(0, 2.45, 0, 0.46, 0xcf9366, 0, 8, 6);
  walk.ball(-0.08, 2.62, 0, 0.45, 0x231b19, 0, 8, 6, 0.85);
  const cart = new Mesh();
  wheel(cart, [-1.1, 1.1], 0.75, 0.32);
  cart.box(-1.7, -0.8, 1.7, 0.8, 0.45, 1.05, INK);
  cart.box(-1.2, -0.65, -0.4, 0.65, 1.05, 1.6, 0x4a5563);
  for (const x of [-1.4, 1.2]) for (const z of [-0.7, 0.7]) cart.box(x - 0.05, z - 0.05, x + 0.05, z + 0.05, 1.05, 2.5, 0x4a5563);
  cart.box(-1.7, -0.9, 1.5, 0.9, 2.5, 2.68, 0xffffff);
  cart.ball(-0.4, 1.95, 0, 0.38, 0xb06f43);
  const car = new Mesh();
  wheel(car, [-1.4, 1.4], 0.95, 0.36);
  car.box(-2.3, -1, 2.3, 1, 0.4, 1.25, INK);
  car.box(-1.3, -0.9, 1.1, 0.9, 1.25, 1.95, 0x35485a, INK);
  const auto = new Mesh();
  wheel(auto, [-0.9, 1.1], 0.62, 0.3);
  auto.box(-1.5, -0.75, 1.3, 0.75, 0.4, 1.2, INK);
  auto.box(-1.4, -0.7, 0.8, 0.7, 1.2, 2.1, 0x35485a, 0xf7c52b);
  auto.box(-1.5, -0.8, 0.95, 0.8, 1.95, 2.2, 0xf7c52b);
  const bus = new Mesh();
  wheel(bus, [-3.4, 3.4], 1.25, 0.5);
  bus.box(-5.2, -1.3, 5.2, 1.3, 0.55, 3.3, INK, 0xffffff);
  bus.box(-4.8, -1.34, 5.24, 1.34, 1.8, 2.75, 0x35485a, INK);
  return { walk, cart, car, auto, bus };
}
