import { openWebCamu } from "@/lib/camu/sheet";
import { camuWeb } from "@/lib/camu/web";
import { ARCHIVE, clearWebCamu, clearWebLms, set, syncWebLms } from "@/lib/college/store";
import { lmsWeb } from "@/lib/lms/web";
import { DockIn, isNativeApp } from "@/lib/native";
import { track } from "@/lib/telemetry";

let loginIdTried = false;
/**
 * Sessions that signed in before DockIn read the login id saved their ids
 * without it, so making a pass would ask to "teach" MyCamu. Re-read the ids once,
 * quietly (the renew rides the session already saved — no sign-in, no prompt),
 * so day outs just work. Best-effort; if anything is off it simply does nothing.
 */
export async function ensureCamuLoginId(): Promise<void> {
  if (!isNativeApp() || loginIdTried) return;
  loginIdTried = true;
  try {
    const r = await DockIn.camuCanMakePass();
    if (r.ok || r.connected === false) return;
    await DockIn.renewCamu();
  } catch {
    /* best-effort */
  }
}

export async function connectCamu(): Promise<void> {
  // Web / iPhone: DockIn's own sheet, because MyCamu's page cannot open inside a web app.
  if (!isNativeApp()) return openWebCamu(true);
  try {
    set(await DockIn.connectCamu());
    track("camu.connect", { ok: true });
  } catch (e) {
    const why = String((e as { code?: unknown })?.code ?? "closed");
    track("camu.connect", { ok: false, why });
    // MyCamu's own page did not work out: the other login needs no page.
    if (why === "page" || why === "unreachable") throw new Error("MyCamu isn't opening right now. Add the parents login in Profile instead, or try again in a little while.");
    throw e;
  }
}

export async function connectLms(username: string, password: string): Promise<void> {
  if (!isNativeApp()) {
    // Web / iPhone: link through DockIn's server, then pull the to-do list.
    await lmsWeb.link(username, password);
    await syncWebLms();
    return;
  }
  set(await DockIn.connectLms({ username, password }));
}

export async function disconnect(which: "camu" | "lms"): Promise<void> {
  if (which === "camu") {
    try {
      localStorage.removeItem(ARCHIVE);
    } catch {
      // nothing kept
    }
  }
  if (!isNativeApp() && which === "camu") {
    await camuWeb.unlink();
    clearWebCamu();
    return;
  }
  if (!isNativeApp() && which === "lms") {
    await lmsWeb.unlink().catch(() => {});
    clearWebLms();
    return;
  }
  set(await DockIn.disconnectCollege({ which }));
}
