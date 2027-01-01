"use client";

import { Users } from "lucide-react";
import { Avatar } from "@/components/ui";

/** An empty chat: who it is with, and something to start with. */
export function Hello({ name, avatar, emoji, isGroup, onSay }: { name: string; avatar?: string | null; emoji?: string | null; isGroup: boolean; onSay: (t: string) => void }) {
  return (
    <div className="ct-hello">
      {avatar || !isGroup ? <Avatar name={name} avatar={avatar ?? undefined} size={92} /> : <span className="grid size-[92px] place-items-center rounded-full bg-mess-soft text-[42px] text-mess">{!emoji || emoji === "👥" ? <Users size={40} /> : emoji}</span>}
      <b>{name}</b>
      <p>{isGroup ? "Nobody has written here yet." : "You have not talked yet."}</p>
      <span>
        {(isGroup ? ["Hi everyone", "Kal class hai?"] : ["Hi", "Kya scene hai?", "Mess chalein?"]).map((t) => (
          <button key={t} type="button" onClick={() => onSay(t)}>
            {t}
          </button>
        ))}
      </span>
    </div>
  );
}
