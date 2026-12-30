import { deleteCreds } from "@/server/camu/store";
import { endpoint, wording } from "@/server/http";

/** Forgets this student's saved MyCamu login. */
export const POST = endpoint({ name: "camu.unlink", who: "student", say: wording.text }, async ({ me, sb }) => {
  await deleteCreds(sb, me);
  return { ok: true };
});
