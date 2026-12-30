"use client";

import type { Dispatch, RefObject, SetStateAction } from "react";
import { EDIT_WINDOW } from "@/components/chat/limits";
import { Bone } from "@/components/Skeleton";
import { Bubble } from "@/components/chat/Bubble";
import { cx } from "@/components/ui";
import { isCampus } from "@/lib/campus/flag";
import { reactMessage, retryMessage, type ChatMessage, type ChatPerson } from "@/lib/chat";
import type { ChatLook } from "@/lib/chatLookTypes";

interface MessageListProps {
  byId: Map<string, ChatMessage>;
  deliveredAll: (m: ChatMessage) => boolean;
  end: RefObject<HTMLDivElement | null>;
  field: RefObject<HTMLTextAreaElement | null>;
  find: string;
  flash: string | null;
  isGroup: boolean;
  jumpTo: (id: string) => void;
  lastMine: ChatMessage | undefined;
  look: ChatLook;
  me: string | null;
  msgs: ChatMessage[] | undefined;
  onScroll: () => void;
  openedAt: number;
  people: Map<string, ChatPerson>;
  reactions: Map<string, { emoji: string; userId: string; }[]>;
  rows: ({ day: string; } | { unread: true; } | { msg: ChatMessage; first: boolean; last: boolean; })[];
  scroller: RefObject<HTMLDivElement | null>;
  seenAll: (m: ChatMessage) => boolean;
  setCanEdit: Dispatch<SetStateAction<boolean>>;
  setHolding: Dispatch<SetStateAction<ChatMessage | null>>;
  setReplyTo: Dispatch<SetStateAction<ChatMessage | null>>;
  starSet: Set<string>;
  status: string;
  title: string;
  typing: string[];
  view: "chat" | "files" | "tasks" | "polls";
}

export function MessageList({ byId, deliveredAll, end, field, find, flash, isGroup, jumpTo, lastMine, look, me, msgs, onScroll, openedAt, people, reactions, rows, scroller, seenAll, setCanEdit, setHolding, setReplyTo, starSet, status, title, typing, view }: MessageListProps) {
  return (
    <div ref={scroller} onScroll={onScroll} className="flex-1 overflow-y-auto overscroll-contain px-3.5 pt-2 pb-3">
      {msgs === undefined && (
        <div className="space-y-3 pt-3" role="status" aria-label="Loading messages">
          {[["w-1/2", false], ["w-2/3", true], ["w-2/5", false], ["w-1/2", true], ["w-3/5", false]].map(([w, mine], i) => (
            <div key={i} className={cx("flex", mine ? "justify-end" : "justify-start")}>
              <Bone className={cx("h-11 rounded-[18px]", w as string)} />
            </div>
          ))}
        </div>
      )}
      {msgs && rows.length === 0 && (
        <div className="mx-auto mt-10 max-w-[17rem] text-center">
          <p className="chat-chip inline-block rounded-2xl px-4 py-3 text-[13.5px] leading-snug">
            {find ? "No messages match." : view !== "chat" ? `No ${view} here yet. Send one with the + button.` : isGroup ? `This is the start of the group. Say hi${isCampus() ? "" : " 👋"}` : `This is the start of your chat with ${title}. Say hi${isCampus() ? "" : " 👋"}`}
          </p>
        </div>
      )}
      {rows.map((r, i) =>
        "day" in r ? (
          <p key={`d-${r.day}-${i}`} className="my-3 text-center">
            <span className="chat-chip rounded-full px-3 py-1 text-[12px] font-bold">{r.day}</span>
          </p>
        ) : "unread" in r ? (
          <p key="unread" className="my-3 text-center">
            <span className="chat-chip chat-accent rounded-full px-3 py-1 text-[12px] font-extrabold">Unread messages</span>
          </p>
        ) : (
          <Bubble
            key={r.msg.id}
            m={r.msg}
            quoted={r.msg.replyTo ? byId.get(r.msg.replyTo) : undefined}
            quotedName={(id) => (id === me ? "You" : (people.get(id)?.name ?? "Someone"))}
            mine={r.msg.author === me}
            showName={isGroup && r.first && r.msg.author !== me}
            showAvatar={look.avatars && isGroup && r.last && r.msg.author !== me}
            avatarSpace={look.avatars && isGroup}
            group={isGroup}
            first={r.first}
            last={r.last}
            name={people.get(r.msg.author)?.name ?? "Someone"}
            avatar={people.get(r.msg.author)?.avatar}
            reacts={reactions.get(r.msg.id) ?? []}
            me={me}
            people={people}
            seen={r.msg.author === me && seenAll(r.msg)}
            delivered={r.msg.author === me && deliveredAll(r.msg)}
            seenLabel={!isGroup && r.msg.id === lastMine?.id && seenAll(r.msg)}
            fresh={r.msg.createdAt > openedAt}
            starred={starSet.has(r.msg.id)}
            flash={flash === r.msg.id}
            myName={me ? (people.get(me)?.name ?? "") : ""}
            onJump={jumpTo}
            onHold={() => {
              if (r.msg.pending) return;
              setHolding(r.msg);
              setCanEdit(r.msg.author === me && r.msg.kind === "text" && !r.msg.deleted && Date.now() - r.msg.createdAt < EDIT_WINDOW);
            }}
            onReply={() => {
              if (r.msg.deleted) return;
              setReplyTo(r.msg);
              field.current?.focus();
            }}
            onLike={() => void reactMessage(r.msg.id, "❤️")}
            onRetry={() => void retryMessage(r.msg)}
          />
        ),
      )}
      {typing.length > 0 && view === "chat" && (
        <div className="typing-in mt-[var(--gap-first)] flex items-center gap-2" aria-live="polite">
          <span className="bubble-in bubble-tail relative flex h-9 items-center gap-[5px] rounded-[var(--r)] rounded-tl-none px-4" aria-label={status}>
            {[0, 1, 2].map((d) => (
              <span key={d} className="typing-dot size-[7px] rounded-full bg-[var(--in-meta)]" style={{ animationDelay: `${d * 180}ms` }} />
            ))}
          </span>
        </div>
      )}
      <div ref={end} />
    </div>
  );
}
