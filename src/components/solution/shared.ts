"use client";

import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import type { ChatFile } from "@/lib/chat";
import { db } from "@/lib/db";
import { useTasks } from "@/lib/hooks";
import { assignInstance, type ChatSolution, findMyAssignment } from "@/lib/solution";
import type { Task } from "@/lib/types";

export const LMS_HOME = "https://lms.bennett.edu.in/";
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Only ever called from event handlers, to pace the animations. */
export function clock(): number {
  return performance.now();
}
export const size = (n: number) => (n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`);
export const first = (s: string) => s.trim().split(/\s+/)[0] || s;

export function dueLabel(t: { dueDate?: string | null; dueTime?: string | null }): string {
  if (!t.dueDate) return "No deadline";
  const d = new Date(`${t.dueDate}T${t.dueTime ?? "23:59"}:00`);
  if (Number.isNaN(d.getTime())) return "";
  const day = d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
  const time = d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }).toLowerCase();
  return `${day} · ${time}`;
}

/** Splits text around the given strings so they can be marked. */
export function marked(text: string, marks: string[]): (string | { m: string })[] {
  const keys = marks.map((m) => m.trim()).filter((m) => m.length > 1);
  if (!keys.length) return [text];
  const re = new RegExp(`(${keys.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
  return text.split(re).map((part, i) => (i % 2 === 1 ? { m: part } : part));
}

export function swapText(text: string, swaps: { find: string; replace: string }[]): string {
  let out = text;
  for (const s of swaps) {
    if (s.find.trim().length < 2 || !s.replace.trim()) continue;
    out = out.replace(new RegExp(s.find.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+"), "gi"), s.replace.trim());
  }
  return out;
}

// ---------------------------------------------------------------------------
// In the chat: the solution card

/** Who has handed this in: my LMS task for the same assignment, if I have one. */
export function useMyTask(sol: ChatSolution | undefined): { task: Task | null; ready: boolean } {
  const tasks = useTasks();
  if (!sol || !tasks) return { task: null, ready: !!tasks };
  return { task: findMyAssignment(sol, tasks), ready: true };
}

/** Types `text` out once `start` ms have passed; returns how much is showing. */
export function useTyped(text: string, start: number, every = 55): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    let i = 0;
    let timer = 0;
    const begin = window.setTimeout(() => {
      timer = window.setInterval(() => {
        i += 1;
        setN(i);
        if (i >= text.length) window.clearInterval(timer);
      }, every);
    }, start);
    return () => {
      window.clearTimeout(begin);
      window.clearInterval(timer);
    };
  }, [text, start, every]);
  return Math.min(n, text.length);
}

// ---------------------------------------------------------------------------
// On the Tasks page

/** Solutions friends sent for this assignment (newest first), from any chat. */
export function useSolutionsFor(task: Task | null | undefined): { id: string; f: ChatFile; from: string; author: string }[] {
  return (
    useLiveQuery(async () => {
      if (!task || assignInstance(task.id) === null) return [];
      const rows = await db.messages.filter((m) => m.kind === "file" && !m.deleted && !!(m.data as ChatFile | null)?.solution?.title).toArray();
      const friends = new Map((await db.friends.toArray()).map((x) => [x.id, x.name]));
      return rows
        .filter((m) => findMyAssignment((m.data as ChatFile).solution!, [task]) !== null)
        .sort((a, b) => b.createdAt - a.createdAt)
        .map((m) => {
          const f = m.data as ChatFile;
          return { id: m.id, f, from: friends.get(m.author) ?? f.solution!.authorName ?? "A friend", author: m.author };
        })
        .filter((x, i, all) => all.findIndex((y) => y.f.path === x.f.path) === i);
    }, [task?.id, task?.title]) ?? []
  );
}
