import { z } from "zod";
import { subjectHistory } from "@/server/camu/client";
import { camuSession } from "@/server/camu/route";

/** Every class of one subject this semester. */
export const POST = camuSession("history", { body: z.object({ subjectId: z.string().min(1).max(64) }) }, (s, { body }) => subjectHistory(s, body.subjectId));
