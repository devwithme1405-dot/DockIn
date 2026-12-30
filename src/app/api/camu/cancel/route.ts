import { z } from "zod";
import { cancelPass } from "@/server/camu/client";
import { camuSession } from "@/server/camu/route";

/** Cancels a pass. */
export const POST = camuSession("cancel", { body: z.object({ passId: z.string().min(1).max(64) }), perHour: 30 }, (s, { body }) => cancelPass(s, body.passId));
