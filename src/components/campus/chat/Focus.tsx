"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, Copy, CornerUpLeft, EyeOff, Flag, Forward, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { REACTIONS } from "@/components/chat/limits";
import { cx, useToast } from "@/components/ui";
import { useBackClose } from "@/lib/backClose";
import { type ChatMessage, hideMessage, reactMessage, unsendMessage } from "@/lib/chat";
import { db } from "@/lib/db";

const MORE = ["🔥", "💯", "👏", "🤣", "😭", "😍", "🥹", "😅", "😎", "🤔", "😴", "😡", "💀", "🫡", "🤝", "💪", "🎉", "✅", "❌", "👀", "🙌", "🤯", "😬", "🥲", "🍕", "☕", "📚", "🏏"];

/**
 * A message held down: it stays where it was while the rest steps back, with
 * reactions above it and what can be done below.
 */
export function Focus({ m, mine, mineReact, starred, canEdit, seen, onReply, onForward, onEdit, onReport, onClose }: { m: ChatMessage; mine: boolean; mineReact?: string; starred: boolean; canEdit: boolean; /** Who has read it, for mine in a group. */ seen: string | null; onReply: () => void; onForward: () => void; onEdit: () => void; onReport: () => void; onClose: () => void }) {
  useBackClose(true, onClose);
  const toast = useToast();
  const root = useRef<HTMLDivElement>(null);
  const spot = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [place, setPlace] = useState<{ bar: number; top: number; menu: number; side: number; tall: number } | null>(null);

  // A copy of the bubble, exactly over the real one; both move up only if the menu would not fit.
  useLayoutEffect(() => {
    const stage = root.current!.getBoundingClientRect();
    // The app is drawn a little smaller on phones (zoom): what is measured is not what is written in a style.
    const z = stage.height / root.current!.offsetHeight || 1;
    const real = document.querySelector<HTMLElement>(`[id="msg-${m.id}"] [data-box]`);
    if (!real || !spot.current || !list.current) return;
    const r = real.getBoundingClientRect();
    if (!spot.current.firstChild) {
      const copy = real.cloneNode(true) as HTMLElement;
      copy.style.width = `${Math.ceil(r.width / z) + 1}px`;
      copy.classList.remove("anim-bubble", "flash-hit");
      spot.current.append(copy);
    }
    const [bar, gap, safe] = [54, 9, 14];
    const menu = list.current.offsetHeight;
    const high = stage.height / z;
    const room = high - 2 * safe - bar - menu - 2 * gap;
    const tall = Math.min(r.height / z, Math.max(60, room));
    const top = Math.max(safe + bar + gap, Math.min((r.top - stage.top) / z, high - safe - menu - gap - tall));
    setPlace({ bar: top - gap - bar, top, menu: top + tall + gap, side: (mine ? stage.right - r.right : r.left - stage.left) / z, tall });
  }, [m.id, mine, deleting, more]);

  const then = (f: () => void) => {
    onClose();
    f();
  };
  const react = (e: string) => then(() => void reactMessage(m.id, e));
  const star = () => {
    if (starred) void db.starred.delete(m.id);
    else void db.starred.put({ id: m.id, thread: m.thread, at: Date.now() });
    toast.show(starred ? "Removed from Starred" : "Starred");
  };
  const words = m.body && !m.deleted ? m.body : "";
  const side = mine ? { right: place?.side ?? 12 } : { left: place?.side ?? 12 };
  return (
    <div ref={root} className={cx("ct-focus", place && "on")} role="dialog" aria-modal="true" aria-label="Message">
      <div className="ct-shade" onClick={onClose} />
      {!m.deleted && (
        <div className={cx("ct-bar", mine ? "mine" : "theirs")} style={{ top: place?.bar ?? 0 }}>
          {REACTIONS.map((e, i) => (
            <button key={e} type="button" onClick={() => react(e)} aria-label={`React ${e}`} aria-pressed={mineReact === e} style={{ animationDelay: `${i * 22}ms` }}>
              {e}
            </button>
          ))}
          <button type="button" className="ct-more" onClick={() => setMore((v) => !v)} aria-label="More reactions" aria-pressed={more}>
            <Plus size={20} strokeWidth={2.4} />
          </button>
        </div>
      )}
      <div ref={spot} className="ct-spot" style={{ top: place?.top ?? 0, height: place?.tall, ...side }} aria-hidden inert />
      <div ref={list} className="ct-menu" style={{ top: place?.menu ?? 0, ...side }} role="menu">
        {more ? (
          <div className="ct-all">
            {MORE.map((e) => (
              <button key={e} type="button" onClick={() => react(e)} aria-label={`React ${e}`}>
                {e}
              </button>
            ))}
          </div>
        ) : deleting ? (
          <>
            <button type="button" role="menuitem" onClick={() => setDeleting(false)}>
              <ArrowLeft size={19} /> Back
            </button>
            <hr />
            <button type="button" role="menuitem" onClick={() => then(() => void hideMessage(m.id))}>
              <EyeOff size={19} /> Delete for me
            </button>
            {mine && !m.deleted && (
              <button type="button" role="menuitem" className="bad" onClick={() => then(() => void unsendMessage(m.id))}>
                <Trash2 size={19} /> Delete for everyone
              </button>
            )}
          </>
        ) : (
          <>
            {!m.deleted && (
              <button type="button" role="menuitem" onClick={() => then(onReply)}>
                <CornerUpLeft size={19} /> Reply
              </button>
            )}
            {words && (
              <button
                type="button"
                role="menuitem"
                onClick={() => then(() => {
                  void navigator.clipboard?.writeText(words).catch(() => {});
                  toast.show("Copied");
                })}
              >
                <Copy size={19} /> Copy
              </button>
            )}
            {!m.deleted && !m.data?.snap && (
              <button type="button" role="menuitem" onClick={() => then(onForward)}>
                <Forward size={19} /> Forward
              </button>
            )}
            {!m.deleted && (
              <button
                type="button"
                role="menuitem"
                onClick={() => then(star)}
              >
                <Star size={19} fill={starred ? "currentColor" : "none"} /> {starred ? "Unstar" : "Star"}
              </button>
            )}
            {canEdit && (
              <button type="button" role="menuitem" onClick={() => then(onEdit)}>
                <Pencil size={19} /> Edit
              </button>
            )}
            {!mine && !m.deleted && (
              <button type="button" role="menuitem" onClick={() => then(onReport)}>
                <Flag size={19} /> Report
              </button>
            )}
            <button type="button" role="menuitem" className="bad" onClick={() => setDeleting(true)}>
              <Trash2 size={19} /> Delete
            </button>
            {seen !== null && <p>{seen ? `Seen by ${seen}` : "Nobody has seen it yet"}</p>}
          </>
        )}
      </div>
    </div>
  );
}
