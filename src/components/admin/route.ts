"use client";

import { useMemo, useSyncExternalStore } from "react";

/**
 * Where one is in DockIn Admin lives in the address: #students/risky?s=<id>.
 * So Back works, a reload stays, and a link can point at one student.
 */
export const PAGES = ["home", "live", "students", "safety", "notify", "growth", "usage", "health", "control"] as const;
export type Page = (typeof PAGES)[number];
export interface Route {
  page: Page;
  tab: string;
  /** A student opened over the page. */
  student: string | null;
}

/** Names from before, still in bookmarks. */
const OLD: Record<string, string> = { command: "home", trust: "safety/flagged", reports: "safety/reports", features: "usage" };

export function parse(hash: string): Route {
  const [path, query] = hash.replace(/^#/, "").split("?");
  const [page, tab = ""] = (OLD[path] ?? path).split("/");
  const s = new URLSearchParams(query ?? "").get("s");
  return { page: (PAGES as readonly string[]).includes(page) ? (page as Page) : "home", tab, student: s && /^[0-9a-f-]{36}$/.test(s) ? s : null };
}

const subs = new Set<() => void>();
const tell = () => subs.forEach((f) => f());
const hashNow = () => window.location.hash;

export function useRoute(): Route {
  const hash = useSyncExternalStore(
    (f) => {
      subs.add(f);
      window.addEventListener("popstate", f);
      window.addEventListener("hashchange", f);
      return () => {
        subs.delete(f);
        window.removeEventListener("popstate", f);
        window.removeEventListener("hashchange", f);
      };
    },
    hashNow,
    () => "",
  );
  return useMemo(() => parse(hash), [hash]);
}

const at = (page: Page, tab: string, student: string | null) => `#${page}${tab ? `/${tab}` : ""}${student ? `?s=${student}` : ""}`;

/** One step back in history, and then something more. */
function stepBack(then: () => void) {
  window.addEventListener("popstate", () => window.setTimeout(then), { once: true });
  window.history.back();
}

/** To a page. From Home it is a step forward; between pages it takes the place of the one before, so Back always comes Home. */
export function go(page: Page, tab = "") {
  const state = window.history.state as { fromHome?: boolean; student?: boolean } | null;
  // Out of the student's panel first, so Back keeps its meaning.
  if (state?.student) return void stepBack(() => go(page, tab));
  const here = parse(hashNow());
  const to = at(page, tab, null);
  if (page === "home" && here.page !== "home" && state?.fromHome) return window.history.back();
  if (here.page === "home" && page !== "home") window.history.pushState({ fromHome: true }, "", to);
  else window.history.replaceState(window.history.state, "", to);
  tell();
  window.scrollTo(0, 0);
}

/** Another tab of the same page. */
export function goTab(tab: string) {
  window.history.replaceState(window.history.state, "", at(parse(hashNow()).page, tab, null));
  tell();
}

export function openStudent(id: string) {
  const r = parse(hashNow());
  const state = window.history.state as { fromHome?: boolean; student?: boolean } | null;
  if (r.student) window.history.replaceState(state, "", at(r.page, r.tab, id));
  else window.history.pushState({ ...state, student: true }, "", at(r.page, r.tab, id));
  tell();
}

export function closeStudent() {
  if ((window.history.state as { student?: boolean } | null)?.student) return window.history.back();
  const r = parse(hashNow());
  window.history.replaceState(window.history.state, "", at(r.page, r.tab, null));
  tell();
}
