import { appToken, siteName, LmsError } from "@/lib/lms/client";
import { saveCreds, service } from "@/lib/lms/store";
import { run, body } from "@/lib/lms/route";

/** Connect an LMS login (Moodle id + password), server-side, for iPhone/web. */
export async function POST(req: Request): Promise<Response> {
  return run(req, async (userId) => {
    const { username, password } = await body<{ username?: string; password?: string }>(req);
    const user = String(username ?? "").trim();
    const pass = String(password ?? "");
    if (!user || !pass) throw new LmsError("Enter your LMS username and password.", "auth");

    const token = await appToken(user, pass); // throws auth / webonly on bad creds or app-door-off
    let name = "";
    try {
      name = await siteName(token);
    } catch {
      /* a name is nice-to-have; the token is what matters */
    }
    const sb = service();
    if (!sb) throw new LmsError("The LMS isn't set up on the server.", "network");
    await saveCreds(sb, userId, user, pass, token, name);
    return { connected: true, name };
  });
}
