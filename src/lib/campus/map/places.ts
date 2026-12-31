/**
 * The campus, measured. Positions are in "plan units" (1 unit = 0.855 m) with
 * x running from Gate 1 towards Gate 3 and y running down the plan; world.ts
 * turns them into metres around Zero Point.
 *
 * Building footprints and roads follow OpenStreetMap (ODbL): any screen that
 * shows this map must also show CREDIT.
 */

export const CREDIT = "Map data © OpenStreetMap contributors";

export const UNIT = 0.855;
export const ZERO: [number, number] = [421, 162];
export const mx = (x: number) => (x - ZERO[0]) * UNIT;
export const mz = (y: number) => (y - ZERO[1]) * UNIT;

export type Kind = "study" | "food" | "sport" | "hostel" | "gate" | "spot" | "service" | "site";

export interface Place {
  id: string;
  name: string;
  kind: Kind;
  /** Where its pin stands, and how high (metres). */
  at: [number, number];
  up: number;
  /** 1 shows from far away, 3 only close up. */
  rank: 1 | 2 | 3;
  /** Extra words people search for. */
  also?: string;
  /** What a tap on the ground hits, x0 y0 x1 y1. */
  hit: [number, number, number, number][];
  /** Nobody can be there, and why. */
  closed?: string;
  /** Part of a bigger building, which lists it. */
  inside?: string;
  /** A group's name, shown only from far away. */
  far?: boolean;
  /** Also answers to this filter. */
  second?: Kind;
}

const SITE = "Under construction, entry not allowed";
type More = Partial<Pick<Place, "also" | "closed" | "inside" | "far" | "second">>;
const p = (id: string, name: string, kind: Kind, at: [number, number], up: number, rank: 1 | 2 | 3, hit: Place["hit"], more: More = {}): Place => ({ id, name, kind, at, up, rank, hit, ...more });

/** Boys' hostels are C, girls' are D, and E1 stands past the padel courts; every wing is equally thick. x0 y0 x1 y1, more than one part for a bent wing. */
export const HOSTELS: Record<string, [number, number, number, number][]> = {
  C1: [[458, 271, 483, 293]],
  C2: [[436, 193, 458, 293]],
  C3: [[458, 219, 485, 241]],
  C4: [[485, 193, 507, 251]],
  C5: [[507, 193, 540, 215]],
  C6: [[540, 193, 562, 287]],
  C7: [[562, 193, 589, 215]],
  C8: [[589, 193, 611, 251]],
  C9: [[611, 229, 643, 251]],
  C10: [[643, 193, 665, 251]],
  C11: [[643, 251, 665, 270], [625, 270, 665, 292]],
  E1: [[703, 193, 725, 288]],
  D1: [[436, 318, 483, 340]],
  D2: [[436, 340, 458, 417]],
  D3: [[458, 357, 498, 379]],
  D4: [[476, 379, 498, 417]],
  D5: [[498, 395, 535, 417]],
  D6: [[535, 318, 557, 417]],
};
const wing = (id: string): Place => {
  const r = HOSTELS[id];
  const l = r[r.length - 1];
  return p(id.toLowerCase(), id, "hostel", [(l[0] + l[2]) / 2, (l[1] + l[3]) / 2], 25, 2, r, { also: id[0] === "C" ? "boys hostel" : id[0] === "D" ? "girls hostel" : "boys and girls hostel hybrid" });
};

export const PLACES: Place[] = [
  p("gate1", "Gate 1", "gate", [32, 303], 10, 1, [[20, 285, 44, 322]], { also: "main entry security" }),
  p("gate2", "Gate 2", "gate", [29, 162], 8, 2, [[20, 150, 40, 174]], { closed: "This gate is always closed" }),
  p("noentry", "No Entry", "site", [49.5, 146], 6, 3, [[43, -32, 56, 151]], { closed: "Students are not allowed on this road" }),
  p("gate3", "Gate 3", "gate", [741, 311], 8, 2, [[730, 300, 760, 322]], { closed: "This gate is always closed" }),
  p("p", "P Block", "study", [190, 224], 22, 1, [[130, 185, 263, 246]]),
  p("n", "N Block", "study", [200, 352], 22, 1, [[130, 332, 263, 404]]),
  p("m", "M Block, Paid Mess", "food", [284, 336], 20, 1, [[273, 314, 309, 408]], { also: "food lunch dinner", second: "study" }),
  p("lrc", "LRC", "study", [320, 362], 20, 1, [[309, 352, 331, 408]], { also: "learning resource centre center m block" }),
  p("a", "A Block", "study", [385, 218], 24, 1, [[358, 191, 412, 293]]),
  p("lib", "Library", "study", [376, 272], 23, 2, [], { also: "books reading central a block", inside: "a" }),
  p("b", "B Block", "study", [385, 344], 24, 1, [[358, 315, 412, 420]]),
  p("o", "O Block", "site", [97, 296], 15, 1, [[62, 206, 117, 384]], { closed: SITE, also: "under construction" }),
  p("ql", "Q and L Blocks", "site", [290, 226], 21, 2, [[275, 186, 331, 208], [275, 208, 303, 286]], { closed: SITE }),
  p("works", "Construction Site", "site", [604, 78], 16, 2, [[470, 20, 742, 146]], { closed: SITE }),
  p("hangar", "German Hangar", "spot", [190, 299], 13, 2, [[137, 279, 242, 318]], { also: "events tent" }),
  p("avenue", "The Avenue", "spot", [227, 162], 6, 2, [[60, 154, 400, 170]], { also: "road trees" }),
  p("zero", "Zero Point", "spot", [421, 162], 9, 1, [[404, 145, 438, 179]], { also: "circle centre" }),
  p("lawn", "Hostel Lawn", "spot", [516, 350], 5, 2, [[485, 320, 534, 356], [499, 356, 534, 394]], { also: "grass sit" }),
  p("wellness", "Wellness Center", "service", [429, 203], 6, 2, [[424, 192, 436, 214]], { also: "doctor medical nurse" }),
  p("laundry", "Laundry", "service", [470, 397], 6, 2, [[458, 380, 476, 416]], { also: "clothes wash d4" }),
  p("power", "Power House", "service", [475, 492], 12, 2, [[466, 442, 484, 543]], { also: "electricity generator substation bijli" }),
  p("boys", "Boys Hostels, C", "hostel", [548, 226], 28, 1, [], { far: true }),
  p("girls", "Girls Hostels, D", "hostel", [494, 372], 28, 1, [], { far: true }),
  ...Object.keys(HOSTELS).map(wing),
  p("h", "H Block", "hostel", [712, 396], 22, 2, [[692, 376, 732, 417]], { also: "room" }),
  p("mess", "Mess", "food", [616, 352], 13, 1, [[588, 329, 652, 389], [566, 370, 588, 389], [588, 389, 620, 418]], { also: "hall lunch dinner breakfast" }),
  p("quench", "Quench Café", "food", [673, 393], 8, 2, [[666, 382, 689, 405]], { also: "coffee" }),
  p("hotspot", "Hotspot", "food", [500, 280], 7, 1, [[487, 275, 514, 294]]),
  p("southern", "Southern Stories", "food", [487, 333], 7, 1, [[483, 324, 495, 342]], { also: "dosa idli d1" }),
  p("dominos", "Domino's", "food", [158, 329], 7, 2, [[149, 322, 167, 334]], { also: "pizza n block" }),
  p("infinity", "Infinity Kitchen", "food", [154, 371], 7, 1, [[144, 366, 166, 378]], { also: "n block" }),
  p("greenox", "GreenOX", "food", [250, 249], 7, 1, [[240, 245, 262, 256]], { also: "green ox p block" }),
  p("subway", "Subway", "food", [253, 329], 7, 2, [[243, 322, 264, 334]], { also: "sandwich n block" }),
  p("monginis", "Monginis", "food", [284, 390], 19, 3, [], { also: "cake paid mess m block", inside: "m" }),
  p("snap", "Snap Eats", "food", [345, 357], 7, 2, [[339, 349, 358, 368]], { also: "snapeats snacks" }),
  p("hoc", "HOC", "food", [345, 381], 7, 2, [[339, 372, 358, 391]], { also: "snacks" }),
  p("tuck", "Tuck Shop", "food", [571, 217], 8, 2, [[562, 211, 580, 222]], { also: "bu basiks grocery store c7" }),
  p("rangeela", "Rangeela Lounge", "spot", [551, 285], 7, 2, [[540, 276, 562, 290]], { also: "c6 lounge chill" }),
  p("stage", "Stage", "spot", [528, 224], 9, 2, [[519, 217, 538, 234]], { also: "event c4 c5 c6" }),
  p("cake", "Cake Cutting Point", "spot", [514, 240], 6, 3, [[508, 234, 519, 246]], { also: "birthday c4" }),
  p("badminton", "Badminton Court", "sport", [629, 263], 5, 2, [[616, 256, 642, 270]], { also: "outdoor c9" }),
  p("melting", "Melting Pot", "food", [427, 78], 8, 1, [[412, 38, 442, 120]], { also: "melting point food court stalls b2b bbf big bear bites burrito bro cake shop pizza galleria eggspert the coffee vault the momo box koby the chatpata affair" }),
  p("nets", "Cricket Nets", "sport", [324, 94], 7, 2, [[310, 77, 338, 112]]),
  p("cricket", "Cricket Ground", "sport", [189, 90], 6, 1, [[72, 44, 308, 137]]),
  p("football", "Football Ground", "sport", [557, 491], 7, 1, [[489, 440, 625, 542]], { also: "turf" }),
  p("outbb", "Basketball Court", "sport", [641, 486], 7, 2, [[631, 445, 653, 533]], { also: "outdoor" }),
  p("k", "K Block, Sports Hall", "sport", [672, 474], 18, 1, [[657, 439, 680, 530]], { also: "badminton squash indoor" }),
  p("tt", "Basketball and TT Hall", "sport", [711, 462], 14, 2, [[680, 450, 727, 475]], { also: "table tennis indoor" }),
  p("gym", "Gym", "sport", [687, 503], 14, 2, [[680, 476, 696, 530]], { also: "workout weights" }),
  p("pool", "Swimming Pool", "sport", [713, 506], 5, 2, [[700, 488, 727, 521]], { also: "swim" }),
  p("tennis", "Tennis Courts", "sport", [676, 544], 6, 2, [[632, 535, 720, 553]]),
  p("padel", "Padel Courts", "sport", [688, 237], 7, 2, [[674, 205, 702, 268]]),
  p("volley", "Volleyball", "sport", [706, 335], 6, 2, [[691, 320, 722, 351]]),
  p("opengym", "Open Gym", "sport", [706, 361], 6, 2, [[690, 352, 723, 371]], { also: "workout exercise outdoor pull up" }),
  p("pickle", "Pickleball", "sport", [677, 343], 6, 2, [[664, 320, 690, 368]]),
];

export const placeById = new Map(PLACES.map((x) => [x.id, x]));

/** The place under a point on the plan: the smallest one that contains it. */
export function placeAt(x: number, y: number, slack = 0): Place | null {
  let best: Place | null = null;
  let size = Infinity;
  for (const q of PLACES)
    for (const [a, b, c, d] of q.hit)
      if (x >= a - slack && x <= c + slack && y >= b - slack && y <= d + slack) {
        const s = (c - a) * (d - b);
        if (s < size) [best, size] = [q, s];
      }
  return best;
}

export function searchPlaces(q: string): Place[] {
  const w = q.trim().toLowerCase();
  if (!w) return PLACES.filter((x) => !x.far);
  const score = (x: Place) => {
    const n = x.name.toLowerCase();
    if (n.startsWith(w)) return 0;
    if (n.includes(w)) return 1;
    return x.also?.includes(w) ? 2 : 9;
  };
  return PLACES.filter((x) => !x.far)
    .map((x) => [score(x), x] as const)
    .filter((x) => x[0] < 9)
    .sort((a, b) => a[0] - b[0])
    .map((x) => x[1]);
}

/**
 * A phone's position to plan units. The campus is turned about 56° from north;
 * the anchor is Zero Point. Good to 10-15 m until it is calibrated on the spot.
 */
const LAT0 = 28.45109;
const LNG0 = 77.58395;
export function planFromGps(lat: number, lng: number): [number, number] {
  const e = (lng - LNG0) * 111320 * Math.cos((LAT0 * Math.PI) / 180);
  const n = (lat - LAT0) * 111320;
  return [ZERO[0] + (e * 0.833 + n * 0.553) / UNIT, ZERO[1] + (e * 0.553 - n * 0.833) / UNIT];
}
export const onCampus = (x: number, y: number) => x > 22 && x < 765 && y > -40 && y < (x > 440 ? 585 : 445);

/** The plan is drawn turned: this many degrees from "up on the plan" to true north. */
export const NORTH = 33.6;
