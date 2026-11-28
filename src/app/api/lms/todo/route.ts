import { todo } from "@/lib/lms/client";
import { withLms, lmsStatus } from "@/lib/lms/session";
import { run } from "@/lib/lms/route";

/** The student's LMS to-do list (assignments/quizzes with deadlines). */
export async function GET(req: Request): Promise<Response> {
  return run(req, async (userId) => {
    const items = await withLms(userId, (token) => todo(token));
    const s = await lmsStatus(userId);
    return { connected: true, name: s.name, items, syncedAt: Date.now() };
  });
}
