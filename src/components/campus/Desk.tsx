"use client";

import { useMemo } from "react";
import { H_DESK, deskArt } from "./art";
import { Art, SceneBar, useMinute } from "./Scene";

/** Your desk: every pending task is a book on the pile. Clear them and the desk is clear. */
export function DeskHead({ pending, overdue, today, next }: { pending: number; overdue: number; today: number; next: string | null }) {
  const t = Math.floor(useMinute() / 10) * 10;
  const art = useMemo(() => deskArt(t, pending), [t, pending]);
  const title = overdue ? `${overdue} overdue` : today ? `${today} due today` : pending ? `${pending} on the desk` : "Desk is clear";
  const line = overdue || today ? `${pending} pending in all` : (next ?? (pending ? "Nothing due today" : "Nothing pending. Enjoy it"));
  return (
    <>
      <SceneBar path="/tasks" title={<>Tasks <span className="text-muted">{pending || ""}</span></>} after={150} />
      <header className="cp-scene" style={{ background: "var(--sc-desk)", minHeight: "calc(var(--sat) + 306px)" }}>
        <Art html={art} h={H_DESK} />
        <div className="relative px-5 pt-[calc(var(--sat)+0.7rem)]">
          <p className="text-[15px] font-semibold">Tasks</p>
          <h1 className="cp-say">{title}</h1>
          <p className="mt-1 line-clamp-1 text-[16px] font-medium">{line}</p>
        </div>
      </header>
    </>
  );
}
