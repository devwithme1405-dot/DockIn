"use client";

import { useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Bell, BellOff, Check, ChevronDown, ListChecks, Mail, MailOpen, MessageCircle, Pin, PinOff, Trash2, UserPlus, X } from "lucide-react";
import { Bone } from "@/components/Skeleton";
import { CampusChatRow, ChatParts, type ChatRowData, SayHi } from "@/components/campus/ChatRow";
import { gist, listTime } from "@/components/chat/words";
import { Avatar, Button, cx, EmptyState, Sheet, useToast } from "@/components/ui";
import { isCampus, useCampus } from "@/lib/campus/flag";
import { clearThreadForMe, directThread, groupThread, markRead, markUnread, otherIn, setThreadPref, type ThreadId, useDrafts } from "@/lib/chat";
import { db } from "@/lib/db";
import type { Friend } from "@/lib/types";

const sayHi = () => (isCampus() ? "Say hi" : "Say hi 👋");

/** "now", "5m", "3h", "2d", or a date — the way chat lists say it. */
function ago(ms: number): string {
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 60) return "now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}d`;
  return new Date(ms).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

/** Conversations, newest first; friends and groups you have not talked to yet sit below. */
export function ChatList({
  loading,
  find,
  threads,
  friends,
  groups,
  people,
  me,
  onOpen,
  onAdd,
  onNew,
  onGroups,
  startUnread = false,
}: {
  loading: boolean;
  find: string;
  threads: import("@/lib/chat").ThreadSummary[];
  friends: Friend[];
  groups: import("@/lib/types").Group[];
  people: Map<string, import("@/lib/chat").ChatPerson>;
  me: string | null;
  onOpen: (t: ThreadId) => void;
  onAdd: () => void;
  onNew: () => void;
  /** The groups and the work shared in them. */
  onGroups: () => void;
  startUnread?: boolean;
}) {
  const [onlyUnread, setOnlyUnread] = useState(startUnread);
  const [pinOpen, setPinOpen] = useState(true);
  const [picked, setPicked] = useState<Set<ThreadId>>(() => new Set());
  const [confirmDel, setConfirmDel] = useState(false);
  const press = useRef<{ timer: number; fired: boolean; x: number; y: number } | null>(null);
  const toast = useToast();
  const campus = useCampus();
  const drafts = useDrafts();
  // How far the others have read and received: the ticks of my last message.
  const marks = useLiveQuery(() => (campus ? db.seenBy.toArray() : []), [campus]);
  if (!me) return null;
  if (loading)
    return (
      <ul className="mt-3 space-y-2.5 px-4" role="status" aria-label="Loading chats">
        {[0, 1, 2, 3, 4].map((i) => (
          <li key={i} className="lift flex items-center gap-3 rounded-3xl bg-surface p-3" style={{ opacity: 1 - i * 0.14 }}>
            <Bone className="size-[52px] shrink-0 rounded-full" />
            <span className="flex-1 space-y-2">
              <Bone className="h-4 w-2/5" />
              <Bone className="h-3 w-4/5" />
            </span>
          </li>
        ))}
      </ul>
    );
  const seen = new Set(threads.map((t) => t.thread));
  const groupBy = new Map(groups.map((g) => [g.id, g]));
  const rows = [
    ...threads
      .map((t) => {
        const gid = t.thread.startsWith("g:") ? t.thread.slice(2) : null;
        const g = gid ? groupBy.get(gid) : null;
        if (gid && !g) return null; // left that group
        const fid = otherIn(t.thread, me);
        const name = g ? g.name : (people.get(fid ?? "")?.name ?? "Friend");
        const avatar = g ? (g.photo ?? undefined) : people.get(fid ?? "")?.avatar;
        const who = t.last.author === me ? "You: " : g ? `${people.get(t.last.author)?.name?.split(" ")[0] ?? "Someone"}: ` : "";
        const d = t.last.data;
        const text = campus || t.last.kind === "text" || t.last.deleted ? gist(t.last) : t.last.kind === "task" ? `📌 ${d?.title ?? "Task"}` : t.last.kind === "poll" ? `📊 ${d?.question ?? "Poll"}` : `📄 ${gist(t.last)}`;
        const empty = !t.last.id;
        return {
          thread: t.thread,
          name,
          avatar,
          emoji: g ? (g.emoji ?? "👥") : null,
          preview: empty ? (g ? "Start the group chat" : sayHi()) : who + text,
          when: empty ? "" : campus ? listTime(t.last.createdAt) : ago(t.last.createdAt),
          unread: t.unread,
          pinned: t.pinned,
          muted: t.muted,
          last: empty ? null : t.last,
        };
      })
      .filter((r): r is NonNullable<typeof r> => !!r),
    ...groups
      .filter((g) => !seen.has(groupThread(g.id)))
      .map((g) => ({ thread: groupThread(g.id), name: g.name, avatar: (g.photo ?? undefined) as string | undefined, emoji: g.emoji ?? "👥", preview: "Start the group chat", when: "", unread: 0, pinned: false, muted: false, last: null })),
    ...friends
      .filter((f) => !seen.has(directThread(me, f.id)))
      .map((f) => ({ thread: directThread(me, f.id), name: f.name, avatar: f.avatar, emoji: null, preview: sayHi(), when: "", unread: 0, pinned: false, muted: false, last: null })),
  ];

  if (rows.length === 0)
    return (
      <div className="px-4 pt-4">
        <EmptyState
          flush
          icon={MessageCircle}
          title="No chats yet"
          body="Add friends with your QR or code, or make a group for your section."
          action={
            <Button size="sm" onClick={onAdd}>
              <UserPlus size={16} /> Add a friend
            </Button>
          }
        />
      </div>
    );

  const q = find.trim().toLowerCase();
  const shown = rows.filter((r) => (!q || r.name.toLowerCase().includes(q)) && (!onlyUnread || r.unread > 0));
  const pinned = shown.filter((r) => r.pinned);
  const rest = shown.filter((r) => !r.pinned);
  const unreadTotal = rows.reduce((n, r) => n + (r.muted ? 0 : r.unread), 0);
  const selecting = picked.size > 0;
  const toggle = (t: ThreadId) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(t)) next.delete(t);
      else next.add(t);
      return next;
    });
  const pressStart = (t: ThreadId, e: React.PointerEvent) => {
    const timer = window.setTimeout(() => {
      if (!press.current) return;
      press.current.fired = true;
      navigator.vibrate?.(25);
      toggle(t);
    }, 450);
    press.current = { timer, fired: false, x: e.clientX, y: e.clientY };
  };
  const pressMove = (e: React.PointerEvent) => {
    const p = press.current;
    if (p && !p.fired && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10) {
      window.clearTimeout(p.timer);
      press.current = null;
    }
  };
  const pressEnd = () => {
    if (press.current && !press.current.fired) window.clearTimeout(press.current.timer);
  };
  const tap = (t: ThreadId) => {
    const fired = press.current?.fired;
    press.current = null;
    if (fired) return;
    if (selecting) toggle(t);
    else onOpen(t);
  };
  const chosen = rows.filter((r) => picked.has(r.thread));
  const allPinned = chosen.length > 0 && chosen.every((r) => r.pinned);
  const allMuted = chosen.length > 0 && chosen.every((r) => r.muted);
  const anyUnread = chosen.some((r) => r.unread > 0);
  const done = () => setPicked(new Set());
  async function bulk(fn: (t: ThreadId) => Promise<unknown>, said: string) {
    const list = [...picked];
    done();
    await Promise.all(list.map((t) => fn(t).catch(() => {})));
    toast.show(said);
  }

  /** A row, as the campus list wants it. */
  const ticks = (r: (typeof rows)[number]): ChatRowData["ticks"] => {
    const m = r.last;
    if (!m || m.author !== me || m.deleted || m.data?.snap) return null;
    if (m.failed) return "failed";
    if (m.pending) return "waiting";
    const g = r.thread.startsWith("g:") ? groupBy.get(r.thread.slice(2)) : null;
    const others = g ? Math.max(1, g.members - 1) : 1;
    const theirs = (marks ?? []).filter((x) => x.thread === r.thread);
    if (theirs.filter((x) => x.readAt >= m.createdAt).length >= others) return "read";
    return theirs.filter((x) => Math.max(x.readAt, x.deliveredAt ?? 0) >= m.createdAt).length >= others ? "delivered" : "sent";
  };
  const talk = (r: (typeof rows)[number]): ChatRowData => ({
    ...r,
    draft: drafts[r.thread],
    ticks: ticks(r),
    friend: r.thread.startsWith("g:") ? null : otherIn(r.thread, me),
    by: !r.last || r.last.author === me ? null : r.emoji !== null ? (people.get(r.last.author)?.name?.split(" ")[0] ?? "Someone") : null,
  });
  const row = (r: (typeof rows)[number], i: number) => (
    <li key={r.thread} className="anim-pop px-4" style={{ "--d": `${Math.min(i, 8) * 40}ms` } as React.CSSProperties}>
          <button
            onClick={() => tap(r.thread)}
            onPointerDown={(e) => pressStart(r.thread, e)}
            onPointerMove={pressMove}
            onPointerUp={pressEnd}
            onPointerCancel={pressEnd}
            onContextMenu={(e) => e.preventDefault()}
            className={cx(
              "lift flex w-full items-center gap-3 rounded-3xl p-3 text-left transition select-none active:scale-[0.99] [-webkit-touch-callout:none]",
              picked.has(r.thread) ? "bg-mess-soft ring-2 ring-orange" : "bg-surface",
            )}
          >
            <span
              className={cx(
                "relative grid size-[58px] shrink-0 place-items-center rounded-full p-[2.5px]",
                r.unread && !r.muted ? "bg-gradient-to-tr from-orange via-[#e0662b] to-ink" : "bg-transparent",
              )}
            >
              <span className="grid size-full place-items-center rounded-full bg-bg p-[2px]">
                {r.emoji && !r.avatar ? (
                  <span className="grid size-full place-items-center rounded-full bg-mess-soft text-[24px]">{r.emoji}</span>
                ) : (
                  <Avatar name={r.name} avatar={r.avatar} size={48} />
                )}
              </span>
              {picked.has(r.thread) && (
                <span className="absolute -right-0.5 -bottom-0.5 grid size-6 place-items-center rounded-full border-2 border-surface bg-orange text-white">
                  <Check size={13} strokeWidth={3} />
                </span>
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5">
                <span className={cx("min-w-0 truncate text-[15.5px]", r.unread ? "font-extrabold" : "font-semibold")}>{r.name}</span>
                {r.pinned && <Pin size={13} className="shrink-0 text-mess" aria-label="Pinned" />}
                {r.muted && <BellOff size={13} className="shrink-0 text-muted" aria-label="Muted" />}
              </span>
              <span className={cx("mt-0.5 flex min-w-0 text-[13.5px]", r.unread ? "font-semibold text-text" : "text-muted")}>
                <span className="min-w-0 truncate">{r.preview}</span>
                {r.when && <span className={cx("shrink-0", r.unread && !r.muted ? "font-bold text-orange" : "text-muted")}>&nbsp;· {r.when}</span>}
              </span>
            </span>
            {r.unread > 0 && (
              <span
                className={cx(
                  "grid h-[22px] min-w-[22px] shrink-0 place-items-center rounded-full px-1.5 text-[11.5px] font-bold text-white",
                  r.muted ? "bg-muted" : "bg-[#d9772b] ",
                )}
              >
                {r.unread > 99 ? "99+" : r.unread}
              </span>
            )}
          </button>
        </li>
  );

  return (
    <div className={campus ? "" : "pb-24"}>
      {selecting && (
        <div className="fixed inset-x-0 top-0 z-50 flex items-center gap-1 border-b border-card-edge bg-bg px-2 pt-[calc(var(--sat)+12px)] pb-3 shadow-[0_8px_20px_-14px_rgb(var(--shadow-ink)/0.6)] [animation:fade-in_150ms_ease-out]">
          <button onClick={done} aria-label="Cancel selection" className="grid size-11 place-items-center rounded-full active:bg-surface-2">
            <X size={22} />
          </button>
          <span className="flex-1 text-[18px] font-extrabold tabular-nums">{picked.size}</span>
          <button
            onClick={() => void bulk((t) => setThreadPref(t, { pinned: !allPinned }), allPinned ? "Unpinned" : "Pinned")}
            aria-label={allPinned ? "Unpin" : "Pin"}
            className="grid size-11 place-items-center rounded-full active:bg-surface-2"
          >
            {allPinned ? <PinOff size={21} /> : <Pin size={21} />}
          </button>
          <button
            onClick={() => void bulk((t) => setThreadPref(t, { muted: !allMuted }), allMuted ? "Unmuted" : "Muted")}
            aria-label={allMuted ? "Unmute" : "Mute"}
            className="grid size-11 place-items-center rounded-full active:bg-surface-2"
          >
            {allMuted ? <Bell size={21} /> : <BellOff size={21} />}
          </button>
          <button
            onClick={() => void bulk((t) => (anyUnread ? markRead(t) : markUnread(t)), anyUnread ? "Marked as read" : "Marked as unread")}
            aria-label={anyUnread ? "Mark as read" : "Mark as unread"}
            className="grid size-11 place-items-center rounded-full active:bg-surface-2"
          >
            {anyUnread ? <MailOpen size={21} /> : <Mail size={21} />}
          </button>
          <button
            onClick={() => setPicked(new Set(shown.map((r) => r.thread)))}
            aria-label="Select all"
            className="grid size-11 place-items-center rounded-full active:bg-surface-2"
          >
            <ListChecks size={21} />
          </button>
          <button onClick={() => setConfirmDel(true)} aria-label="Delete chats" className="grid size-11 place-items-center rounded-full text-danger active:bg-surface-2">
            <Trash2 size={21} />
          </button>
        </div>
      )}
      <Sheet open={confirmDel} onClose={() => setConfirmDel(false)} title={picked.size === 1 ? "Delete this chat?" : `Delete ${picked.size} chats?`}>
        <p className="mb-4 text-[14px] text-muted">Messages are cleared from this phone only. The others keep their copy.</p>
        <div className="flex gap-2.5">
          <Button variant="secondary" className="flex-1" onClick={() => setConfirmDel(false)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            className="flex-1"
            onClick={() => {
              setConfirmDel(false);
              void bulk(async (t) => {
                await clearThreadForMe(t);
                await setThreadPref(t, { pinned: false });
              }, "Deleted");
            }}
          >
            Delete
          </Button>
        </div>
      </Sheet>
      {campus ? (
        <>
          <ChatParts on={onlyUnread ? "unread" : "all"} unread={rows.filter((r) => r.unread > 0 && !r.muted).length} onPick={(p) => (p === "groups" ? onGroups() : setOnlyUnread(p === "unread"))} onNew={onNew} />
          <ul className="mt-1.5">
            {[...pinned, ...rest]
              .map(talk)
              .filter((r) => r.last || q)
              .map((r) => (
                <CampusChatRow key={r.thread} r={r} me={me} picked={picked.has(r.thread)} press={{ onClick: () => tap(r.thread), onPointerDown: (e) => pressStart(r.thread, e), onPointerMove: pressMove, onPointerUp: pressEnd, onPointerCancel: pressEnd }} />
              ))}
            {q && shown.length === 0 && <li className="px-5 py-8 text-center text-[15px] text-muted">Nobody by that name.</li>}
            {!q && !shown.some((r) => r.last) && <li className="px-5 pt-1 text-[15px] text-muted">{onlyUnread ? "You have read everything." : "Your conversations will be here."}</li>}
          </ul>
          {!q && !onlyUnread && <SayHi rows={rest.map(talk).filter((r) => !r.last)} onOpen={onOpen} />}
        </>
      ) : (
      <>
      {pinned.length > 0 && (
        <section className="mx-4 mt-3 overflow-hidden rounded-2xl border border-card-edge bg-card/80">
          <button onClick={() => setPinOpen((v) => !v)} className="flex w-full items-center gap-2 px-4 py-2.5 text-left">
            <Pin size={15} className="text-mess" />
            <span className="flex-1 text-[14.5px] font-extrabold">Pinned chats</span>
            <ChevronDown size={18} className={cx("text-muted transition-transform", !pinOpen && "-rotate-90")} />
          </button>
          {pinOpen && (
            <ul className="space-y-2 border-t border-card-edge/60 py-2">
              {pinned.map(row)}
            </ul>
          )}
        </section>
      )}
      <div className="mt-3 flex items-baseline justify-between px-4">
        <p className="text-[16px] font-extrabold">All chats</p>
        <button
          onClick={() => setOnlyUnread((v) => !v)}
          className={cx("text-[13px] font-bold", onlyUnread ? "text-orange" : "text-mess")}
        >
          {onlyUnread ? "Show all" : `Unread (${unreadTotal})`}
        </button>
      </div>
      <ul className="mt-2 space-y-2.5">
        {rest.map(row)}
        {shown.length === 0 && <li className="px-4 py-8 text-center text-[13.5px] text-muted">Nothing matches.</li>}
      </ul>
      </>
      )}
    </div>
  );
}
