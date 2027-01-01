"use client";

import { useRef, useState } from "react";
import { Check, CheckCheck, Clock, CornerUpLeft, Forward, RotateCw, Star, Trash2 } from "lucide-react";
import { SolutionCard } from "@/components/solution/SolutionCard";
import { SnapBubble } from "@/components/campus/SnapBubble";
import { CompareInvite } from "@/components/chat/CompareInvite";
import { FileCard } from "@/components/chat/FileCard";
import { PhotoNote } from "@/components/chat/PhotoNote";
import { PollCard } from "@/components/chat/Poll";
import { RichText } from "@/components/chat/RichText";
import { TaskCard } from "@/components/chat/TaskCard";
import { VoiceNote } from "@/components/chat/VoiceNote";
import { clock, gist } from "@/components/chat/words";
import { Avatar, cx } from "@/components/ui";
import { isCampus } from "@/lib/campus/flag";
import { type ChatFile, type ChatMessage, type ChatPerson, isPhoto, isVoice } from "@/lib/chat";

/** Each person in a group gets their own name colour, like WhatsApp. */
const NAME_COLORS = ["#c2561c", "#2b8a7e", "#c03d5a", "#3d6fb0", "#8a6d12", "#5f8a2b", "#b0462f", "#1f7a9a"];
function nameColor(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return NAME_COLORS[Math.abs(h) % NAME_COLORS.length];
}

export function Bubble({
  m,
  quoted,
  quotedName,
  mine,
  showName,
  showAvatar,
  avatarSpace,
  group,
  first,
  last,
  name,
  avatar,
  reacts,
  me,
  people,
  seen,
  delivered,
  seenLabel,
  fresh,
  starred,
  flash,
  myName,
  find,
  onJump,
  onHold,
  onReply,
  onLike,
  onRetry,
}: {
  m: ChatMessage;
  quoted?: ChatMessage;
  quotedName: (id: string) => string;
  mine: boolean;
  showName: boolean;
  showAvatar: boolean;
  avatarSpace: boolean;
  group: boolean;
  first: boolean;
  last: boolean;
  name: string;
  avatar?: string;
  reacts: { emoji: string; userId: string }[];
  me: string | null;
  people: Map<string, ChatPerson>;
  seen: boolean;
  /** Every other person's phone has it (grey ✓✓). */
  delivered: boolean;
  seenLabel: boolean;
  /** Arrived (or was sent) while the chat is open: it pops in. */
  fresh: boolean;
  starred: boolean;
  flash: boolean;
  myName: string;
  /** What is being searched for, lit up in the words. */
  find: string;
  onJump: (id: string) => void;
  onHold: () => void;
  onReply: () => void;
  onLike: () => void;
  onRetry: () => void;
}) {
  const hold = useRef<number | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const lastTap = useRef(0);
  /** This touch was a hold or a swipe: the tap that ends it opens nothing. */
  const used = useRef(false);
  const [dx, setDx] = useState(0);

  // Swipe right to reply (WhatsApp); hold for the menu; double-tap to ❤️ (Instagram).
  const handlers = {
    onPointerDown: (e: React.PointerEvent) => {
      start.current = { x: e.clientX, y: e.clientY };
      used.current = false;
      hold.current = window.setTimeout(() => {
        start.current = null;
        used.current = true;
        setDx(0);
        onHold();
      }, 450);
    },
    onPointerMove: (e: React.PointerEvent) => {
      const s = start.current;
      if (!s) return;
      const x = e.clientX - s.x;
      if (Math.abs(e.clientY - s.y) > 12 || Math.abs(x) > 8) window.clearTimeout(hold.current ?? 0);
      if (Math.abs(e.clientY - s.y) > 24) {
        start.current = null;
        setDx(0);
        return;
      }
      if (x > 8) used.current = true;
      if (x > 0) setDx(Math.min(x, 80));
    },
    onPointerUp: (e: React.PointerEvent) => {
      window.clearTimeout(hold.current ?? 0);
      if (dx > 56) {
        navigator.vibrate?.(12);
        onReply();
      } else if (dx < 6 && start.current) {
        const now = Date.now();
        if (now - lastTap.current < 300 && !m.deleted && !(e.target as Element).closest("button, a")) {
          navigator.vibrate?.(10);
          onLike();
          lastTap.current = 0;
        } else lastTap.current = now;
      }
      start.current = null;
      setDx(0);
    },
    onPointerCancel: () => {
      window.clearTimeout(hold.current ?? 0);
      start.current = null;
      setDx(0);
    },
    onContextMenu: (e: React.MouseEvent) => {
      e.preventDefault();
      // On a phone this comes with the hold, which has already opened it.
      if (!used.current) onHold();
      used.current = true;
      window.clearTimeout(hold.current ?? 0);
    },
    onClickCapture: (e: React.MouseEvent) => {
      if (!used.current) return;
      used.current = false;
      e.preventDefault();
      e.stopPropagation();
    },
  };

  const card = !m.deleted && (m.kind === "poll" || m.kind === "task");
  const jumbo = !m.deleted && m.kind === "text" && !quoted && isJumbo(m.body);
  const campus = isCampus();
  const tail = first && !jumbo && !campus;
  const photo = !m.deleted && isPhoto(m) && !!m.data?.path;
  const voice = !m.deleted && isVoice(m) && !!m.data?.path;
  // Plain text: the time sits at the end of the last line, inside the bubble.
  const snap = !m.deleted && m.data?.snap && campus ? m.data.snap : null;
  const inline = !jumbo && !snap && (m.deleted || (m.kind === "text" && !m.data?.invite) || (photo && !!m.body));
  const over = photo && !m.body;
  const [more, setMore] = useState(false);
  const long = m.kind === "text" && m.body.length > 700;
  const mentionsMe = !mine && !!myName && new RegExp(`@${escapeRe(myName.split(" ")[0])}\\b`, "i").test(m.body);
  const counts = new Map<string, number>();
  for (const r of reacts) counts.set(r.emoji, (counts.get(r.emoji) ?? 0) + 1);
  const mineReact = reacts.find((r) => r.userId === me)?.emoji;
  const meta = (
    <>
      {starred && <Star size={11} className="fill-current" aria-label="Starred" />}
      {m.editedAt && !m.deleted && <span className="italic">edited</span>}
      <span>{clock(m.createdAt)}</span>
      {mine &&
        !m.deleted &&
        !m.failed &&
        // WhatsApp: 🕓 waiting · ✓ on the server · ✓✓ on their phone · blue ✓✓ read.
        (m.pending ? (
          <span role="img" aria-label="Waiting to send" className="inline-flex">
            <Clock size={12} />
          </span>
        ) : seen ? (
          <span role="img" aria-label="Read" className="tick-read inline-flex">
            <CheckCheck size={15} />
          </span>
        ) : delivered ? (
          <span role="img" aria-label="Delivered" className="inline-flex">
            <CheckCheck size={15} />
          </span>
        ) : (
          <span role="img" aria-label="Sent" className="inline-flex">
            <Check size={14} />
          </span>
        ))}
    </>
  );

  return (
    <div id={`msg-${m.id}`} className={cx("relative flex items-end gap-2", mine ? "justify-end" : "justify-start", first ? "mt-[var(--gap-first)]" : "mt-[var(--gap)]")}>
      {dx > 10 && (
        <span className="absolute top-1/2 left-1 grid size-8 -translate-y-1/2 place-items-center rounded-full bg-orange/15 text-mess" style={{ opacity: Math.min(1, dx / 56) }}>
          <CornerUpLeft size={16} />
        </span>
      )}
      {group && avatarSpace && !mine && <span className="w-8 shrink-0">{showAvatar && <Avatar name={name} avatar={avatar} size={32} />}</span>}
      <div
        className={cx("min-w-0 touch-pan-y", card ? "w-[84%]" : "max-w-[80%]", mine && "flex flex-col items-end")}
        style={{ transform: dx ? `translateX(${dx}px)` : undefined, transition: dx ? "none" : "transform 180ms ease-out" }}
      >
        <div
          {...handlers}
          data-box=""
          className={cx(
            photo ? "cv-has-photo p-[3px]" : "px-3 py-1.5",
            "leading-snug [overflow-wrap:anywhere] select-none",
            // WhatsApp-style: the first of a run has a tail at its top corner.
            mine
              ? cx("bubble-out", "rounded-[var(--r)]", tail ? "bubble-tail rounded-tr-none" : !(campus && first) && "rounded-tr-[6px]", !last && "rounded-br-[6px]")
              : cx("bubble-in", "rounded-[var(--r)]", tail ? "bubble-tail rounded-tl-none" : !(campus && first) && "rounded-tl-[6px]", !last && "rounded-bl-[6px]"),
            "relative",
            jumbo && "!bg-transparent !shadow-none !px-1",
            mentionsMe && "ring-2 ring-[var(--chat-accent)]/60",
            fresh && "anim-bubble",
            flash && "flash-hit",
            card && "w-full",
            m.deleted && "italic opacity-70",
          )}
        >
          {m.data?.fwd && !m.deleted && (
            <p className="mb-0.5 flex items-center gap-1 text-[12.5px] text-muted italic">
              <Forward size={13} aria-hidden /> Forwarded
            </p>
          )}
          {showName && (
            <p className={cx("mb-0.5 text-[12.5px] font-extrabold", photo && "px-2 pt-0.5")} style={{ color: nameColor(m.author) }}>
              {name}
            </p>
          )}
          {quoted && !m.deleted && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onJump(quoted.id);
              }}
              className="mb-1 flex w-full gap-2 overflow-hidden rounded-lg bg-black/[0.05] py-1 pr-2.5 text-left"
            >
              <span className="w-[3px] shrink-0 rounded-full" style={{ background: campus && mine ? "currentColor" : nameColor(quoted.author) }} />
              <span className="min-w-0">
                <span className="block text-[12.5px] font-extrabold" style={{ color: campus && mine ? undefined : nameColor(quoted.author) }}>
                  {quotedName(quoted.author)}
                </span>
                <span className="block truncate text-[13px] text-muted">{gist(quoted)}</span>
              </span>
            </button>
          )}
          {m.deleted ? (
            <span className="text-muted">
              <Trash2 size={13} className="mr-1.5 inline align-[-2px]" />
              This message was deleted
              <span className="invisible ml-2 inline-flex items-center gap-1 text-[11px]" aria-hidden>
                {meta}
              </span>
            </span>
          ) : m.kind === "poll" && m.data?.options ? (
            <PollCard m={m} people={people} />
          ) : m.kind === "file" && m.data?.path && (m.data as ChatFile).solution?.title ? (
            <SolutionCard f={m.data as ChatFile} mine={mine} from={name} sentAt={m.createdAt} />
          ) : photo ? (
            <>
              <PhotoNote f={m.data as ChatFile} sending={!!m.pending} from={mine ? "You" : name} />
              {m.body && (
                <span className="block px-2 pt-1.5 pb-0.5 whitespace-pre-wrap">
                  <RichText text={m.body} find={find} />
                  <span className="invisible ml-2 inline-flex items-center gap-1 text-[11px] leading-none" aria-hidden>
                    {meta}
                  </span>
                </span>
              )}
            </>
          ) : voice ? (
            <VoiceNote id={m.id} f={m.data as ChatFile} />
          ) : m.kind === "file" && m.data?.path ? (
            <FileCard f={m.data as ChatFile} />
          ) : m.kind === "task" && m.data ? (
            <TaskCard t={m.data} mine={mine} />
          ) : m.kind === "text" && m.data?.invite === "compare" ? (
            <CompareInvite mine={mine} from={name} />
          ) : snap ? (
            <SnapBubble id={snap} mine={mine} />
          ) : jumbo ? (
            <span className="block text-[44px] leading-tight">{m.body.trim()}</span>
          ) : (
            <span className="whitespace-pre-wrap">
              <RichText text={long && !more ? `${m.body.slice(0, 600).trimEnd()}…` : m.body} find={find} />
              {long && (
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    setMore((v) => !v);
                  }}
                  className="chat-accent ml-1 font-bold"
                >
                  {more ? "Show less" : "Read more"}
                </button>
              )}
              <span className="invisible ml-2 inline-flex items-center gap-1 text-[11px] leading-none" aria-hidden>
                {meta}
              </span>
            </span>
          )}
          {inline ? (
            <span className="absolute right-2.5 bottom-1 flex items-center gap-1 text-[11px] leading-none text-muted">{meta}</span>
          ) : (
            <span className={cx("flex items-center justify-end gap-1 text-[11px]", over ? "cv-over" : "-mb-0.5 mt-0.5 text-muted", voice && "!-mt-[17px]", jumbo && "chat-chip rounded-full px-2 py-0.5")}>{meta}</span>
          )}
        </div>
        {counts.size > 0 && (
          <div className={cx("-mt-1.5 flex gap-1", mine ? "mr-2 justify-end" : "ml-2")}>
            {[...counts].map(([e, n]) => (
              <span
                key={e}
                className={cx("flex items-center gap-1 rounded-full border bg-card px-2 py-0.5 text-[12.5px] shadow-sm", mineReact === e ? "border-orange" : "border-card-edge")}
              >
                {e}
                {n > 1 && <span className="text-[11.5px] font-bold text-muted">{n}</span>}
              </span>
            ))}
          </div>
        )}
        {seenLabel && <p className="mt-0.5 mr-1 text-[11px] font-semibold text-muted">Seen</p>}
        {m.failed && (
          <button onClick={onRetry} className="mt-1 flex items-center gap-1 text-[12px] font-semibold text-danger">
            <RotateCw size={12} /> Not sent — tap to retry
          </button>
        )}
      </div>
    </div>
  );
}

/** 1–3 emoji and nothing else: shown big, without a bubble. */
function isJumbo(text: string): boolean {
  const t = text.trim();
  if (!t || t.length > 24) return false;
  if (!/^(?:\p{Extended_Pictographic}|\p{Emoji_Component}|\u200d|\ufe0f|\s)+$/u.test(t)) return false;
  const seg = typeof Intl !== "undefined" && "Segmenter" in Intl ? [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(t.replace(/\s/g, ""))].length : t.length / 2;
  return seg >= 1 && seg <= 3 && /\p{Extended_Pictographic}/u.test(t);
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
