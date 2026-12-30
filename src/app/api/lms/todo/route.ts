import { todo } from "@/server/lms/client";
import { lmsEndpoint } from "@/server/lms/route";
import { lmsStatus, withLms } from "@/server/lms/session";

/** The student's LMS to-do list: assignments and quizzes with deadlines. */
export const GET = lmsEndpoint("todo", {}, async ({ me }) => {
  const items = await withLms(me, todo);
  const { name } = await lmsStatus(me);
  return { connected: true, name, items, syncedAt: Date.now() };
});
