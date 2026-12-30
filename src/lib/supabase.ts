import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Supabase wants the bare project address. The dashboard shows several longer
 * ones next to it — the REST endpoint ends in `/rest/v1` — and pasting one of
 * those makes every sign-in call land on a path that does not exist, which comes
 * back as a flat 404 with nothing to tell you why. Keep only the origin, so a
 * trailing slash or a copied path cannot break the deployment.
 */
export function projectOrigin(raw: string | undefined): string | undefined {
  const trimmed = raw?.trim();
  if (!trimmed) return undefined;
  try {
    return new globalThis.URL(trimmed).origin;
  } catch {
    return undefined;
  }
}

const URL = projectOrigin(process.env.NEXT_PUBLIC_SUPABASE_URL);
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

/** The project address, already tidied. Used by the few calls that bypass the client. */
export const SUPABASE_URL = URL;

/**
 * Limit sign-up to one college's email domain, or leave it unset for anyone.
 * The database is what actually enforces this (see allowed_domain() in the
 * migrations); here it only shapes the wording and the placeholder, so the two
 * can never disagree in a way that locks someone out of a screen they are
 * allowed to use.
 */
export const ALLOWED_DOMAIN = process.env.NEXT_PUBLIC_ALLOWED_DOMAIN?.trim() || null;

export const isCloudConfigured = Boolean(URL && KEY);

let client: SupabaseClient | null = null;

/** The Supabase client, or null when the app runs without a cloud project (local only). */
export function getSupabase(): SupabaseClient | null {
  if (!URL || !KEY) return null;
  if (typeof window === "undefined") return null;
  if (!client) {
    client = createClient(URL, KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: "pkce",
      },
    });
  }
  return client;
}

/**
 * The signed-in user's id. Asking Supabase can need the network (an expired
 * token gets refreshed); on a dead line that fails — so fall back to the
 * session saved on this phone. A weak signal must never look like "signed out":
 * that is how a message used to vanish.
 */
export async function signedInId(): Promise<string | null> {
  const sb = getSupabase();
  if (!sb) return null;
  try {
    const { data } = await sb.auth.getSession();
    if (data.session?.user.id) return data.session.user.id;
  } catch {
    /* fall through to what is saved */
  }
  return savedUserId();
}

function savedUserId(): string | null {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !/^sb-.+-auth-token$/.test(k)) continue;
      const v = JSON.parse(localStorage.getItem(k) || "null") as { user?: { id?: string } } | null;
      if (v?.user?.id) return v.user.id;
    }
  } catch {
    /* nothing saved */
  }
  return null;
}
