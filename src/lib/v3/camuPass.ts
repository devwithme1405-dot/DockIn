"use client";

// ------------------------------------------------------------ MyCamu's own list

/** One pass (or leave) as MyCamu lists it, in DockIn's words. */
export interface CamuPass {
  id: string;
  kind: "dayout" | "leave" | "other";
  /** MyCamu's name for it: "Day Out Pass", "Leave Out Pass", "Leave"… */
  type: string;
  fromDate: string;
  fromTime: string;
  toDate: string;
  toTime: string;
  reason: string;
  state: "applied" | "approved" | "rejected" | "cancelled" | "out" | "back";
  /** Parent approval. */
  parent: "pending" | "approved" | "rejected";
  parentName?: string;
  /** Real times (ISO), when known. */
  appliedAt?: string;
  parentAt?: string;
  outAt?: string;
  inAt?: string;
  files: number;
}
