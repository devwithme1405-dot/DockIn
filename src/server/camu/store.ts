/**
 * Where a student's MyCamu login lives on the server: the password and the live
 * session cookie, both encrypted (AES-256-GCM) with a key only the server has
 * (CAMU_ENC_KEY). The table itself is service-role only (RLS, no policies), so
 * these two walls together mean a stored password is useless without the server
 * key even to someone who reaches the database. Server-only.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { seal } from "../vault";
import type { CamuIds } from "./client";

export interface CamuCredRow {
  user_id: string;
  email: string;
  pwd_enc: string;
  ids: CamuIds | null;
  session_enc: string | null;
  session_at: string | null;
  name: string | null;
  stu_id: string | null;
  last_ok: string | null;
}

export async function getCreds(sb: SupabaseClient, userId: string): Promise<CamuCredRow | null> {
  const { data } = await sb.from("camu_creds").select("*").eq("user_id", userId).maybeSingle();
  return (data as CamuCredRow) ?? null;
}

/** Saves (or replaces) a student's MyCamu login after a successful sign-in. */
export async function saveCreds(sb: SupabaseClient, userId: string, email: string, password: string, ids: CamuIds, sessionCookie: string): Promise<void> {
  const now = new Date().toISOString();
  const { error } = await sb.from("camu_creds").upsert({
    user_id: userId,
    email: email.trim(),
    pwd_enc: seal(password),
    ids,
    session_enc: seal(sessionCookie),
    session_at: now,
    name: ids.name,
    stu_id: ids.stuId,
    linked_at: now,
    last_ok: now,
  });
  if (error) throw new Error(error.message);
}

/** Stores a freshly renewed session cookie (and marks the login as working). */
export async function saveSession(sb: SupabaseClient, userId: string, sessionCookie: string, ids?: CamuIds): Promise<void> {
  const now = new Date().toISOString();
  await sb
    .from("camu_creds")
    .update({ session_enc: seal(sessionCookie), session_at: now, last_ok: now, ...(ids ? { ids, stu_id: ids.stuId, name: ids.name } : {}) })
    .eq("user_id", userId);
}

/** MyCamu refused the saved password: `last_ok` empty means "connect again" (session.ts). */
export async function dropPassword(sb: SupabaseClient, userId: string): Promise<void> {
  await sb.from("camu_creds").update({ last_ok: null, session_enc: null }).eq("user_id", userId);
}

export async function deleteCreds(sb: SupabaseClient, userId: string): Promise<void> {
  await sb.from("camu_creds").delete().eq("user_id", userId);
}
