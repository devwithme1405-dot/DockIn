import { camuStatus } from "@/server/camu/session";
import { endpoint, wording } from "@/server/http";

/** Is this student's MyCamu linked? For showing Connect or connected. */
export const GET = endpoint({ name: "camu.status", who: "student", say: wording.text }, async ({ me }) => ({ ok: true, data: await camuStatus(me) }));
