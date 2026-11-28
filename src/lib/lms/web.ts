"use client";

/**
 * Browser side of the server LMS bridge: thin, typed calls to /api/lms/*. This is
 * what gives iPhone and any browser the LMS feature (connect, to-do, hand-in) the
 * Android app has — the request goes to DockIn's server, which talks to Moodle.
 */

import { useCallback, useEffect, useState } from "react";
import { getSupabase } from "../supabase";
import type { LmsItem } from "../native";

export interface LmsLinkStatus {
  connected: boolean;
  name?: string;
  lastOk?: string | null;
  items?: LmsItem[];
  syncedAt?: number;
}

export class LmsWebError extends Error {
  constructor(
    message: string,
    readonly kind: string = "lms",
    readonly needsLink = false,
    readonly webOnly = false,
  ) {
    super(message);
    this.name = "LmsWebError";
  }
}

async function token(): Promise<string> {
  const sb = getSupabase();
  const t = sb ? (await sb.auth.getSession()).data.session?.access_token : null;
  if (!t) throw new LmsWebError("Sign in again.", "auth");
  return t;
}

type Envelope<T> = { ok?: boolean; data?: T; error?: string; kind?: string; needsLink?: boolean; webOnly?: boolean };

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const t = await token();
  let res: Response;
  try {
    res = await fetch(path, { ...init, headers: { ...(init?.headers ?? {}), authorization: `Bearer ${t}` }, cache: "no-store" });
  } catch {
    throw new LmsWebError("No connection — check your internet.", "network");
  }
  const j = (await res.json().catch(() => ({}))) as Envelope<T>;
  if (!res.ok || !j.ok) {
    throw new LmsWebError(j.error || `Server said ${res.status}`, j.kind ?? "lms", !!j.needsLink || res.status === 440, !!j.webOnly);
  }
  return j.data as T;
}

const getJson = <T>(path: string) => call<T>(path, { method: "GET" });
const postJson = <T>(path: string, b?: unknown) =>
  call<T>(path, { method: "POST", headers: { "content-type": "application/json" }, body: b === undefined ? undefined : JSON.stringify(b) });

export const lmsWeb = {
  status: () => getJson<LmsLinkStatus>("/api/lms/status"),
  link: (username: string, password: string) => postJson<{ connected: boolean; name: string }>("/api/lms/link", { username, password }),
  unlink: () => postJson<{ connected: boolean }>("/api/lms/unlink"),
  todo: () => getJson<LmsLinkStatus>("/api/lms/todo"),
  /** Hand a file in to the student's own assignment. */
  async submit(
    instance: number,
    blob: Blob,
    name: string,
    hint: { cmid?: number | null; title?: string | null } = {},
  ): Promise<{ status: string }> {
    const fd = new FormData();
    fd.append("file", blob, name);
    fd.append("name", name);
    fd.append("instance", String(instance || 0));
    if (hint.cmid) fd.append("cmid", String(hint.cmid));
    if (hint.title) fd.append("title", hint.title);
    return call<{ status: string }>("/api/lms/submit", { method: "POST", body: fd });
  },
};

/** Live LMS link status, refreshed on mount and when the tab comes back. */
export function useLmsLink(): { status: LmsLinkStatus | null; loading: boolean; refresh: () => void } {
  const [status, setStatus] = useState<LmsLinkStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(() => {
    setLoading(true);
    lmsWeb
      .status()
      .then((s) => setStatus(s))
      .catch(() => setStatus({ connected: false }))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => {
    const t = setTimeout(refresh, 0);
    const on = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", on);
    return () => {
      clearTimeout(t);
      document.removeEventListener("visibilitychange", on);
    };
  }, [refresh]);
  return { status, loading, refresh };
}
