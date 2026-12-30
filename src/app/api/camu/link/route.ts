import { z } from "zod";
import { login } from "@/server/camu/client";
import { camuEndpoint } from "@/server/camu/route";
import { saveCreds } from "@/server/camu/store";

const Body = z.object({ email: z.string().trim().min(1).max(200), password: z.string().min(1).max(200) });

/** Connects a MyCamu login: tried first, then stored locked. Few tries an hour, so DockIn is no way to guess passwords. */
export const POST = camuEndpoint("link", { body: Body, perHour: 10 }, async ({ me, sb, body: { email, password } }) => {
  const s = await login(email, password);
  await saveCreds(sb, me, email, password, s.ids, s.cookie);
  return { name: s.ids.name, stuId: s.ids.stuId, semName: s.ids.semName };
});
