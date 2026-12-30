/**
 * Turns a stored LMS login into a usable web-service token for a DockIn user.
 * Reuses the saved token, and signs in again (with the stored password) only when
 * the LMS says the token expired — so a student types their LMS password once and
 * every later action just works. Server-only.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { appToken, LmsError } from "./client";
import { serviceDb } from "../db";
import { open } from "../vault";
import { getCreds, saveToken, type LmsCredRow } from "./store";

async function freshToken(sb: SupabaseClient, userId: string, row: LmsCredRow): Promise<string> {
  const password = open(row.pwd_enc);
  if (!password) throw new LmsError("DockIn can't read your saved LMS login — connect it again.", "credentials");
  const token = await appToken(row.username, password);
  await saveToken(sb, userId, token);
  return token;
}

/**
 * Runs `fn` with a live LMS token for this user. Reuses the saved token; if the
 * LMS reports it expired mid-call, signs in again once and retries. Throws
 * LmsError("credentials") when the user hasn't linked the LMS.
 */
export async function withLms<T>(userId: string, fn: (token: string) => Promise<T>): Promise<T> {
  const sb = serviceDb();
  if (!sb) throw new LmsError("The LMS isn't set up on the server.", "network");
  const row = await getCreds(sb, userId);
  if (!row) throw new LmsError("Connect your LMS login first.", "credentials");

  let token = open(row.token_enc);
  if (!token) token = await freshToken(sb, userId, row);

  try {
    return await fn(token);
  } catch (e) {
    if (e instanceof LmsError && e.kind === "expired") {
      const retry = await freshToken(sb, userId, row);
      return await fn(retry);
    }
    throw e;
  }
}

/** Whether this user has an LMS login stored, with the name and last-ok time. */
export async function lmsStatus(userId: string): Promise<{ linked: boolean; name?: string; lastOk?: string | null }> {
  const sb = serviceDb();
  if (!sb) return { linked: false };
  const row = await getCreds(sb, userId);
  if (!row) return { linked: false };
  return { linked: true, name: row.name ?? undefined, lastOk: row.last_ok };
}
