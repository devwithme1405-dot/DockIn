"use client";

import type { TimeAsk } from "@/lib/outpass";

// ------------------------------------------------------------------ new pass

export interface Reading {
  /** Bumped on every read, so the "got it" chips animate again. */
  n: number;
  heard: string[];
  asks: TimeAsk[];
  needStart: boolean;
}
