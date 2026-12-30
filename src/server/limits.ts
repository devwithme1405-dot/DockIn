import { isMissing } from "@/lib/remote";
import { serviceDb } from "./db";

/**
 * How often one person may do one thing. Counted in the database (rate_ok,
 * migration 0038), because the site runs on many machines at once; until that
 * is there, and for things that happen all the time, on this machine only.
 */
const here = new Map<string, { n: number; until: number }>();

/** On this machine only: free, and enough where the database has a limit of its own. */
export function allowHere(key: string, times: number, secs: number, now = Date.now()): boolean {
  const e = here.get(key);
  if (!e || e.until <= now) {
    if (here.size > 20_000) for (const [k, v] of here) if (v.until <= now) here.delete(k);
    here.set(key, { n: 1, until: now + secs * 1000 });
    return true;
  }
  return ++e.n <= times;
}

export async function allow(key: string, times: number, secs: number): Promise<boolean> {
  // Refused here already: no need to ask.
  if (!allowHere(key, times, secs)) return false;
  const sb = serviceDb();
  if (!sb) return true;
  const { data, error } = await sb.rpc("rate_ok", { p_key: key, p_limit: times, p_secs: secs });
  if (error) {
    if (!isMissing(error)) console.error(JSON.stringify({ level: "warn", where: "limits", message: error.message }));
    return true; // the count is broken, not the caller
  }
  return data !== false;
}
