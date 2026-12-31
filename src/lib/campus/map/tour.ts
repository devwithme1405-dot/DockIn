import { mx, mz } from "./places";

/** One stop of the tour: the way there on foot, what to look at, and what is said about it. */
export interface Stop {
  title: string;
  say: string;
  /** On foot from the stop before, in plan units, along paths people really walk. The last point is where the guide stands. */
  way: [number, number][];
  /** The place looked at from there (PLACES). */
  look: string;
  /** How far back the camera stands, metres. */
  from?: number;
  /** Which way the camera looks, when not straight at the place: 0 is from Gate 1 down the campus. */
  yaw?: number;
}

export const TOUR: Stop[] = [
  { title: "Welcome to campus", say: "I'll walk you around. We start at Gate 1, the only gate that opens. Keep your ID card ready, and come in.", way: [[4, 303], [14, 303]], look: "gate1", from: 190, yaw: 0 },
  { title: "N Block", say: "Right inside, then along the wall. N Block is classrooms and labs. Domino's, Subway and Infinity Kitchen are on its ground floor.", way: [[50, 303], [50, 427], [196, 427]], look: "n", from: 270 },
  { title: "Paid Mess and LRC", say: "This is M Block. The Paid Mess is on the lower floor, with Monginis inside. The LRC is right behind it.", way: [[269, 427], [269, 396]], look: "m", from: 230 },
  { title: "P Block", say: "P Block has most of the lecture halls, and GreenOX at its foot. The big white tent is the German Hangar, for events.", way: [[269, 300], [269, 272], [214, 272]], look: "p", from: 260 },
  { title: "A and B Blocks", say: "The two blue ones. You can walk straight through between them. The Library is inside A Block.", way: [[269, 272], [269, 301], [344, 302], [352, 303]], look: "a", from: 300 },
  { title: "Zero Point", say: "The circle in the middle of everything. If someone says \"meet me at Zero Point\", this is it.", way: [[421, 303], [421, 188]], look: "zero", from: 190 },
  { title: "Melting Pot", say: "Hungry? Burritos, momos, pizza, coffee and cake, all in one place, with long tables to sit at.", way: [[421, 145], [423, 126], [427, 114]], look: "melting", from: 170 },
  { title: "The hostels", say: "Boys hostels, C1 to C11, are on the left of this walk. Girls hostels, D1 to D6, are on the right.", way: [[423, 126], [421, 145], [421, 188], [421, 302], [474, 304]], look: "boys", from: 330 },
  { title: "Mess", say: "The big one, where hostellers eat. Your pass is in DockIn: open Mess and show the QR at the counter.", way: [[561, 303], [561.5, 348]], look: "mess", from: 230 },
  { title: "Football Ground", say: "The turf, with the basketball court next to it. Evenings are the best time to find a game.", way: [[561.5, 421], [590, 428]], look: "football", from: 280 },
  { title: "Sports side", say: "K Block is the indoor hall: badminton and squash. The gym, the pool and table tennis are just past it.", way: [[650, 427]], look: "k", from: 250 },
  { title: "H Block", say: "One more hostel, with the volleyball and pickleball courts beside it, and Quench Café on the way.", way: [[738, 427], [738.6, 372]], look: "h", from: 240 },
  { title: "That's the campus", say: "Gate 3 is always shut, so go back out by Gate 1. Tap any place on the map to know more. See you around!", way: [[738.6, 330], [731, 318]], look: "gate3", from: 420 },
];

/** Where the guide is after `t` seconds of walking this way, in metres, and whether they have arrived. */
export function walk(way: [number, number][], t: number, speed: number): { x: number; z: number; c: number; s: number; there: boolean } {
  const pts = way.map(([x, y]) => [mx(x), mz(y)] as const);
  let d = t * speed;
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const last = i === pts.length - 1;
    if (d <= l || last) {
      const k = Math.min(1, d / l);
      return { x: a[0] + (b[0] - a[0]) * k, z: a[1] + (b[1] - a[1]) * k, c: (b[0] - a[0]) / l, s: (b[1] - a[1]) / l, there: last && d >= l };
    }
    d -= l;
  }
  return { x: pts[0][0], z: pts[0][1], c: 1, s: 0, there: true };
}
export const wayLength = (way: [number, number][]) => way.slice(1).reduce((n, p, i) => n + Math.hypot(mx(p[0]) - mx(way[i][0]), mz(p[1]) - mz(way[i][1])), 0);
