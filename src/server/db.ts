import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "./env";

const OPTIONS = { auth: { persistSession: false, autoRefreshToken: false } };

let service: SupabaseClient | null = null;
/** The database with the server's own rights. Null when the server is not set up. Kept: a new client per request costs a connection. */
export function serviceDb(): SupabaseClient | null {
  const [url, key] = [env.supabaseUrl(), env.serviceKey()];
  if (!url || !key) return null;
  return (service ??= createClient(url, key, OPTIONS));
}

let anon: SupabaseClient | null = null;
/** Who is calling, from the app's own sign-in token; null for nobody. Supabase itself is asked, so a signed-out or banned token does not pass. */
export async function callerId(req: Request): Promise<string | null> {
  const jwt = /^Bearer\s+(\S+)$/i.exec(req.headers.get("authorization") ?? "")?.[1];
  const [url, key] = [env.supabaseUrl(), env.anonKey()];
  if (!jwt || jwt.length > 8192 || !url || !key) return null;
  anon ??= createClient(url, key, OPTIONS);
  const { data } = await anon.auth.getUser(jwt);
  return data.user?.id ?? null;
}
