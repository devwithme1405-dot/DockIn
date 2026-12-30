import { onCampus, placeAt, placeById, PLACES, planFromGps } from "./places";

/** One friend's row, as campus_people() gives it. */
export interface MapRow {
  user_id: string;
  place: string | null;
  x: number | null;
  y: number | null;
  since: string;
  until: string;
  classes: boolean;
  look: string | null;
}

export interface Spot {
  /** A place on the map; "hostel" is never pinned; null when only a live point is known. */
  place: string | null;
  at?: [number, number];
  note: string;
  live: boolean;
}

/** What may leave the phone. Which hostel someone is in never does. */
export function publicPlace(id: string): string | null {
  const p = placeById.get(id);
  if (!p || p.closed || p.far) return null;
  return p.kind === "hostel" ? "hostel" : p.id;
}
export const placeName = (id: string | null) => (id === "hostel" ? "In hostel" : (id && placeById.get(id)?.name) || "On campus");

const HOUR = 3600_000;
/** A place you tapped lasts two hours; the hostel, the night. */
export const lasts = (id: string) => (id === "hostel" ? 9 * HOUR : 2 * HOUR);

/** "Database Management Systems ( P-LA-203 )" → "p" */
export function placeOfRoom(name: string): string | null {
  const m = /\b(LRC|[A-Z])\s*-\s*[A-Z]{1,3}\s*-?\s*\d{2,}/.exec(name.toUpperCase()) ?? /\b([A-Z])\s*-\s*\d{3}\b/.exec(name.toUpperCase());
  const p = m && placeById.get(m[1].toLowerCase());
  return p && !p.closed && (p.kind === "study" || p.second === "study") ? p.id : null;
}

export function ago(ms: number): string {
  const m = Math.floor(ms / 60_000);
  return m < 1 ? "Just now" : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h`;
}

const mins = (t: string) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(t);
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
};
const clock = (t: string) => {
  const m = mins(t);
  return `${((Math.floor(m / 60) + 11) % 12) + 1}:${String(m % 60).padStart(2, "0")}`;
};

/**
 * Where someone is, from the best thing they share: a live point, then the
 * place they tapped, or the block their class is in right now, whichever is newer.
 */
export function whereIs(row: MapRow, classes: { from: string; to: string; name: string }[] | null, now: Date): Spot | null {
  const t = now.getTime();
  const valid = Date.parse(row.until) > t;
  const since = Date.parse(row.since) || 0;
  if (valid && row.x !== null && row.y !== null) {
    const live = t - since < 100_000;
    return { place: row.place, at: [row.x, row.y], note: live ? "Live" : ago(t - since), live };
  }
  const minute = now.getHours() * 60 + now.getMinutes();
  const c = row.classes ? (classes ?? []).find((q) => mins(q.from) <= minute && minute < mins(q.to)) : undefined;
  const block = c ? placeOfRoom(c.name) : null;
  if (valid && row.place) {
    const began = block ? new Date(now).setHours(0, mins(c!.from), 0, 0) : 0;
    if (since >= began) return { place: row.place, note: ago(t - since), live: false };
  }
  return block ? { place: block, note: `In class till ${clock(c!.to)}`, live: false } : null;
}

const HOSTEL_AREAS = PLACES.filter((p) => p.kind === "hostel").flatMap((p) => p.hit);

export type Fix = { kind: "away" } | { kind: "rough" } | { kind: "on"; at: [number, number]; share: { place: string | null; x: number | null; y: number | null } };

/** A GPS reading, turned into what the map shows and the little that is shared. */
export function readFix(lat: number, lng: number, accuracy: number): Fix {
  const [x, y] = planFromGps(lat, lng);
  if (!onCampus(x, y)) return { kind: "away" };
  if (accuracy > 70) return { kind: "rough" };
  const at: [number, number] = [Math.round(x), Math.round(y)];
  // GPS is out by a few metres, so the edge of a hostel counts as inside it:
  // better to say "in hostel" to someone at the wall than to give a room's side away.
  const exact = placeAt(x, y);
  const hostel = exact ? exact.kind === "hostel" : HOSTEL_AREAS.some(([a, b, c, d]) => x > a - 9 && x < c + 9 && y > b - 9 && y < d + 9);
  const p = exact ?? placeAt(x, y, 5);
  const id = hostel ? "hostel" : p && publicPlace(p.id);
  if (id === "hostel") return { kind: "on", at, share: { place: id, x: null, y: null } };
  return { kind: "on", at, share: { place: id, x: at[0], y: at[1] } };
}
