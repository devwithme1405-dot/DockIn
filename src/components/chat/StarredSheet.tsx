"use client";

import { Star } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import { dayLabel, gist } from "@/components/chat/words";
import { Sheet } from "@/components/ui";
import type { ChatMessage, ChatPerson } from "@/lib/chat";

interface StarredSheetProps {
  byId: Map<string, ChatMessage>;
  jumpTo: (id: string) => void;
  me: string | null;
  people: Map<string, ChatPerson>;
  setStarredOpen: Dispatch<SetStateAction<boolean>>;
  starred: { id: string; thread: string; at: number; }[] | undefined;
  starredOpen: boolean;
}

export function StarredSheet({ byId, jumpTo, me, people, setStarredOpen, starred, starredOpen }: StarredSheetProps) {
  return (
    <Sheet open={starredOpen} onClose={() => setStarredOpen(false)} title="Starred messages">
      {(starred ?? []).length === 0 ? (
        <p className="py-6 text-center text-[14px] text-muted">Hold a message and tap Star to keep it here.</p>
      ) : (
        <ul className="max-h-[60vh] space-y-1.5 overflow-y-auto pb-2">
          {[...(starred ?? [])]
            .sort((a, b) => b.at - a.at)
            .map((x) => {
              const m = byId.get(x.id);
              if (!m) return null;
              return (
                <li key={x.id}>
                  <button
                    onClick={() => {
                      setStarredOpen(false);
                      jumpTo(x.id);
                    }}
                    className="flex w-full items-start gap-3 rounded-2xl bg-surface-2 px-3 py-2.5 text-left active:scale-[0.99]"
                  >
                    <Star size={16} className="mt-0.5 shrink-0 fill-current text-[#e0a21b]" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[12.5px] font-bold text-muted">
                        {m.author === me ? "You" : (people.get(m.author)?.name ?? "Someone")} · {dayLabel(m.createdAt)}
                      </span>
                      <span className="line-clamp-2 block text-[14.5px]">{gist(m)}</span>
                    </span>
                  </button>
                </li>
              );
            })}
        </ul>
      )}
    </Sheet>
  );
}
