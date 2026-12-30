"use client";

import { QrCode as QrIcon, UserPlus, UserRound, Users } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import type { SheetName } from "@/components/circle/words";
import { Avatar } from "@/components/ui";
import type { Friend, Group } from "@/lib/types";

interface MyCircleProps {
  accepted: Friend[];
  groups: Group[] | undefined;
  setFriendsOpen: Dispatch<SetStateAction<boolean>>;
  setNewGroupOpen: Dispatch<SetStateAction<boolean>>;
  setProblem: Dispatch<SetStateAction<string | null>>;
  setSheet: Dispatch<SetStateAction<SheetName>>;
  unreadChats: number;
}

export function MyCircle({ accepted, groups, setFriendsOpen, setNewGroupOpen, setProblem, setSheet, unreadChats }: MyCircleProps) {
  return (
    <>
      {/* The circle: a soft paper card with who is in it. */}
      <section className="sunset anim-pop relative mx-4 mt-3 overflow-hidden rounded-[26px] px-4 pt-4 pb-3.5">
        <span className="blob anim-float -top-8 -right-6 size-28" aria-hidden />
        <span className="blob anim-float -bottom-10 left-20 size-24 opacity-60" style={{ "--d": "-1.6s" } as React.CSSProperties} aria-hidden />
        <div className="relative flex items-center gap-3">
          <div className="flex -space-x-3">
            {(accepted.length ? accepted.slice(0, 3) : [{ id: "a", name: "A" }, { id: "b", name: "B" }, { id: "c", name: "C" }]).map((f) => (
              <span key={f.id} className="rounded-full ring-[2.5px] ring-surface">
                <Avatar name={f.name} avatar={"avatar" in f ? f.avatar : undefined} size={40} />
              </span>
            ))}
          </div>
          <div className="min-w-0">
            <p className="font-display text-[20px] leading-tight font-extrabold tracking-tight">Your College Circle</p>
            <p className="text-[12.5px] font-medium text-muted">Chats, groups, files and polls in one place</p>
          </div>
        </div>
        <div className="relative mt-3.5 flex gap-2">
          {(
            [
              [accepted.length, accepted.length === 1 ? "friend" : "friends"],
              [(groups ?? []).length, (groups ?? []).length === 1 ? "group" : "groups"],
              [unreadChats, "unread"],
            ] as const
          ).map(([n, label]) => (
            <span key={label} className="flex items-baseline gap-1 rounded-full bg-surface px-3 py-1 text-[12.5px] font-semibold text-muted ring-1 ring-card-edge">
              <span className="text-[15px] font-extrabold text-text tabular-nums">{n}</span> {label}
            </span>
          ))}
        </div>
      </section>

      {/* Quick ways in, each in its own colour. */}
      <div className="mt-3 grid grid-cols-4 gap-2 px-4">
        {(
          [
            ["Add Friend", UserPlus, () => setSheet("add"), "#f2871f", "#d24f1e"],
            ["New Group", Users, () => { setProblem(null); setNewGroupOpen(true); }, "#2f9c8c", "#1e7266"],
            ["My QR", QrIcon, () => setSheet("me"), "#e0566c", "#b23650"],
            ["Friends", UserRound, () => setFriendsOpen(true), "#4b7fc4", "#2f5c9a"],
          ] as const
        ).map(([label, Icon, go, tint, tint2], i) => (
          <button
            key={label}
            onClick={go}
            className="tile-tint anim-pop flex flex-col items-center gap-1.5 rounded-2xl px-1 pt-3 pb-2.5 transition-transform active:scale-95"
            style={{ "--tint": tint, "--tint-2": tint2, "--d": `${80 + i * 55}ms` } as React.CSSProperties}
          >
            <span className="tile-icon grid size-10 place-items-center rounded-xl">
              <Icon size={20} />
            </span>
            <span className="w-full truncate text-center text-[12px] font-bold">{label}</span>
          </button>
        ))}
      </div>
    </>
  );
}
