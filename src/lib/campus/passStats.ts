import type { CamuPass } from "@/lib/v3/camuPass";

/** What a month (or all of it) of passes adds up to. Cancelled, refused and never-approved ones never happened. */
export interface PassTotals {
  dayouts: number;
  leaves: number;
  /** Nights away on leave. */
  nights: number;
  /** Average minutes out on a day out, from the gate's own out and in times. Null: no finished one yet. */
  avgOut: number | null;
  /** Day outs that average is made of. */
  timed: number;
  longest: number | null;
}

const minutes = (c: CamuPass) => {
  if (!c.outAt || !c.inAt) return null;
  const m = Math.round((Date.parse(c.inAt) - Date.parse(c.outAt)) / 60_000);
  // A pass scanned in the next day (or never properly) would drown the rest.
  return Number.isFinite(m) && m > 0 && m <= 16 * 60 ? m : null;
};

/** Minutes spent out on a finished pass. */
export const outFor = minutes;

export function passTotals(items: CamuPass[], month?: string): PassTotals {
  const real = items.filter((c) => c.state !== "cancelled" && c.state !== "rejected" && c.state !== "applied" && c.kind !== "other" && (!month || c.fromDate.slice(0, 7) === month));
  const day = real.filter((c) => c.kind === "dayout");
  const leave = real.filter((c) => c.kind === "leave");
  const outs = day.map(minutes).filter((m): m is number => m !== null);
  return {
    dayouts: day.length,
    leaves: leave.length,
    nights: leave.reduce((n, c) => n + Math.max(0, Math.round((Date.parse(c.toDate) - Date.parse(c.fromDate)) / 864e5)), 0),
    avgOut: outs.length ? Math.round(outs.reduce((a, b) => a + b, 0) / outs.length) : null,
    timed: outs.length,
    longest: outs.length ? Math.max(...outs) : null,
  };
}

/** 200 → "3h 20m". */
export const howLong = (m: number | null): string => (m === null ? "--" : m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}`);
