import { camuEndpoint } from "@/server/camu/route";
import { semesterAttendance } from "@/server/camu/session";

/** Overall and per-subject attendance. */
export const GET = camuEndpoint("attendance", {}, ({ me }) => semesterAttendance(me));
