import { timetable } from "@/server/camu/client";
import { camuSession } from "@/server/camu/route";

/** The week's timetable: ?from=ISO&to=ISO. */
export const GET = camuSession("timetable", {}, (s, { req }) => {
  const q = new URL(req.url).searchParams;
  return timetable(s, q.get("from")?.slice(0, 40) ?? "", q.get("to")?.slice(0, 40) ?? "");
});
