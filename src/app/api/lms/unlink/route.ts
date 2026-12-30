import { lmsEndpoint } from "@/server/lms/route";
import { deleteCreds } from "@/server/lms/store";

/** Forgets this student's saved LMS login. */
export const POST = lmsEndpoint("unlink", {}, async ({ me, sb }) => {
  await deleteCreds(sb, me);
  return { connected: false };
});
