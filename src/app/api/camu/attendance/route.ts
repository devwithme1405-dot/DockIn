import { attendance } from "@/server/camu/client";
import { camuSession } from "@/server/camu/route";

/** Overall and per-subject attendance. */
export const GET = camuSession("attendance", {}, attendance);
