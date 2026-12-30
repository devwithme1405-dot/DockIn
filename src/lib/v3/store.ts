import type { CamuPass } from "./camuPass";
import Dexie, { type Table } from "dexie";
import type { PassDraft } from "../outpass";

/**
 * DockIn 3's own small database, kept apart from the main one so the test
 * build can never disturb the everyday data or its sync. Lives only on this
 * phone for now.
 */

/** Where an outpass stands. "saved" = filled in DockIn, not yet in MyCamu. */
export type PassStatus = "saved" | "applied" | "approved" | "rejected" | "cancelled";

export interface PassRecord extends PassDraft {
  id: string;
  createdAt: number;
  updatedAt: number;
  status: PassStatus;
  /** The parent-approval mail screenshot (leave). */
  proof?: Blob;
  proofName?: string;
  via: "assistant" | "manual";
  /** MyCamu's id for this pass, when DockIn sent it there itself. */
  camuId?: string;
  /** Sent to MyCamu by DockIn (not just saved here). */
  sentByDockIn?: boolean;
  /** The pass as MyCamu holds it, last time DockIn checked. */
  camu?: CamuPass;
  /** When DockIn last read it back from MyCamu (ms). */
  verifiedAt?: number;
}

class V3Db extends Dexie {
  passes!: Table<PassRecord, string>;
  constructor() {
    super("dockin-v3");
    this.version(1).stores({
      passes: "id, createdAt, status",
      ask: "id, at", // the old assistant chat; still on phones that had it
    });
  }
}

export const v3db = new V3Db();

export const newId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
