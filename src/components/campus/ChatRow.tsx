"use client";

import type { PointerEvent } from "react";
import { BellOff, Camera, Check, CheckCheck, CircleAlert, Clock, FileText, Image as Picture, ListTodo, Mic, PenSquare, Pin, Users, Vote } from "lucide-react";
import { gist } from "@/components/chat/words";
import { Avatar, cx } from "@/components/ui";
import { type ChatMessage, isPhoto, isVoice } from "@/lib/chat/types";
import { Streak } from "./Streak";
import { snapUi, useSnaps, waiting, type Snap } from "@/lib/campus/snaps";

export interface ChatRowData {
  thread: string;
  name: string;
  avatar?: string;
  /** Set for a group: its emoji. */
  emoji: string | null;
  when: string;
  unread: number;
  pinned: boolean;
  muted: boolean;
  /** The friend, in a chat between two. */
  friend: string | null;
  last: ChatMessage | null;
  /** A first name, in a group. */
  by: string | null;
  /** Typed and not sent yet. */
  draft?: string;
  /** How far my last message got. */
  ticks?: "waiting" | "failed" | "sent" | "delivered" | "read" | null;
}

const ICONS = { task: ListTodo, poll: Vote, file: FileText } as const;

/** What was said last, with a small sign for things that are not words. */
function Preview({ r }: { r: ChatRowData }) {
  const m = r.last;
  if (!m) return <>{r.emoji ? "Start the group chat" : "Say hi"}</>;
  if (m.deleted) return <i>Message deleted</i>;
  const Icon = m.data?.snap ? Camera : isPhoto(m) ? Picture : isVoice(m) ? Mic : m.kind === "text" ? null : ICONS[m.kind];
  return (
    <>
      {r.by && `${r.by}: `}
      {Icon && <Icon size={15} className="mr-1 -mt-0.5 inline" aria-hidden />}
      {gist(m)}
    </>
  );
}

const TICKS = { waiting: Clock, failed: CircleAlert, sent: Check, delivered: CheckCheck, read: CheckCheck } as const;
const TICK_SAYS = { waiting: "Waiting to send", failed: "Not sent", sent: "Sent", delivered: "Delivered", read: "Read" } as const;
function Ticks({ t }: { t: NonNullable<ChatRowData["ticks"]> }) {
  const Icon = TICKS[t];
  return <Icon size={t === "waiting" ? 14 : 17} strokeWidth={2.2} role="img" aria-label={TICK_SAYS[t]} className={cx("mr-1 -mt-0.5 inline shrink-0", t === "read" ? "text-[#1e9bd7]" : t === "failed" ? "text-danger" : "")} />;
}

/** What the list shows: everything, only unread, or groups and the work shared in them. */
export function ChatParts({ on, unread, onPick, onNew }: { on: "all" | "unread" | "groups"; unread: number; onPick: (p: "all" | "unread" | "groups") => void; onNew?: () => void }) {
  return (
    <div className="cp-parts">
      <div role="tablist" aria-label="Chats">
        {(
          [
            ["all", "All chats"],
            ["unread", unread ? `Unread ${unread > 99 ? "99+" : unread}` : "Unread"],
            ["groups", "Groups"],
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={on === id} onClick={() => onPick(id)}>
            {label}
          </button>
        ))}
      </div>
      {onNew && (
        <button type="button" onClick={onNew} aria-label="New chat" className="cp-new">
          <PenSquare size={19} strokeWidth={2.2} />
        </button>
      )}
    </div>
  );
}

/** A face, with a ring while a snap or a story of theirs is there. */
export function Face({ name, avatar, emoji, size, snap, story }: { name: string; avatar?: string; emoji?: string | null; size: number; snap?: boolean; story?: "new" | "seen" }) {
  return (
    <span className={cx("block shrink-0 rounded-full", snap ? "cp-ring" : story === "new" ? "cp-ring-story" : story && "cp-ring-seen")}>
      {emoji !== null && emoji !== undefined && !avatar ? (
        <span className="grid place-items-center rounded-full bg-mess-soft text-mess" style={{ width: size, height: size, fontSize: size * 0.44 }}>
          {emoji === "👥" ? <Users size={size * 0.44} strokeWidth={2.2} /> : emoji}
        </span>
      ) : (
        <Avatar name={name} avatar={avatar} size={size} />
      )}
    </span>
  );
}

export function CampusChatRow({
  r,
  me,
  picked,
  press,
}: {
  r: ChatRowData;
  me: string;
  picked: boolean;
  /** Tap, and hold to pick several. */
  press: { onClick: () => void; onPointerDown: (e: PointerEvent) => void; onPointerMove: (e: PointerEvent) => void; onPointerUp: () => void; onPointerCancel: () => void };
}) {
  const snaps = useSnaps();
  const mine: Snap[] = r.friend ? waiting(snaps, me, r.friend) : [];
  const streak = r.friend ? snaps.streaks.get(r.friend) : undefined;
  const going = r.friend ? snaps.sending.find((s) => s.to.includes(r.friend!)) : undefined;
  const loud = r.unread > 0 && !r.muted;
  const canSnap = !!r.friend && snaps.ready.has(r.friend);
  return (
    <li className={cx("cp-chat", picked && "cp-chat-on")}>
      <button type="button" {...press} onContextMenu={(e) => e.preventDefault()} className="flex min-w-0 flex-1 items-center gap-3.5 py-2.5 text-left select-none [-webkit-touch-callout:none]">
        <span className="relative">
          <Face name={r.name} avatar={r.avatar} emoji={r.emoji} size={56} snap={mine.length > 0} />
          {picked && (
            <span className="absolute -right-0.5 -bottom-0.5 grid size-6 place-items-center rounded-full border-[2.5px] border-bg bg-safe text-white">
              <Check size={13} strokeWidth={3.4} />
            </span>
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-1.5">
            <span className="min-w-0 truncate text-[17px] font-bold tracking-[-0.01em]">{r.name}</span>
            {streak && (
              <span className="shrink-0 self-center text-[14px]">
                <Streak {...streak} />
              </span>
            )}
            {r.pinned && <Pin size={13} className="shrink-0 self-center text-muted" fill="currentColor" aria-label="Pinned" />}
            {r.muted && <BellOff size={13} className="shrink-0 self-center text-muted" aria-label="Muted" />}
            <span className={cx("ml-auto shrink-0 pl-2 text-[13px] tnum", loud ? "font-bold text-accent" : "text-muted")}>{r.when}</span>
          </span>
          <span className="mt-0.5 flex items-center gap-2">
            <span className={cx("min-w-0 flex-1 truncate text-[15px]", loud ? "font-semibold text-text" : "text-muted")}>{mine.length ? <b className="text-accent">{mine.length > 1 ? `${mine.length} new snaps` : "New snap"}</b> : going ? <b className="text-accent">{going.stuck ? "Snap waits for the network" : "Sending your snap"}</b> : r.draft && !r.unread ? <><b className="text-accent">Draft: </b>{r.draft}</> : <>{r.ticks && <Ticks t={r.ticks} />}<Preview r={r} /></>}</span>
            {r.unread > 0 && !mine.length && <span className={cx("cp-count", r.muted && "cp-count-off")}>{r.unread > 99 ? "99+" : r.unread}</span>}
          </span>
        </span>
      </button>
      {mine.length > 0 ? (
        <button type="button" className="cp-snapkey cp-snapkey-new" onClick={() => snapUi({ kind: "view", ids: mine.map((s) => s.id) })} aria-label={`Open the snap from ${r.name}`}>
          Open
        </button>
      ) : (
        canSnap && (
          <button type="button" className="cp-snapkey" onClick={() => snapUi({ kind: "camera", to: r.friend! })} aria-label={`Send ${r.name} a snap`}>
            <Camera size={21} strokeWidth={2.1} />
          </button>
        )
      )}
    </li>
  );
}

/** People you have not talked to yet: faces to tap, not a list of empty chats. */
export function SayHi({ rows, onOpen }: { rows: ChatRowData[]; onOpen: (thread: string) => void }) {
  if (!rows.length) return null;
  return (
    <section aria-label="Say hi to" className="mt-5">
      <h3 className="px-5 text-[16px] font-bold">Say hi to</h3>
      <ul className="mt-2 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
        {rows.map((r) => (
          <li key={r.thread}>
            <button type="button" onClick={() => onOpen(r.thread)} className="flex w-[104px] flex-col items-center rounded-3xl bg-card px-2 pt-3.5 pb-3 active:bg-surface-2">
              <Face name={r.name} avatar={r.avatar} emoji={r.emoji} size={52} />
              <span className="mt-2 w-full truncate text-center text-[14px] font-bold">{r.emoji !== null ? r.name : r.name.split(" ")[0]}</span>
              <span className="mt-1.5 rounded-full bg-ink px-3.5 py-1 text-[13px] font-bold text-on-ink">{r.emoji !== null ? "Open" : "Say hi"}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
