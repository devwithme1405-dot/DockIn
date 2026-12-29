"use client";

import { useEffect, useMemo, useState } from "react";
import { Bell, Check, Coffee, QrCode, ScanLine, Search, UserPlus, UserRound, Users } from "lucide-react";
import { Avatar, Sheet, cx, useToast } from "@/components/ui";
import { directThread, sendMessage } from "@/lib/chat";
import { toDateStr } from "@/lib/dates";
import { freeNow, type FreeRow } from "@/lib/freeNow";
import { pullFriendStats, useFriendStats, type FriendStatsData } from "@/lib/friendStats";
import { clock } from "@/lib/campus/day";
import { isOffline } from "@/lib/net";
import type { Friend, Profile } from "@/lib/types";
import { H_LAWN, HOODIES, SKIN, lawnArt, lookFrom, personArt, type Look } from "./art";
import { Art, SceneBar, skyVars, useMinute } from "./Scene";

/** Where people sit: x, y (feet) and size, nearest last so they overlap the right way. */
const SPOTS = [
  [96, 262, 0.86],
  [214, 256, 0.84],
  [306, 270, 0.88],
  [52, 304, 0.98],
  [262, 306, 1],
] as const;
const ME = [156, 308, 1.02] as const;
const WINDOWS = [46, 96, 146, 196];

const hash = (s: string) => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
};
/** Only the clothes are made up; the head is the friend's own picture. */
const clothes = (id: string): Look => {
  const h = hash(id);
  return { hair: "short", skin: SKIN[(h >>> 1) % SKIN.length], shirt: HOODIES[h % HOODIES.length], pants: ["#2b3a55", "#3a3f4a", "#5b4636"][h % 3] };
};

type P = { f: Friend; s: FriendStatsData | null };
let pulledAt = 0;

/**
 * The lawn: friends with no class right now are on it, friends in class are at
 * the windows. It is only who shares their day; nobody is guessed at.
 */
export function Lawn({
  profile,
  friends,
  me,
  requests,
  onBell,
  onSearch,
  onScan,
  onAdd,
  onChat,
}: {
  profile: Profile | null | undefined;
  friends: Friend[];
  me: string | null;
  requests: number;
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
  const { free, busy, known } = useMemo(() => {
    const rows = freeNow<P>(friends.map((f) => ({ f, s: stats?.get(f.id) ?? null })), today, t).rows.filter((r) => r.slots);
    return { free: rows.filter((r) => !r.current), busy: rows.filter((r) => r.current), known: rows.length };
  }, [friends, stats, today, t]);

  const light = Math.floor(t / 10) * 10;
  const art = useMemo(() => lawnArt(light), [light]);
  const look = useMemo(() => lookFrom(profile?.look), [profile?.look]);
  // Outside college hours "free" says nothing: nobody has class at night.
  const day = t >= 480 && t < 1080 && busy.length + free.filter((r) => r.slots!.length).length > 0;
  const title = !friends.length ? "Friends" : !known ? "Your friends" : free.length ? `${free.length} free now` : "All in class";
  const sub = !friends.length
    ? "Add someone and they turn up on the lawn"
    : !known
      ? "They show up here once they share their day"
      : busy.length
        ? `${busy.length} in class`
        : day
          ? "Nobody has a class right now"
          : "No classes on right now";
  const sitting = free.slice(0, SPOTS.length);
  const more = free.length - sitting.length;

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
      <SceneBar path="/circle" title="Friends" right={buttons} sky={t} after={240} />
      <header className="cp-scene pb-9" style={skyVars(t)}>
        <div className="relative z-[1] flex items-start gap-2 px-5 pt-[calc(var(--sat)+0.6rem)]">
          <div className="min-w-0 flex-1">
            <h1 className="cp-say pt-1">{title}</h1>
            <p className="mt-1 text-[16px] leading-snug font-medium">{sub}</p>
          </div>
          <div className="flex shrink-0 gap-1.5">{buttons}</div>
        </div>
        <div className="relative mt-1">
          <Art html={art} h={H_LAWN} fit className="block" />
          {busy.slice(0, WINDOWS.length).map((r, i) => (
            <button
              key={r.p.f.id}
              type="button"
              onClick={() => onChat(r.p.f.id)}
              className="absolute -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${(WINDOWS[i] / 390) * 100}%`, top: `${(78 / H_LAWN) * 100}%` }}
              aria-label={`${r.p.f.name}, in ${r.current!.name} till ${clock(r.current!.b)}`}
            >
              <Avatar name={r.p.f.name} avatar={r.p.f.avatar} size={30} />
            </button>
          ))}
          {sitting.map((r, i) => (
            <Sitting key={r.p.f.id} row={r} at={SPOTS[i]} onTap={() => onChat(r.p.f.id)} />
          ))}
          <svg viewBox="-34 -82 68 88" className="pointer-events-none absolute" style={spot(ME)} aria-hidden dangerouslySetInnerHTML={{ __html: personArt(look, "sit") }} />
          <span className="pointer-events-none absolute -translate-x-1/2 rounded-full bg-[#15171c] px-2 text-[12px] leading-[20px] font-bold text-white" style={{ left: `${(ME[0] / 390) * 100}%`, top: `${((ME[1] + 1) / H_LAWN) * 100}%` }}>
            You
          </span>
        </div>
      </header>
      <div className="cp-sheet space-y-4 pb-1">
        <div className="flex items-center gap-2.5 px-5">
          {friends.length ? (
            <button type="button" className="cp-btn cp-btn-flip min-w-0 flex-1" onClick={() => setChai(true)}>
              <Coffee size={19} /> Call them for chai
            </button>
          ) : (
            <button type="button" className="cp-btn cp-btn-flip min-w-0 flex-1" onClick={onAdd}>
              <UserPlus size={19} /> Add a friend
            </button>
          )}
          {more > 0 && <span className="shrink-0 text-[14.5px] font-semibold text-muted">+{more} more free</span>}
        </div>
      </div>
      {chai && me && <Chai me={me} rows={free} friends={friends} onClose={() => setChai(false)} />}
    </>
  );
}

const spot = ([x, y, z]: readonly [number, number, number]) => ({
  left: `${((x - 34 * z) / 390) * 100}%`,
  top: `${((y - 82 * z) / H_LAWN) * 100}%`,
  width: `${((68 * z) / 390) * 100}%`,
});

function Sitting({ row, at, onTap }: { row: FreeRow<P>; at: readonly [number, number, number]; onTap: () => void }) {
  const { f } = row.p;
  const body = useMemo(() => personArt(clothes(f.id), "sit", true), [f.id]);
  return (
    <button type="button" onClick={onTap} className="absolute" style={spot(at)} aria-label={`${f.name}, free${row.next ? ` till ${clock(row.next.a)}` : ""}. Open chat`}>
      <svg viewBox="-34 -82 68 88" className="block w-full" aria-hidden dangerouslySetInnerHTML={{ __html: body }} />
      <span className="absolute left-1/2 -translate-x-1/2 rounded-full ring-2 ring-white" style={{ top: "3%" }}>
        <Avatar name={f.name} avatar={f.avatar} size={Math.round(37 * at[2])} />
      </span>
      <span className="absolute top-[96%] left-1/2 max-w-[84px] -translate-x-1/2 truncate rounded-full bg-white px-2 text-[12px] leading-[20px] font-bold text-[#15171c]">{f.name.split(" ")[0]}</span>
    </button>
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

/** Add, new group, my QR, everyone. */
export function LawnActions({ onAdd, onGroup, onQr, onAll }: { onAdd: () => void; onGroup: () => void; onQr: () => void; onAll: () => void }) {
  return (
    <div className="mt-1 grid grid-cols-4 gap-1 px-4">
      {(
        [
          ["Add friend", UserPlus, onAdd],
          ["New group", Users, onGroup],
          ["My QR", QrCode, onQr],
          ["Friends", UserRound, onAll],
        ] as const
      ).map(([label, Icon, go]) => (
        <button key={label} type="button" onClick={go} className="flex flex-col items-center gap-1.5 rounded-2xl py-2 text-[13px] font-semibold active:bg-surface-2">
          <span className="grid size-12 place-items-center rounded-full bg-surface-2">
            <Icon size={20} />
          </span>
          {label}
        </button>
      ))}
    </div>
  );
}

