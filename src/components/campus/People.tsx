"use client";

import { useEffect, useMemo } from "react";
import { BarChart3, Bell, BookImage, Camera, ChevronRight, QrCode, ScanLine, Search, UserPlus, UserRound, Users } from "lucide-react";
import { Avatar, cx } from "@/components/ui";
import { toDateStr } from "@/lib/dates";
import { freeNow } from "@/lib/freeNow";
import { pullFriendStats, useFriendStats, type FriendStatsData } from "@/lib/friendStats";
import { clock } from "@/lib/campus/day";
import { isOffline } from "@/lib/net";
import { dayClosure } from "@/lib/calendar";
import { termsNow } from "@/lib/campus/semester";
import { useCollege } from "@/lib/college";
import { snapUi, storiesOf, useSnaps, waiting } from "@/lib/campus/snaps";
import { useEvents } from "@/lib/hooks";
import type { Friend } from "@/lib/types";
import { Face } from "./ChatRow";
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
  const snaps = useSnaps();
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
  // Nor in a holiday or the break, when everybody is.
  const events = useEvents();
  const { state } = useCollege();
  const shut = useMemo(() => !!dayClosure(events ?? [], today) || today > termsNow(today, state.camu?.periods).now.end, [events, today, state.camu?.periods]);
  const day = !shut && t >= 480 && t < 1080 && busy.length + free.filter((r) => r.slots!.length).length > 0;
  const sub = !friends.length
    ? "Chats, groups, files and polls with your batch"
    : day
      ? [free.length && `${free.length} free now`, busy.length && `${busy.length} in class`].filter(Boolean).join(", ")
      : `${friends.length} ${friends.length === 1 ? "friend" : "friends"}`;

  const own = me ? waiting(snaps, me, me) : [];
  const anySnap = friends.some((f) => (me && waiting(snaps, me, f.id).length) || storiesOf(snaps, f.id).some((s) => !s.seen));
  const mine = me ? storiesOf(snaps, me) : [];
  // Whoever has sent a snap stands first, then whoever has a story I have not seen.
  const news = (id: string) => (me && waiting(snaps, me, id).length ? 3 : 0) || (storiesOf(snaps, id).some((s) => !s.seen) ? 2 : 0);
  const people = [...free, ...busy, ...rest].sort((a, b) => news(b.p.f.id) - news(a.p.f.id));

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
          {friends.length > 0 && (
            <ul className="mt-4 flex gap-0.5 overflow-x-auto px-3 pb-1 [scrollbar-width:none]" aria-label="Your friends">
              {me && snaps.problem !== "setup" && (
                <li>
                  <button type="button" onClick={() => (own.length ? snapUi({ kind: "view", ids: own.map((s) => s.id) }) : snapUi({ kind: "camera" }))} className="flex w-[84px] flex-col items-center rounded-2xl py-1.5 active:bg-surface-2">
                    <span className={cx("grid size-[60px] place-items-center rounded-full bg-ink text-on-ink", own.length > 0 && "cp-ring")}>
                      <Camera size={25} strokeWidth={2.1} />
                    </span>
                    <span className="mt-1.5 text-[13.5px] font-bold">{own.length ? "Your snap" : snaps.sending.length ? (snaps.sending[0].stuck ? "Waiting" : "Sending") : "Snap"}</span>
                  </button>
                </li>
              )}
              {me && mine.length > 0 && (
                <li>
                  <button type="button" onClick={() => snapUi({ kind: "story", of: me })} className="flex w-[84px] flex-col items-center rounded-2xl py-1.5 active:bg-surface-2" aria-label="Your story">
                    <span className="cp-ring-seen grid size-[60px] place-items-center rounded-full bg-[#0f4d49] text-white">
                      <BookImage size={25} strokeWidth={2.1} />
                    </span>
                    <span className="mt-1.5 text-[13.5px] font-bold">Your story</span>
                    {(day || anySnap) && <span className="text-[12px] text-muted">{mine.reduce((m, s) => Math.max(m, s.views), 0)} saw it</span>}
                  </button>
                </li>
              )}
              {people.map((r) => {
                const n = unread(r.p.f.id);
                const on = r.current;
                const snap = me ? waiting(snaps, me, r.p.f.id) : [];
                const story = storiesOf(snaps, r.p.f.id);
                const unseen = story.some((s) => !s.seen);
                const note = snap.length ? "New snap" : unseen ? "New story" : !r.slots || !day ? "" : on ? `till ${clock(on.b)}` : r.next ? `free till ${clock(r.next.a)}` : "free";
                return (
                  <li key={r.p.f.id}>
                    <button
                      type="button"
                      onClick={() => (snap.length ? snapUi({ kind: "view", ids: snap.map((s) => s.id) }) : story.length ? snapUi({ kind: "story", of: r.p.f.id }) : onChat(r.p.f.id))}
                      className="flex w-[84px] flex-col items-center rounded-2xl py-1.5 active:bg-surface-2"
                      aria-label={`${r.p.f.name}${snap.length ? ", new snap. Open it" : story.length ? ", story. Watch it" : `${note ? (on ? `, in ${on.name} ${note}` : `, ${note}`) : ""}${n ? `, ${n} unread` : ""}. Open chat`}`}
                    >
                      <span className="relative">
                        <Face name={r.p.f.name} avatar={r.p.f.avatar} size={60} snap={snap.length > 0} story={unseen ? "new" : story.length ? "seen" : undefined} />
                        {day && r.slots && !snap.length && !story.length && <span className={cx("absolute right-0 bottom-0 size-4 rounded-full border-[3px] border-bg", on ? "bg-[#e39a16]" : "bg-safe")} aria-hidden />}
                        {n > 0 && <span className="cp-badge !-top-1 !-right-1.5">{n > 9 ? "9+" : n}</span>}
                      </span>
                      <span className="mt-1.5 w-full truncate px-1 text-center text-[13.5px] font-semibold">{r.p.f.name.split(" ")[0]}</span>
                      {(day || anySnap) && <span className={cx("w-full truncate text-center text-[12px]", snap.length || unseen ? "font-bold text-accent" : on || !note ? "text-muted" : "text-safe")}>{note || "\u00a0"}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </>
  );
}

/** Below the chats: compare, and the ways to bring more people in. */
export function PeopleActions({ friends, onCompare, onAdd, onGroup, onQr, onAll }: { friends: Friend[]; onCompare: () => void; onAdd: () => void; onGroup: () => void; onQr: () => void; onAll: () => void }) {
  return (
    <section className="mt-6 px-5" aria-label="More">
      <button type="button" onClick={onCompare} className="cp-tile w-full bg-[#0f4d49] !py-4 !pr-4 !pl-5 text-white">
        <BarChart3 size={26} strokeWidth={2.2} className="mr-1.5 shrink-0" />
        <span className="flex-1">
          <b>Compare with friends</b>
          <small>Attendance, tasks, trips, free time</small>
        </span>
        <span className="flex -space-x-2.5" aria-hidden>
          {friends.slice(0, 3).map((f) => (
            <span key={f.id} className="rounded-full border-[2.5px] border-[#0f4d49]">
              <Avatar name={f.name} avatar={f.avatar} size={32} />
            </span>
          ))}
        </span>
        <ChevronRight size={20} className="shrink-0 opacity-80" />
      </button>
      <div className="mt-2.5 grid grid-cols-4 gap-2.5">
        {(
          [
            ["Add friend", UserPlus, onAdd],
            ["New group", Users, onGroup],
            ["My QR", QrCode, onQr],
            ["All friends", UserRound, onAll],
          ] as const
        ).map(([label, Icon, go]) => (
          <button key={label} type="button" onClick={go} className="flex flex-col items-center gap-1.5 rounded-3xl bg-card py-3.5 text-[13px] font-semibold active:bg-surface-2">
            <Icon size={22} strokeWidth={2.1} />
            {label}
          </button>
        ))}
      </div>
    </section>
  );
}
