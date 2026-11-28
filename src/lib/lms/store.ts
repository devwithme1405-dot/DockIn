/**
 * Where a student's LMS login lives on the server: the password and the Moodle
 * web-service token, both encrypted (AES-256-GCM) with the same server-only key
 * as MyCamu (CAMU_ENC_KEY). The table is service-role only (RLS, no policies).
 * Server-only.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { seal, open, service, camuConfigured } from "../camu/store";

export { seal, open, service };

/** The LMS bridge is configured when the shared MyCamu server key + Supabase are. */
export const lmsConfigured = camuConfigured;

export interface LmsCredRow {
  user_id: string;
  username: string;
  pwd_enc: string;
  token_enc: string | null;
  token_at: string | null;
  name: string | null;
  last_ok: string | null;
}

export async function getCreds(sb: SupabaseClient, userId: string): Promise<LmsCredRow | null> {
  const { data } = await sb.from("lms_creds").select("*").eq("user_id", userId).maybeSingle();
  return (data as LmsCredRow) ?? null;
}

/** Saves (or replaces) a student's LMS login after a successful sign-in. */
export async function saveCreds(sb: SupabaseClient, userId: string, username: string, password: string, token: string, name: string): Promise<void> {
  const now = new Date().toISOString();
  const { error } = await sb.from("lms_creds").upsert({
    user_id: userId,
    username: username.trim(),
    pwd_enc: seal(password),
    token_enc: seal(token),
    token_at: now,
    name: name || null,
    linked_at: now,
    last_ok: now,
  });
  if (error) throw new Error(error.message);
}

/** Stores a freshly renewed token (and marks the login as working). */
export async function saveToken(sb: SupabaseClient, userId: string, token: string, name?: string): Promise<void> {
  const now = new Date().toISOString();
  await sb
    .from("lms_creds")
    .update({ token_enc: seal(token), token_at: now, last_ok: now, ...(name ? { name } : {}) })
    .eq("user_id", userId);
}

export async function markOk(sb: SupabaseClient, userId: string): Promise<void> {
  await sb.from("lms_creds").update({ last_ok: new Date().toISOString() }).eq("user_id", userId);
}

export async function deleteCreds(sb: SupabaseClient, userId: string): Promise<void> {
  await sb.from("lms_creds").delete().eq("user_id", userId);
}
