"use client";

import { useSyncExternalStore } from "react";
import type { ThreadId } from "@/lib/chat/types";

/** What was typed in a chat and not sent yet, kept on this phone until it is. */
const KEY = "dockin-chat-drafts";
type Drafts = Readonly<Record<ThreadId, string>>;
const NONE: Drafts = {};
let all: Drafts | null = null;
const subs = new Set<() => void>();

function read(): Drafts {
  if (all) return all;
  try {
    all = JSON.parse(localStorage.getItem(KEY) || "{}") as Drafts;
  } catch {
    all = NONE;
  }
  return all;
}

export const draftOf = (thread: ThreadId): string => read()[thread] ?? "";

export function setDraft(thread: ThreadId, text: string): void {
  const now = read();
  if ((now[thread] ?? "") === text) return;
  const next: Record<ThreadId, string> = { ...now };
  if (text.trim()) next[thread] = text.slice(0, 4000);
  else delete next[thread];
  save(next);
}

export const clearDrafts = (): void => save(NONE);

function save(next: Drafts) {
  all = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* kept while DockIn is open */
  }
  subs.forEach((f) => f());
}

export const useDrafts = (): Drafts =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => void subs.delete(f);
    },
    read,
    () => NONE,
  );
