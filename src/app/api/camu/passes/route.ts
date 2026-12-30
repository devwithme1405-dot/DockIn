import { passes } from "@/server/camu/client";
import { camuSession } from "@/server/camu/route";

/** This student's gate passes and leaves. */
export const GET = camuSession("passes", {}, passes);
