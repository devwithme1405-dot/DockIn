"use client";

import { ArrowLeft, BellOff, MoreVertical, Search, X } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import { SnapKey } from "@/components/campus/SnapBubble";
import { Avatar, cx } from "@/components/ui";
import { isCampus } from "@/lib/campus/flag";
import { otherIn } from "@/lib/chat";
import type { ChatRead } from "@/lib/chat/types";

interface ChatHeadProps {
  TABS: readonly [readonly ["chat", "Chat"], readonly ["files", "Files"], readonly ["tasks", "Tasks"], readonly ["polls", "Polls"]];
  avatar: string | null | undefined;
  emoji: string | null | undefined;
  find: string;
  finding: boolean;
  isGroup: boolean;
  me: string | null;
  onClose: () => void;
  online: number;
  pref: ChatRead | undefined;
  setFind: Dispatch<SetStateAction<string>>;
  setFinding: Dispatch<SetStateAction<boolean>>;
  setInfo: Dispatch<SetStateAction<boolean>>;
  setMenu: Dispatch<SetStateAction<boolean>>;
  setPhoto: Dispatch<SetStateAction<boolean>>;
  setView: Dispatch<SetStateAction<"chat" | "files" | "tasks" | "polls">>;
  status: string;
  thread: string;
  title: string;
  typing: string[];
  view: "chat" | "files" | "tasks" | "polls";
}

export function ChatHead({ TABS, avatar, emoji, find, finding, isGroup, me, onClose, online, pref, setFind, setFinding, setInfo, setMenu, setPhoto, setView, status, thread, title, typing, view }: ChatHeadProps) {
  return (
    <header className="chat-head relative z-10 pt-[max(0.4rem,var(--sat))]">
      <div className="flex items-center gap-1 px-1.5 pb-1">
        <button onClick={onClose} aria-label="Back" className="grid size-11 place-items-center rounded-full active:bg-black/5">
          <ArrowLeft size={23} />
        </button>
        <button onClick={() => setPhoto(true)} aria-label="View photo" className="shrink-0 rounded-full">
          {avatar || !isGroup ? (
            <Avatar name={title} avatar={avatar ?? undefined} size={40} />
          ) : (
            <span className="grid size-10 place-items-center rounded-full bg-surface-2 text-[19px]">{emoji ?? "👥"}</span>
          )}
        </button>
        <button onClick={() => setInfo(true)} className="min-w-0 flex-1 px-2 text-left" aria-label={`${title} info`}>
          <span className="flex items-center gap-1.5">
            <span className="truncate text-[16.5px] font-extrabold">{title}</span>
            {pref?.muted && <BellOff size={14} className="shrink-0 text-muted" aria-label="Muted" />}
          </span>
          <span className={cx("flex items-center gap-1.5 truncate text-[12.5px]", typing.length || online > 0 ? "chat-accent font-semibold" : "text-muted")}>
            {!typing.length && online > 0 && <span className="size-2 shrink-0 rounded-full bg-[var(--chat-accent)]" aria-hidden />}
            <span className="truncate">{status || "tap for info"}</span>
          </span>
        </button>
        {isCampus() && <SnapKey friend={me ? otherIn(thread, me) : null} name={title} />}
        <button
          onClick={() => {
            setFinding((v) => !v);
            setFind("");
          }}
          aria-label="Search in chat"
          className="grid size-11 place-items-center rounded-full active:bg-black/5"
        >
          <Search size={20} />
        </button>
        <button onClick={() => setMenu(true)} aria-label="Chat menu" className="grid size-11 place-items-center rounded-full active:bg-black/5">
          <MoreVertical size={20} />
        </button>
      </div>
      {finding ? (
        <div className="px-3 pb-2.5">
          <label className="chat-input flex h-10 items-center gap-2 rounded-full px-3.5 ring-1 ring-black/10">
            <Search size={16} className="shrink-0 text-muted" />
            <input
              autoFocus
              value={find}
              onChange={(e) => setFind(e.target.value)}
              placeholder="Search messages"
              aria-label="Search messages"
              className="h-full min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted"
            />
            <button onClick={() => { setFinding(false); setFind(""); }} aria-label="Close search" className="text-muted">
              <X size={17} />
            </button>
          </label>
        </div>
      ) : (
        <nav className="flex px-2" aria-label="Chat sections">
          {TABS.map(([id, label]) => (
            <button
              key={id}
              onClick={() => setView(id)}
              aria-current={view === id ? "page" : undefined}
              className={cx("relative flex-1 pt-1.5 pb-2.5 text-[13.5px] font-bold transition-colors", view === id ? "chat-accent" : "text-muted")}
            >
              {label}
              <span
                className={cx(
                  "absolute inset-x-5 bottom-0 h-[3px] rounded-t-full bg-[var(--chat-accent)] transition-transform duration-200",
                  view === id ? "scale-x-100" : "scale-x-0",
                )}
              />
            </button>
          ))}
        </nav>
      )}
    </header>
  );
}
