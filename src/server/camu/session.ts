/**
 * Turns a stored MyCamu login into a usable session for a DockIn user. Reuses
 * the saved connect.sid cookie while it's fresh, and signs in again (with the
 * stored password) only when there isn't one or MyCamu says it expired — so a
 * student types their MyCamu password once, and every later action just works.
 * Server-only.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { attendance, CamuError, login, type CamuSession } from "./client";
import { serviceDb } from "../db";
import { open } from "../vault";
import { dropPassword, getCreds, saveSession, type CamuCredRow } from "./store";

const CONNECT_AGAIN = "MyCamu doesn't take your saved password any more. Connect MyCamu again.";

/** Reuse a cached cookie for this long before signing in again (MyCamu's lasts ~30 days). */
const SESSION_FRESH_MS = 14 * 24 * 60 * 60 * 1000;

function fromRow(row: CamuCredRow): CamuSession | null {
  const cookie = open(row.session_enc);
  if (!cookie || !row.ids) return null;
  if (!row.session_at || Date.now() - Date.parse(row.session_at) > SESSION_FRESH_MS) return null;
  return { cookie, ids: row.ids };
}

/**
 * One sign-in per student at a time. Opening DockIn asks for attendance, timetable and
 * mess together; when the session has ended, each would sign in on its own, and the
 * last one could end the others' sessions.
 */
const signingIn = new Map<string, Promise<CamuSession>>();
function freshLogin(sb: SupabaseClient, userId: string, row: CamuCredRow): Promise<CamuSession> {
  const going = signingIn.get(userId);
  if (going) return going;
  const p = signIn(sb, userId, row).finally(() => signingIn.delete(userId));
  signingIn.set(userId, p);
  return p;
}

async function signIn(sb: SupabaseClient, userId: string, row: CamuCredRow): Promise<CamuSession> {
  const password = open(row.pwd_enc);
  if (!password) throw new CamuError("DockIn can't read your saved MyCamu login — connect it again.", "credentials");
  const s = await login(row.email, password).catch(async (e) => {
    if (!(e instanceof CamuError) || e.kind !== "credentials") throw e;
    // Changed in MyCamu. Trying it again and again could lock the login, so it waits to be typed anew.
    await dropPassword(sb, userId);
    throw new CamuError(CONNECT_AGAIN, "credentials");
  });
  await saveSession(sb, userId, s.cookie, s.ids);
  return s;
}

/**
 * Runs `fn` with a live MyCamu session for this user. Reuses the cached session;
 * if MyCamu reports it expired mid-call, signs in again once and retries. Throws
 * CamuError("credentials") when the user hasn't linked MyCamu, so routes can tell
 * the app to show the connect screen.
 */
export async function withCamu<T>(userId: string, fn: (s: CamuSession) => Promise<T>): Promise<T> {
  const sb = serviceDb();
  if (!sb) throw new CamuError("MyCamu isn't set up on the server.", "network");
  const row = await getCreds(sb, userId);
  if (!row) throw new CamuError("Connect your MyCamu login first.", "credentials");
  if (!row.last_ok) throw new CamuError(CONNECT_AGAIN, "credentials");

  let session = fromRow(row);
  if (!session) session = await freshLogin(sb, userId, row);

  try {
    return await fn(session);
  } catch (e) {
    if (e instanceof CamuError && e.kind === "expired") {
      // Another request, maybe on another server, may have signed in again meanwhile.
      const now = await getCreds(sb, userId);
      const newer = now && now.session_at !== row.session_at ? fromRow(now) : null;
      if (newer) {
        try {
          return await fn(newer);
        } catch (again) {
          if (!(again instanceof CamuError) || again.kind !== "expired") throw again;
        }
      }
      return await fn(await freshLogin(sb, userId, now ?? row));
    }
    throw e;
  }
}

/** Signing in again to look for a new semester is done at most this often. */
const SEMESTER_MS = 12 * 3600_000;

/**
 * Attendance, minding that which semester it is comes with the sign-in. One that
 * has no subjects (or is refused) may just be last semester's: signing in again,
 * now and then, picks up the new one.
 */
export async function semesterAttendance(userId: string): Promise<unknown> {
  const empty = (d: unknown) => {
    const a = d as { aSubjectList?: unknown[]; subjectList?: unknown[] } | null;
    return !(a?.aSubjectList?.length || a?.subjectList?.length);
  };
  let refused: CamuError | null = null;
  const got = await withCamu(userId, attendance).catch((e) => {
    if (!(e instanceof CamuError) || e.kind !== "camu") throw e;
    refused = e;
    return null;
  });
  if (!empty(got)) return got;
  const sb = serviceDb();
  const row = sb && (await getCreds(sb, userId));
  if (sb && row?.last_ok && Date.now() - Date.parse(row.session_at ?? "") > SEMESTER_MS) return attendance(await freshLogin(sb, userId, row));
  if (refused) throw refused;
  return got;
}

/** Whether this user has a MyCamu login stored, with the name and last-ok time. */
export async function camuStatus(userId: string): Promise<{ linked: boolean; name?: string; stuId?: string; lastOk?: string | null }> {
  const sb = serviceDb();
  if (!sb) return { linked: false };
  const row = await getCreds(sb, userId);
  if (!row?.last_ok) return { linked: false };
  return { linked: true, name: row.name ?? undefined, stuId: row.stu_id ?? undefined, lastOk: row.last_ok };
}
