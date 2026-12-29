"use client";

import { useEffect, useMemo, useState } from "react";
import { Bell, ChartNoAxesColumn, Check, Coffee, QrCode, ScanLine, Search, UserPlus, UserRound, Users } from "lucide-react";
import { Avatar, Sheet, cx, useToast } from "@/components/ui";
import { directThread, sendMessage } from "@/lib/chat";
import { toDateStr } from "@/lib/dates";
import { freeNow, type FreeRow } from "@/lib/freeNow";
import { pullFriendStats, useFriendStats, type FriendStatsData } from "@/lib/friendStats";
import { clock } from "@/lib/campus/day";
import { isOffline } from "@/lib/net";
import type { Friend } from "@/lib/types";
import { SceneBar, useMinute } from "./Scene";

type P = { f: Friend; s: FriendStatsData | null };
let pulledAt = 0;

/**
 * The top of Friends: everyone in one row, those with no class right now first.
 * It only knows who shares their day; nobody is guessed at.
 */
export function PeopleHead({
  friends,
  me,
  requests,
  unread,
  searching,
  onBell,
  onSearch,
  onScan,
  onAdd,
  onChat,
}: {
  friends: Friend[];
  me: string | null;
  requests: number;
  /** Unread messages from a friend. */
  unread: (id: string) => number;
  searching: boolean;
  onBell: () => void;
  onSearch: () => void;
  onScan: () => void;
  onAdd: () => void;
  onChat: (id: string) => void;
}) {
  const t = useMinute();
  const stats = useFriendStats();
  const [chai, setChai] = useState(false);
  useEffect(() => {
    if (!me || isOffline() || Date.now() - pulledAt < 5 * 60_000) return;
    pulledAt = Date.now();
    void pullFriendStats().catch(() => {});
  }, [me, t]);

  const today = toDateStr();
  const { free, busy, rest } = useMemo(() => {
    const rows = freeNow<P>(friends.map((f) => ({ f, s: stats?.get(f.id) ?? null })), today, t).rows;
    return { free: rows.filter((r) => r.slots && !r.current), busy: rows.filter((r) => r.current), rest: rows.filter((r) => !r.slots) };
  }, [friends, stats, today, t]);
  // Outside college hours "free" says nothing: nobody has class at night.
  const day = t >= 480 && t < 1080 && busy.length + free.filter((r) => r.slots!.length).length > 0;
  const sub = !friends.length
    ? "Chats, groups, files and polls with your batch"
    : day
      ? [free.length && `${free.length} free now`, busy.length && `${busy.length} in class`].filter(Boolean).join(", ")
      : `${friends.length} ${friends.length === 1 ? "friend" : "friends"}`;

  const buttons = (
    <>
      <button type="button" className="cp-round" onClick={onBell} aria-label="Friend requests">
        <Bell size={19} strokeWidth={2.2} />
        {requests > 0 && <span className="cp-dot" aria-hidden />}
      </button>
      <button type="button" className="cp-round" onClick={onSearch} aria-label="Search chats and people">
        <Search size={19} strokeWidth={2.2} />
      </button>
      <button type="button" className="cp-round" onClick={onScan} aria-label="Scan a QR">
        <ScanLine size={19} strokeWidth={2.2} />
      </button>
    </>
  );

  return (
    <>
      <SceneBar path="/circle" title="Friends" right={buttons} after={60} />
      <header className="cp-plain px-5 pt-[calc(var(--sat)+0.7rem)]">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h1 className="cp-say">Friends</h1>
            <p className="mt-1.5 text-[15.5px] text-muted">{sub}</p>
          </div>
          <div className="flex shrink-0 gap-1.5">{buttons}</div>
        </div>
      </header>
      {!searching && (
        <>
          <ul className="mt-4 flex gap-1 overflow-x-auto px-3 pb-1 [scrollbar-width:none]" aria-label="Your friends">
            {[...free, ...busy, ...rest].map((r) => {
              const n = unread(r.p.f.id);
              const on = r.current;
              const note = !r.slots || !day ? "" : on ? `till ${clock(on.b)}` : r.next ? `free till ${clock(r.next.a)}` : "free";
              return (
                <li key={r.p.f.id}>
                  <button type="button" onClick={() => onChat(r.p.f.id)} className="flex w-[84px] flex-col items-center rounded-2xl py-1.5 active:bg-surface-2" aria-label={`${r.p.f.name}${note ? (on ? `, in ${on.name} ${note}` : `, ${note}`) : ""}${n ? `, ${n} unread` : ""}. Open chat`}>
                    <span className="relative">
                      <Avatar name={r.p.f.name} avatar={r.p.f.avatar} size={56} />
                      {day && r.slots && <span className={cx("absolute right-0 bottom-0 size-4 rounded-full border-[3px] border-bg", on ? "bg-[#e39a16]" : "bg-safe")} aria-hidden />}
                      {n > 0 && <span className="cp-badge !-top-1 !-right-1.5">{n > 9 ? "9+" : n}</span>}
                    </span>
                    <span className="mt-1.5 w-full truncate px-1 text-center text-[13.5px] font-semibold">{r.p.f.name.split(" ")[0]}</span>
                    {day && <span className={cx("w-full truncate text-center text-[12px]", on || !note ? "text-muted" : "text-safe")}>{note || "\u00a0"}</span>}
                  </button>
                </li>
              );
            })}
            <li>
              <button type="button" onClick={onAdd} className="flex w-[84px] flex-col items-center rounded-2xl py-1.5 active:bg-surface-2">
                <span className="grid size-14 place-items-center rounded-full bg-surface-2">
                  <UserPlus size={21} />
                </span>
                <span className="mt-1.5 text-[13.5px] font-semibold">Add</span>
              </button>
            </li>
          </ul>
          {friends.length > 0 && (
            <div className="mt-2 px-5">
              <button type="button" className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-safe-soft text-[15.5px] font-bold text-safe active:scale-[0.98]" onClick={() => setChai(true)}>
                <Coffee size={19} /> Call them for chai
              </button>
            </div>
          )}
        </>
      )}
      {chai && me && <Chai me={me} rows={free} friends={friends} onClose={() => setChai(false)} />}
    </>
  );
}

/** Sends a real message to the friends you pick. They get it as a normal chat, and answer there. */
function Chai({ me, rows, friends, onClose }: { me: string; rows: FreeRow<P>[]; friends: Friend[]; onClose: () => void }) {
  const toast = useToast();
  const freeIds = useMemo(() => new Set(rows.map((r) => r.p.f.id)), [rows]);
  const sorted = useMemo(() => [...friends].sort((a, b) => Number(freeIds.has(b.id)) - Number(freeIds.has(a.id)) || a.name.localeCompare(b.name)), [friends, freeIds]);
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set(friends.length === 1 ? [friends[0].id] : []));
  const [text, setText] = useState("Chai? I'm free right now");
  const [busy, setBusy] = useState(false);
  async function send() {
    setBusy(true);
    try {
      for (const id of picked) await sendMessage(directThread(me, id), text);
      toast.show(picked.size === 1 ? "Sent" : `Sent to ${picked.size} friends`);
      onClose();
    } catch (e) {
      toast.show(e instanceof Error ? e.message : "Could not send that.");
      setBusy(false);
    }
  }
  return (
    <Sheet open onClose={onClose} title="Call them for chai">
      <label className="block">
        <span className="mb-1.5 block text-[14px] font-semibold text-muted">Your message</span>
        <input value={text} maxLength={200} onChange={(e) => setText(e.target.value)} className="field h-12 w-full rounded-2xl px-4 text-[16px]" />
      </label>
      <p className="mt-4 mb-1 text-[14px] font-semibold text-muted">Send to</p>
      <ul className="max-h-[42vh] overflow-y-auto">
        {sorted.map((f) => {
          const on = picked.has(f.id);
          return (
            <li key={f.id}>
              <button
                type="button"
                role="checkbox"
                aria-checked={on}
                onClick={() =>
                  setPicked((p) => {
                    const n = new Set(p);
                    if (!n.delete(f.id)) n.add(f.id);
                    return n;
                  })
                }
                className="flex w-full items-center gap-3 py-2 text-left"
              >
                <Avatar name={f.name} avatar={f.avatar} size={42} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[16px] font-bold">{f.name}</span>
                  {freeIds.has(f.id) && <span className="block text-[13.5px] text-safe">Free now</span>}
                </span>
                <span className={cx("grid size-6 place-items-center rounded-full border-2 text-[13px] font-bold", on ? "border-safe bg-safe text-bg" : "border-card-edge")} aria-hidden>
                  {on && <Check size={14} strokeWidth={3.5} />}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <button type="button" disabled={!picked.size || !text.trim() || busy} onClick={() => void send()} className="btn-leather mt-4 mb-2 h-12 w-full rounded-full text-[16px] disabled:opacity-45">
        {picked.size > 1 ? `Send to ${picked.size}` : "Send"}
      </button>
    </Sheet>
  );
}

/** New group, my QR, everyone, compare. */
export function PeopleActions({ onGroup, onQr, onAll, onCompare }: { onGroup: () => void; onQr: () => void; onAll: () => void; onCompare: () => void }) {
  return (
    <div className="mt-3 grid grid-cols-4 gap-2 px-5">
      {(
        [
          ["Compare", ChartNoAxesColumn, onCompare],
          ["New group", Users, onGroup],
          ["My QR", QrCode, onQr],
          ["All friends", UserRound, onAll],
        ] as const
      ).map(([label, Icon, go]) => (
        <button key={label} type="button" onClick={go} className="flex flex-col items-center gap-1.5 rounded-2xl bg-card py-3 text-[13px] font-semibold active:bg-surface-2">
          <Icon size={21} strokeWidth={2.1} />
          {label}
        </button>
      ))}
    </div>
  );
}
