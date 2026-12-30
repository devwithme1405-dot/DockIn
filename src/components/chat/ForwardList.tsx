"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { Forward } from "lucide-react";
import { Avatar } from "@/components/ui";
import { directThread, groupThread, type ThreadId } from "@/lib/chat";
import { db } from "@/lib/db";

/** Every chat you could forward into: groups first, then friends. */
export function ForwardList({ me, current, onPick }: { me: string | null; current: ThreadId; onPick: (to: ThreadId, label: string) => void }) {
  const groups = useLiveQuery(() => db.groups.toArray(), []);
  const friends = useLiveQuery(() => db.friends.filter((f) => f.status === "accepted").toArray(), []);
  const items = [
    ...(groups ?? []).map((g) => ({ thread: groupThread(g.id), name: g.name, avatar: g.photo ?? undefined, emoji: g.emoji ?? "👥" })),
    ...(friends ?? []).map((f) => ({ thread: me ? directThread(me, f.id) : "", name: f.name, avatar: f.avatar, emoji: null as string | null })),
  ]
    .filter((x) => x.thread)
    // The chat you are in comes first, so re-sharing here is one tap.
    .sort((a, b) => Number(b.thread === current) - Number(a.thread === current));
  if (!items.length) return <p className="py-6 text-center text-[14px] text-muted">No chats yet.</p>;
  return (
    <ul className="max-h-[60vh] space-y-1 overflow-y-auto pb-2">
      {items.map((x) => (
        <li key={x.thread}>
          <button onClick={() => onPick(x.thread, x.name)} className="flex w-full items-center gap-3 rounded-2xl px-2 py-2 text-left active:bg-surface-2">
            {x.avatar ? (
              <Avatar name={x.name} avatar={x.avatar} size={44} />
            ) : (
              <span className="grid size-11 place-items-center rounded-full bg-mess-soft text-[20px]">{x.emoji ?? x.name.charAt(0)}</span>
            )}
            <span className="min-w-0 flex-1 truncate text-[15px] font-bold">
              {x.name}
              {x.thread === current && <span className="ml-1.5 text-[12px] font-semibold text-muted">· this chat</span>}
            </span>
            <Forward size={17} className="text-mess" />
          </button>
        </li>
      ))}
    </ul>
  );
}
