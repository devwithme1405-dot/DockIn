import type { SupabaseClient } from "@supabase/supabase-js";
import { logNote } from "../log";
import { open, seal } from "../vault";
import { type CamuIds, login } from "./client";
import { saveCreds } from "./store";

/**
 * Proof of who a student is, made by the server itself. They type their MyCamu
 * login, MyCamu says whose it is, and what it said goes back to the phone locked
 * with the server's key. The phone can carry that slip to the next step but not
 * write one, so an account made with it cannot be for somebody else.
 */
interface Slip {
  enrollment: string;
  email: string;
  password: string;
  cookie: string;
  ids: CamuIds;
  until: number;
}

/** Long enough to choose a password, short enough to be useless later. */
const LASTS_MS = 20 * 60_000;

export async function prove(email: string, password: string): Promise<{ ticket: string; enrollment: string; stuId: string; name: string } | null> {
  const s = await login(email, password);
  if (!s.enrollment) {
    // Which fields MyCamu does send, never what is in them: enough to teach enrollmentIn() a new name.
    logNote("camu.no_enrollment", { fields: s.fields });
    return null;
  }
  const slip: Slip = { enrollment: s.enrollment, email, password, cookie: s.cookie, ids: s.ids, until: Date.now() + LASTS_MS };
  return { ticket: seal(JSON.stringify(slip)), enrollment: s.enrollment, stuId: s.ids.stuId, name: s.ids.name };
}

/** The slip, or null when it is old or was not written here. */
export function readTicket(ticket: string, now = Date.now()): Slip | null {
  const text = open(ticket);
  if (!text) return null;
  const slip = JSON.parse(text) as Slip;
  return slip.until > now ? slip : null;
}

/** The login they just proved also connects MyCamu, so nobody types it twice. */
export const connectWith = (sb: SupabaseClient, user: string, s: Slip) => saveCreds(sb, user, s.email, s.password, s.ids, s.cookie);
