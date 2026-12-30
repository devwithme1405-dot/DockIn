"use client";

import type { Dispatch, SetStateAction } from "react";
import { Avatar, Sheet } from "@/components/ui";
import { directThread, groupThread } from "@/lib/chat";
import type { Friend, Group } from "@/lib/types";

interface NewChatSheetProps {
  accepted: Friend[];
  composing: boolean;
  groups: Group[] | undefined;
  me: string | null;
  openChat: (thread: string) => void;
  setComposing: Dispatch<SetStateAction<boolean>>;
}

export function NewChatSheet({ accepted, composing, groups, me, openChat, setComposing }: NewChatSheetProps) {
  return (
    <Sheet open={composing} onClose={() => setComposing(false)} title="New chat">
      <ul className="max-h-[60vh] space-y-1 overflow-y-auto pb-2">
        {(groups ?? []).map((g) => (
          <li key={g.id}>
            <button
              onClick={() => {
                setComposing(false);
                openChat(groupThread(g.id));
              }}
              className="flex w-full items-center gap-3 rounded-2xl px-2 py-2 text-left active:bg-surface-2"
            >
              <span className="grid size-11 place-items-center rounded-full bg-mess-soft text-[20px]">{g.emoji ?? "👥"}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-bold">{g.name}</span>
                <span className="block text-[12.5px] text-muted">{g.members} people</span>
              </span>
            </button>
          </li>
        ))}
        {accepted.map((f) => (
          <li key={f.id}>
            <button
              onClick={() => {
                setComposing(false);
                if (me) openChat(directThread(me, f.id));
              }}
              className="flex w-full items-center gap-3 rounded-2xl px-2 py-2 text-left active:bg-surface-2"
            >
              <Avatar name={f.name} avatar={f.avatar} size={44} />
              <span className="min-w-0 flex-1 truncate text-[15px] font-bold">{f.name}</span>
            </button>
          </li>
        ))}
        {(groups?.length ?? 0) + accepted.length === 0 && (
          <li className="py-6 text-center text-[14px] text-muted">Add a friend or make a group first.</li>
        )}
      </ul>
    </Sheet>
  );
}
