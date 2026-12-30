"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { signedInId } from "@/lib/supabase";

/** The signed-in person's id, once known. Read it anywhere; it is set only from here. */
export let myId: string | null = null;

export const setMe = (id: string | null) => {
  myId = id;
};

export function chatMe(): string | null {
  return myId;
}

/**
 * Who is signed in, from the session saved on this phone — no network. Every
 * send path uses this, so a pull that failed on a weak signal can never leave
 * chat thinking nobody is signed in.
 */
export async function ensureMe(): Promise<string | null> {
  if (myId) return myId;
  myId = await signedInId();
  return myId;
}

/** Hook: your user id, resolved from the saved session. */
export function useChatMe(): string | null {
  return useLiveQuery(async () => (await ensureMe()) ?? "", []) || null;
}

/** A request that may hang on a dead line: give up after a while instead. */
export function deadline(ms = 20_000): AbortSignal {
  const c = new AbortController();
  setTimeout(() => c.abort(), ms);
  return c.signal;
}
