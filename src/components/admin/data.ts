"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** The last answer to each question, so a page opened again is there at once and only freshens up. */
const kept = new Map<string, { data: unknown; at: number }>();
export const forget = () => kept.clear();

export interface Loaded<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  /** When this was answered. */
  at: number | null;
  reload: () => Promise<void>;
  set: (v: T) => void;
}

/** Asks for something under a name; the name changing means another question. A late answer to an old one is dropped. */
export function useData<T>(key: string, ask: () => Promise<T>): Loaded<T> {
  const read = () => kept.get(key) as { data: T; at: number } | undefined;
  const [, redraw] = useState(0);
  const [state, setState] = useState<{ key: string; error: string | null; loading: boolean }>({ key, error: null, loading: true });
  if (state.key !== key) setState({ key, error: null, loading: true });
  const fn = useRef(ask);
  const now = useRef(key);
  useEffect(() => {
    fn.current = ask;
    now.current = key;
  });
  const reload = useCallback(async () => {
    const mine = key;
    const open = () => now.current === mine;
    if (open()) setState({ key: mine, error: null, loading: true });
    try {
      const data = await fn.current();
      kept.set(mine, { data, at: Date.now() });
      if (open()) setState({ key: mine, error: null, loading: false });
    } catch (e) {
      if (open()) setState({ key: mine, error: (e as Error).message || "Could not load this", loading: false });
    }
  }, [key]);
  useEffect(() => {
    const id = window.setTimeout(() => void reload());
    return () => window.clearTimeout(id);
  }, [reload]);
  const got = read();
  return {
    data: got?.data ?? null,
    at: got?.at ?? null,
    error: state.error,
    loading: state.loading,
    reload,
    set: (v) => {
      kept.set(key, { data: v, at: Date.now() });
      redraw((n) => n + 1);
    },
  };
}

/** Asks again every `ms` while the page is being looked at, and when it is looked at again. */
export function useAuto(reload: () => unknown, ms: number) {
  const r = useRef(reload);
  useEffect(() => {
    r.current = reload;
  });
  useEffect(() => {
    let last = Date.now();
    const ask = () => {
      if (document.visibilityState !== "visible") return;
      last = Date.now();
      void r.current();
    };
    const id = window.setInterval(ask, ms);
    const back = () => Date.now() - last > 10_000 && ask();
    document.addEventListener("visibilitychange", back);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", back);
    };
  }, [ms]);
}

/** Draws again every `ms`, so "2 min ago" stays true. */
export function useTick(ms = 20_000) {
  const [, set] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => set((n) => n + 1), ms);
    return () => window.clearInterval(id);
  }, [ms]);
}
