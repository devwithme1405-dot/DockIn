"use client";

import { useEffect, useMemo } from "react";
import { Bell, QrCode, ScanLine, Search, UserPlus, UserRound, Users } from "lucide-react";
import { Avatar, cx } from "@/components/ui";
import { toDateStr } from "@/lib/dates";
import { freeNow } from "@/lib/freeNow";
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
  onChat: (id: string) => void;
}) {
  const t = useMinute();
  const stats = useFriendStats();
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
          {friends.length > 0 && <ul className="mt-4 flex gap-1 overflow-x-auto px-3 pb-1 [scrollbar-width:none]" aria-label="Your friends">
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
          </ul>}
        </>
      )}
    </>
  );
}

/** Add, new group, my QR, everyone. */
export function PeopleActions({ onAdd, onGroup, onQr, onAll }: { onAdd: () => void; onGroup: () => void; onQr: () => void; onAll: () => void }) {
  return (
    <div className="mt-3 grid grid-cols-4 gap-2 px-5">
      {(
        [
          ["Add friend", UserPlus, onAdd],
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
