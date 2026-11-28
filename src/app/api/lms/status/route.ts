import { lmsStatus } from "@/lib/lms/session";
import { run } from "@/lib/lms/route";

/** Is the LMS linked for this user? Name + last-ok time when it is. */
export async function GET(req: Request): Promise<Response> {
  return run(req, async (userId) => {
    const s = await lmsStatus(userId);
    return { connected: s.linked, name: s.name, lastOk: s.lastOk ?? null };
  });
}
