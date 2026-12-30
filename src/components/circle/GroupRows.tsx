"use client";

import { MessageCircle } from "lucide-react";
import { Faces } from "@/components/Reactions";
import { Avatar } from "@/components/ui";
import { groupThread } from "@/lib/chat";
import type { Group, Share, ShareState } from "@/lib/types";

interface GroupRowsProps {
  groups: Group[] | undefined;
  openChat: (thread: string) => void;
  shares: Share[] | undefined;
  states: Map<string, ShareState> | undefined;
}

export function GroupRows({ groups, openChat, shares, states }: GroupRowsProps) {
  return (
    <ul className="space-y-3">
      {(groups ?? []).map((g) => {
        const open = (shares ?? []).filter(
          (s) =>
            s.groupId === g.id &&
            !states?.get(s.id)?.submitted &&
            !states?.get(s.id)?.hidden,
        ).length;
        return (
          <li key={g.id}>
            <button
              onClick={() => openChat(groupThread(g.id))}
              className="flex w-full items-center gap-3.5 lift rounded-3xl bg-surface p-4 text-left transition active:scale-[0.99]"
            >
              {g.photo ? (
                <Avatar name={g.name} avatar={g.photo} size={48} />
              ) : (
                <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-surface-2 text-[22px]">
                  {g.emoji ?? "👥"}
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[16px] font-medium">{g.name}</span>
                <span className="mt-1 flex items-center gap-2">
                  <Faces people={g.faces ?? []} total={g.members} />
                  <span className="truncate text-[12.5px] text-muted">
                    {g.members} {g.members === 1 ? "person" : "people"} · {g.code}
                  </span>
                </span>
              </span>
              {open > 0 && (
                <span className="shrink-0 rounded-full bg-orange/15 px-2.5 py-1 text-[12px] font-semibold text-mess tabular-nums">
                  {open} open
                </span>
              )}
              <MessageCircle size={18} className="shrink-0 text-mess" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
