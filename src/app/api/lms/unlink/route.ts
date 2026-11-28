import { deleteCreds, service } from "@/lib/lms/store";
import { run } from "@/lib/lms/route";

/** Forget this user's stored LMS login. */
export async function POST(req: Request): Promise<Response> {
  return run(req, async (userId) => {
    const sb = service();
    if (sb) await deleteCreds(sb, userId);
    return { connected: false };
  });
}
