"use client";

import { useEffect, useState } from "react";
import { BookImage, Check, Loader2, SendHorizontal } from "lucide-react";
import { PICS, SPOTS } from "@/components/campus/snap/choices";
import { Streak } from "@/components/campus/Streak";
import { Avatar, cx } from "@/components/ui";
import { seasonOf } from "@/lib/campus/season";
import { COLORS } from "@/lib/campus/snapArt";
import { pullSnaps, useSnaps } from "@/lib/campus/snaps";
import { fmtTime, nowHM, toDateStr } from "@/lib/dates";
import { useFriends } from "@/lib/hooks";

export function Colors({ value, onPick, className }: { value: string; onPick: (c: string) => void; className?: string }) {
  return (
    <div className={cx("flex justify-center gap-2.5 px-4", className)} role="radiogroup" aria-label="Colour">
      {COLORS.map((c, i) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={c === value}
          aria-label={`Colour ${i + 1}`}
          onClick={() => onPick(c)}
          className={cx("size-9 rounded-full border-[3px] border-white transition-transform", c === value && "scale-125")}
          style={{ background: c }}
        />
      ))}
    </div>
  );
}

export function StickerSheet({ onClose, onPic, onCard }: { onClose: () => void; onPic: (src: string) => void; onCard: (title: string, sub: string) => void }) {
  const d = new Date();
  const time = fmtTime(nowHM());
  const day = d.toLocaleDateString("en-GB", { weekday: "long" });
  const date = d.toLocaleDateString("en-GB", { day: "numeric", month: "long" });
  const year = d.getMonth() === 11 ? d.getFullYear() + 1 : d.getFullYear();
  const cards: [string, string][] = [[time, day], [day, date], ...(seasonOf(toDateStr()) === "newyear" ? ([[`Happy ${year}`, "From Bennett"]] as [string, string][]) : []), ["Bunk?", "Yes or no"], ["Chai?", "Who is coming"], ["Exam mode", "Do not disturb"]];
  return (
    <div className="sp-dim" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sp-sheet" role="dialog" aria-label="Stickers">
        <h2 className="text-[22px] font-bold tracking-[-0.025em]">Stickers</h2>
        <div className="mt-3 max-h-[52vh] overflow-y-auto overscroll-contain">
          <div className="flex flex-wrap gap-2">
            {cards.map(([a, b]) => (
              <button key={a} type="button" onClick={() => onCard(a, b)} className="rounded-2xl bg-card px-4 py-2 text-center leading-tight active:scale-95">
                <b className="block text-[16.5px]">{a}</b>
                <small className="text-[12.5px] font-semibold text-accent">{b}</small>
              </button>
            ))}
          </div>
          <h3 className="mt-5 text-[15.5px] font-bold">Where are you?</h3>
          <div className="-mx-5 mt-2 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
            {SPOTS.map((p) => (
              <button key={p.id} type="button" onClick={() => onCard(p.name, "Bennett University")} className="h-10 shrink-0 rounded-full bg-surface-2 px-4 text-[14.5px] font-bold active:scale-95">
                {p.name}
              </button>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-5 gap-2 pb-2">
            {PICS.map((p) => (
              <button key={p} type="button" onClick={() => onPic(p)} className="grid aspect-square place-items-center rounded-2xl active:bg-card" aria-label={`Sticker, ${p.split("-").pop()!.replace(".webp", "")}`}>
                {/* eslint-disable-next-line @next/next/no-img-element -- a small local picture */}
                <img src={p} alt="" width={58} height={58} loading="lazy" draggable={false} />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function SnapPick({ me, busy, onClose, onSend }: { me: string; busy: boolean; onClose: () => void; onSend: (to: string[], story: boolean) => void }) {
  const snaps = useSnaps();
  const friends = useFriends();
  useEffect(() => void pullSnaps(me, 15_000), [me]);
  const [on, setOn] = useState<string[]>([]);
  const [story, setStory] = useState(false);
  const all = (friends ?? []).filter((f) => f.status === "accepted");
  const last = (id: string) => snaps.list.reduce((m, s) => (s.receiver === id || s.sender === id ? Math.max(m, s.at) : m), 0);
  const ready = all.filter((f) => snaps.ready.has(f.id)).sort((a, b) => last(b.id) - last(a.id));
  const later = all.length - ready.length;
  const flip = (id: string) => setOn((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  const row = (id: string, name: string, note: React.ReactNode, picked: boolean, tap: () => void, face: React.ReactNode) => (
    <li key={id}>
      <button type="button" role="checkbox" aria-checked={picked} aria-label={name} onClick={tap} className="flex w-full items-center gap-3.5 py-2 text-left">
        {face}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16.5px] font-bold">{name}</span>
          {note && <span className="block text-[14px] text-muted">{note}</span>}
        </span>
        <span className={cx("grid size-7 place-items-center rounded-full", picked ? "bg-[#ff7a33] text-[#15171c]" : "border-2 border-muted/60")}>{picked && <Check size={16} strokeWidth={3.4} />}</span>
      </button>
    </li>
  );
  const n = on.length;
  return (
    <div className="sp-dim" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sp-sheet" role="dialog" aria-label="Send to">
        <h2 className="text-[22px] font-bold tracking-[-0.025em]">Send to</h2>
        <ul className="mt-2 max-h-[46vh] overflow-y-auto overscroll-contain">
          {snaps.plus &&
            row(
              "story",
              "My story",
              "All your friends, for 24 hours",
              story,
              () => setStory((s) => !s),
              <span className="grid size-12 place-items-center rounded-full bg-[#0f4d49] text-white">
                <BookImage size={22} />
              </span>,
            )}
          {ready.map((f) => {
            const k = snaps.streaks.get(f.id);
            return row(f.id, f.name, k ? <Streak {...k} words /> : "", on.includes(f.id), () => flip(f.id), <Avatar name={f.name} avatar={f.avatar} size={48} />);
          })}
          {row(me, "Yourself", "See how a snap looks when it arrives", on.includes(me), () => flip(me), <Avatar name="You" size={48} />)}
        </ul>
        {later > 0 && <p className="mt-2 text-[14px] text-muted">{later === 1 ? "1 friend" : `${later} friends`} can get snaps once their DockIn has them.</p>}
        <button type="button" disabled={(!n && !story) || busy} onClick={() => onSend(on, story)} className="mt-4 flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-ink text-[16.5px] font-bold text-on-ink disabled:opacity-35">
          {busy ? <Loader2 size={20} className="animate-spin" /> : <SendHorizontal size={19} />} {n > 1 ? `Send to ${n}` : "Send"}
        </button>
      </div>
    </div>
  );
}
