import { describe, expect, it } from "vitest";
import { buildWorld } from "@/lib/campus/map/world";
import { mx, mz, onCampus, placeAt, placeById, PLACES, planFromGps, searchPlaces } from "@/lib/campus/map/places";
import { ago, lasts, placeName, placeOfRoom, publicPlace, readFix, whereIs, type MapRow } from "@/lib/campus/map/where";

const now = new Date("2026-11-17T10:00:00");
const row = (m: Partial<MapRow> = {}): MapRow => ({ user_id: "a", place: null, x: null, y: null, since: new Date(+now - 12 * 60_000).toISOString(), until: new Date(+now + 3600_000).toISOString(), classes: true, look: null, ...m });
const cls = (from: string, to: string, name: string) => [{ from, to, name }];

describe("campus map: places", () => {
  it("every id can be stored, and is used once", () => {
    for (const p of PLACES) expect(p.id).toMatch(/^[a-z0-9]{1,24}$/);
    expect(new Set(PLACES.map((p) => p.id)).size).toBe(PLACES.length);
  });
  it("every pin stands on campus", () => {
    for (const p of PLACES) expect(onCampus(...p.at), p.name).toBe(true);
  });
  it("a tap finds the smaller thing: the café and not the building", () => {
    expect(placeAt(620, 363)?.id).toBe("mess");
    expect(placeAt(385, 240)?.id).toBe("a");
    expect(placeAt(465, 300)).toBeNull();
    expect(placeAt(712, 396)?.id).toBe("h");
  });
  it("search knows what students call things", () => {
    expect(searchPlaces("bu basiks")[0].name).toBe("Tuck Shop");
    expect(searchPlaces("paid mess")[0].id).toBe("m");
    // Its shops have their names on their roofs, and are found under it.
    for (const q of ["melting point", "momo box", "b2b", "burrito"]) expect(searchPlaces(q)[0].id, q).toBe("melting");
    expect(searchPlaces("d4")[0].id).toBe("d4");
    expect(searchPlaces("zzz")).toEqual([]);
  });
});

describe("campus map: what is shared", () => {
  it("never says which hostel", () => {
    for (const p of PLACES.filter((x) => x.kind === "hostel" && !x.far)) expect(publicPlace(p.id), p.name).toBe("hostel");
    expect(placeName("hostel")).toBe("In hostel");
  });
  it("nobody can be at a building site or a closed gate", () => {
    for (const id of ["o", "ql", "works", "gate2", "gate3", "noentry", "nowhere"]) expect(publicPlace(id)).toBeNull();
    expect(publicPlace("lib")).toBe("lib");
  });
  it("a night in the hostel fits the server's limit of 12 hours", () => {
    expect(lasts("hostel")).toBeLessThan(12 * 3600_000);
    expect(lasts("lib")).toBe(2 * 3600_000);
  });
});

describe("campus map: GPS", () => {
  const LAT = 28.45109;
  const LNG = 77.58395;
  it("Zero Point is Zero Point, and Gate 1 lies towards the main road", () => {
    const [x, y] = planFromGps(LAT, LNG);
    expect([Math.round(x), Math.round(y)]).toEqual([421, 162]);
    // South-west of Zero Point is towards the gates.
    expect(planFromGps(LAT - 0.0015, LNG - 0.0028)[0]).toBeLessThan(150);
  });
  it("outside the campus nothing is shared", () => {
    expect(readFix(28.6139, 77.209, 10).kind).toBe("away");
    expect(readFix(28.46, 77.6, 10).kind).toBe("away");
  });
  it("a rough reading is not used", () => {
    expect(readFix(LAT, LNG, 400).kind).toBe("rough");
  });
  it("in a hostel, or at its wall, the point itself stays on the phone", () => {
    let inside = 0;
    for (let a = -0.0035; a < 0.0035; a += 0.00005)
      for (let b = -0.0035; b < 0.0035; b += 0.00005) {
        const [x, y] = planFromGps(LAT + a, LNG + b);
        const f = readFix(LAT + a, LNG + b, 12);
        if (f.kind !== "on") continue;
        const p = placeAt(x, y);
        if (p?.kind === "hostel") {
          inside++;
          expect(f.share).toEqual({ place: "hostel", x: null, y: null });
        }
        // A point is only ever sent from a named place, or from well clear of every hostel.
        if (f.share.x !== null && !p) for (const h of PLACES.filter((q) => q.kind === "hostel").flatMap((q) => q.hit)) expect(x > h[0] - 9 && x < h[2] + 9 && y > h[1] - 9 && y < h[3] + 9).toBe(false);
      }
    expect(inside).toBeGreaterThan(50);
  });
});

describe("campus map: where someone is", () => {
  it("reads the block out of a room", () => {
    expect(placeOfRoom("Database Management Systems ( P-LA-203 )")).toBe("p");
    expect(placeOfRoom("Operating Systems (N-LH-107)")).toBe("n");
    expect(placeOfRoom("Introduction to CSE A-101")).toBe("a");
    expect(placeOfRoom("Maths")).toBeNull();
    expect(placeOfRoom("Yoga ( O-LA-101 )")).toBeNull();
  });
  it("a tapped place, until its time is up", () => {
    expect(whereIs(row({ place: "lib" }), null, now)).toEqual({ place: "lib", note: "12 min", live: false });
    expect(whereIs(row({ place: "lib", until: new Date(+now - 1).toISOString() }), null, now)).toBeNull();
  });
  it("class wins over a place tapped before it began, and loses to one tapped after", () => {
    const c = cls("09:25", "10:20", "DBMS ( P-LA-203 )");
    expect(whereIs(row({ place: "mess", since: new Date("2026-11-17T08:50:00").toISOString() }), c, now)).toEqual({ place: "p", note: "In class till 10:20", live: false });
    expect(whereIs(row({ place: "mess" }), c, now)?.place).toBe("mess");
    expect(whereIs(row({ classes: false }), c, now)).toBeNull();
    expect(whereIs(row(), cls("11:00", "11:50", "DBMS ( P-LA-203 )"), now)).toBeNull();
  });
  it("live only while it is fresh", () => {
    const at = { x: 500.0, y: 300 };
    expect(whereIs(row({ ...at, since: new Date(+now - 20_000).toISOString() }), null, now)).toMatchObject({ live: true, note: "Live", at: [500, 300] });
    expect(whereIs(row({ ...at, since: new Date(+now - 5 * 60_000).toISOString() }), null, now)).toMatchObject({ live: false, note: "5 min" });
  });
  it("time in words", () => {
    expect([ago(20_000), ago(59 * 60_000), ago(130 * 60_000)]).toEqual(["Just now", "59 min", "2 h"]);
  });
});

describe("campus map: light enough for a budget phone", () => {
  it("builds in small slices and stays small", () => {
    const g = buildWorld();
    let slices = 0;
    let longest = 0;
    let done;
    for (;;) {
      const t = performance.now();
      const s = g.next();
      longest = Math.max(longest, performance.now() - t);
      if (s.done) {
        done = s.value;
        break;
      }
      slices++;
    }
    const trees = done.trees.length / 4;
    const far = done.ground.n + done.shade.n + done.solid.n + trees * done.treeFar.n;
    expect(slices).toBeGreaterThan(80);
    expect(longest).toBeLessThan(60);
    // What a phone draws with the whole campus in view.
    expect(far).toBeLessThan(200_000);
    expect(done.solid.n + done.fine.n).toBeLessThan(130_000);
    expect(trees).toBeLessThan(800);
    expect(Number.isFinite(mx(1) + mz(1))).toBe(true);
    expect(placeById.size).toBe(PLACES.length);
  });
});
