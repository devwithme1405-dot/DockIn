import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Calling the database's own functions. A phone can be running a newer DockIn
 * than the database (a migration is run by hand), so "that function is not
 * there" is an ordinary answer: the caller then reads the tables the older way.
 */

export interface RemoteError {
  message: string;
  code?: string;
}

/** The function or table does not exist on the server (PostgREST's and Postgres's words for it). */
export const isMissing = (e: { code?: string } | null | undefined): boolean => !!e && ["PGRST202", "PGRST205", "42P01", "42883"].includes(e.code ?? "");

/** Asked for once and not there: not asked for again until the app is opened anew. */
const absent = new Set<string>();

/** Its answer, or "missing", or what went wrong. */
export async function callServer<T>(sb: SupabaseClient, name: string, args: Record<string, unknown> = {}, signal?: AbortSignal): Promise<{ data: T } | "missing" | { error: RemoteError }> {
  if (absent.has(name)) return "missing";
  const q = sb.rpc(name, args);
  const { data, error } = await (signal ? q.abortSignal(signal) : q);
  if (!error) return { data: data as T };
  if (!isMissing(error)) return { error };
  absent.add(name);
  return "missing";
}
