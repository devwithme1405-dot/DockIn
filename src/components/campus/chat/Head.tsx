"use client";

import { type ReactNode, useState } from "react";
import { ArrowLeft, BarChart3, Bell, BellOff, ChevronDown, ChevronUp, Files, Info, ListChecks, MoreVertical, Palette, Search, Star, Users, X } from "lucide-react";
import { SnapKey } from "@/components/campus/SnapBubble";
import { Avatar, cx } from "@/components/ui";
import { useBackClose } from "@/lib/backClose";

export type ChatPart = "chat" | "files" | "tasks" | "polls";
const PART: Record<ChatPart, string> = { chat: "Chat", files: "Files and photos", tasks: "Tasks", polls: "Polls" };

interface Props {
  title: string;
  avatar?: string | null;
  emoji?: string | null;
  isGroup: boolean;
  friend: string | null;
  status: string;
  /** Typing, or here right now. */
  live: boolean;
  online: boolean;
  muted: boolean;
  part: ChatPart;
  setPart: (p: ChatPart) => void;
  find: { on: boolean; text: string; at: number; of: number; set: (t: string) => void; step: (by: 1 | -1) => void; open: () => void; close: () => void };
  onClose: () => void;
  onPhoto: () => void;
  onInfo: () => void;
  onMute: () => void;
  onLook: () => void;
  onStarred: () => void;
}

/** The top of a chat: who it is and how they are. Everything else is behind the three dots. */
export function CampusChatHead(p: Props) {
  const [menu, setMenu] = useState(false);
  useBackClose(menu, () => setMenu(false));
  const pick = (f: () => void) => {
    setMenu(false);
    f();
  };
  const row = (Icon: typeof Info, label: string, f: () => void): ReactNode => (
    <button type="button" role="menuitem" onClick={() => pick(f)}>
      <Icon size={19} strokeWidth={2.1} /> {label}
    </button>
  );
  const { find } = p;
  if (find.on)
    return (
      <header className="ct-head">
        <button type="button" className="ct-key" onClick={find.close} aria-label="Close search">
          <ArrowLeft size={23} />
        </button>
        <input autoFocus value={find.text} onChange={(e) => find.set(e.target.value)} onKeyDown={(e) => e.key === "Enter" && find.step(1)} placeholder="Search in this chat" aria-label="Search messages" enterKeyHint="search" className="ct-find" />
        {find.text.trim() && <span className="tnum shrink-0 text-[14px] text-muted">{find.of ? `${find.at + 1} of ${find.of}` : "None"}</span>}
        <button type="button" className="ct-key" disabled={find.of < 2} onClick={() => find.step(1)} aria-label="Older match">
          <ChevronUp size={22} />
        </button>
        <button type="button" className="ct-key !ml-[-8px]" disabled={find.of < 2} onClick={() => find.step(-1)} aria-label="Newer match">
          <ChevronDown size={22} />
        </button>
      </header>
    );
  return (
    <header className="ct-head">
      <button type="button" className="ct-key" onClick={p.onClose} aria-label="Back">
        <ArrowLeft size={23} />
      </button>
      <button type="button" onClick={p.onPhoto} aria-label="View photo" className="relative shrink-0 rounded-full">
        {p.avatar || !p.isGroup ? (
          <Avatar name={p.title} avatar={p.avatar ?? undefined} size={42} />
        ) : (
          <span className="grid size-[42px] place-items-center rounded-full bg-mess-soft text-[20px] text-mess">{!p.emoji || p.emoji === "👥" ? <Users size={20} /> : p.emoji}</span>
        )}
        {p.online && !p.isGroup && <span className="ct-here" aria-hidden />}
      </button>
      <button type="button" onClick={p.onInfo} className="min-w-0 flex-1 py-1 pl-2.5 text-left" aria-label={`${p.title} info`}>
        <span className="flex items-center gap-1.5">
          <b className="truncate text-[17px] leading-tight font-bold tracking-[-0.01em]">{p.title}</b>
          {p.muted && <BellOff size={14} className="shrink-0 text-muted" aria-label="Muted" />}
        </span>
        <span className={cx("block truncate text-[13.5px] leading-snug", p.live ? "font-semibold text-[var(--chat-accent)]" : "text-muted")}>{p.status}</span>
      </button>
      <SnapKey friend={p.friend} name={p.title} />
      <button type="button" className="ct-key" onClick={() => setMenu(true)} aria-label="Chat menu" aria-expanded={menu}>
        <MoreVertical size={21} />
      </button>
      {p.part !== "chat" && (
        <div className="ct-part">
          <b>{PART[p.part]}</b>
          <button type="button" onClick={() => p.setPart("chat")}>
            <X size={16} strokeWidth={2.4} /> Back to chat
          </button>
        </div>
      )}
      {menu && (
        <>
          <div className="ct-clear" onClick={() => setMenu(false)} />
          <div className="ct-menu ct-menu-top" role="menu" aria-label="Chat menu">
            {row(Search, "Search", find.open)}
            {row(Files, "Files and photos", () => p.setPart("files"))}
            {row(ListChecks, "Tasks", () => p.setPart("tasks"))}
            {row(BarChart3, "Polls", () => p.setPart("polls"))}
            {row(Star, "Starred messages", p.onStarred)}
            <hr />
            {row(Palette, "Chat theme and wallpaper", p.onLook)}
            {row(p.muted ? Bell : BellOff, p.muted ? "Unmute" : "Mute notifications", p.onMute)}
            {row(Info, p.isGroup ? "Group info" : "Contact info", p.onInfo)}
          </div>
        </>
      )}
    </header>
  );
}
