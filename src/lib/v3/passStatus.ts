"use client";

import type { PassStatus } from "@/lib/v3/store";

/** Parent / warden approval as DockIn shows it. */
export function statusOf(r: Record<string, unknown>): PassStatus {
  const all = [r.status, r.prntAp, r.stfAp].map((x) => String(x ?? "").toUpperCase());
  if (all.some((x) => x.includes("REJ"))) return "rejected";
  if (all.some((x) => x.includes("CANC") || x === "CNCL")) return "cancelled";
  if (String(r.prntAp ?? "").toUpperCase() === "APPRVD" || String(r.status ?? "").toUpperCase() === "CMPT") return "approved";
  return "applied";
}
