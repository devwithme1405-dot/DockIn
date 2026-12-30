import { z } from "zod";
import { approvePass } from "@/server/camu/client";
import { camuSession } from "@/server/camu/route";

/** Approves the student's own pass. */
export const POST = camuSession("approve", { body: z.object({ passId: z.string().min(1).max(64) }), perHour: 30 }, async (s, { body }) => ({ code: await approvePass(s, body.passId) }));
