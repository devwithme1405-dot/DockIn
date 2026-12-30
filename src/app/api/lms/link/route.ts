import { z } from "zod";
import { appToken, siteName } from "@/server/lms/client";
import { lmsEndpoint } from "@/server/lms/route";
import { saveCreds } from "@/server/lms/store";

const Body = z.object({ username: z.string().trim().min(1).max(120), password: z.string().min(1).max(200) });

/** Connects an LMS login (Moodle id and password) for iPhone and the web. Few tries an hour, so DockIn is no way to guess passwords. */
export const POST = lmsEndpoint("link", { body: Body, perHour: 10 }, async ({ me, sb, body: { username, password } }) => {
  const token = await appToken(username, password); // throws auth / webonly on bad creds or app sign-in off
  // A name is nice to have; the token is what matters.
  const name = await siteName(token).catch(() => "");
  await saveCreds(sb, me, username, password, token, name);
  return { connected: true, name };
});
