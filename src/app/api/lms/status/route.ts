import { lmsEndpoint } from "@/server/lms/route";
import { lmsStatus } from "@/server/lms/session";

/** Is the LMS linked for this student? Name and last-ok time when it is. */
export const GET = lmsEndpoint("status", {}, async ({ me }) => {
  const s = await lmsStatus(me);
  return { connected: s.linked, name: s.name, lastOk: s.lastOk ?? null };
});
