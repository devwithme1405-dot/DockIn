"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, Eye, Loader2, SendHorizontal, Trash2 } from "lucide-react";
import { Avatar, cx, useToast } from "@/components/ui";
import { useBackClose } from "@/lib/backClose";
import { deleteStory, openSnap, openStory, snapUi, storiesOf, storyViewers, useSnaps } from "@/lib/campus/snaps";
import { directThread, sendMessage, useChatMe } from "@/lib/chat";
import { useFriends } from "@/lib/hooks";
import { DockIn, isNativeApp } from "@/lib/native";

interface Shown {
  url: string;
  secs: number;
}

/** Nobody can capture it from this phone's screen either. */
function useSecure() {
  useEffect(() => {
    if (!isNativeApp()) return;
    void DockIn.secure({ on: true }).catch(() => {});
    return () => void DockIn.secure({ on: false }).catch(() => {});
  }, []);
}
const ago = (ms: number) => {
  const m = Math.max(0, Math.round((Date.now() - ms) / 60_000));
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : `${Math.floor(m / 60)} h ago`;
};

/** Snaps from one person or several, one after the other. Each is gone once seen. */
export function SnapViewer({ ids, onClose }: { ids: string[]; onClose: () => void }) {
  const snaps = useSnaps();
  const [i, setI] = useState(0);
  const id = ids[i];
  const s = snaps.list.find((x) => x.id === id);
  const next = useCallback(() => (i + 1 < ids.length ? setI(i + 1) : onClose()), [i, ids.length, onClose]);
  const load = useCallback(async () => {
    const { photo, secs } = await openSnap(id);
    return { url: URL.createObjectURL(photo), secs };
  }, [id]);
  return <Frame kind="Snap" who={s?.sender ?? null} at={s?.at ?? 0} n={ids.length} i={i} load={load} onNext={next} onClose={onClose} />;
}

/** One person's day. */
export function StoryViewer({ of, onClose }: { of: string; onClose: () => void }) {
  const me = useChatMe() ?? "";
  const snaps = useSnaps();
  const toast = useToast();
  // The list as it was on opening: one that is seen or removed meanwhile must not shift the rest.
  const [list] = useState(() => storiesOf(snaps, of));
  const [i, setI] = useState(() =>
    Math.max(
      0,
      list.findIndex((x) => !x.seen && x.sender !== me),
    ),
  );
  const [seen, setSeen] = useState<string[] | null>(null);
  const friends = useFriends();
  const s = list[i];
  const next = useCallback(() => (i + 1 < list.length ? setI(i + 1) : onClose()), [i, list.length, onClose]);
  const prev = useCallback(() => setI((n) => Math.max(0, n - 1)), []);
  const load = useCallback(
    async () => ({
      url: URL.createObjectURL(await openStory(s)),
      secs: s.secs || 10,
    }),
    [s, me],
  );
  useEffect(() => {
    if (!s) onClose();
  }, [s, onClose]);
  if (!s) return null;
  const mine = of === me;
  const views = snaps.stories.find((x) => x.id === s.id)?.views ?? s.views;
  return (
    <Frame
      kind="Story"
      who={of}
      at={s.at}
      n={list.length}
      i={i}
      load={load}
      onNext={next}
      onPrev={prev}
      onClose={onClose}
      paused={!!seen}
      foot={
        mine ? (
          <div className="flex flex-1 items-center gap-2.5">
            <button type="button" className="sp-story flex-1" onClick={() => void storyViewers(s.id).then(setSeen)}>
              <Eye size={20} /> {views ? `Seen by ${views}` : "Nobody yet"}
            </button>
            <button
              type="button"
              className="sp-key !size-[52px]"
              aria-label="Delete this from my story"
              onClick={() =>
                void deleteStory(s).then(
                  () => {
                    toast.show("Deleted");
                    next();
                  },
                  (e: Error) => toast.show(e.message),
                )
              }
            >
              <Trash2 size={21} />
            </button>
          </div>
        ) : undefined
      }
    >
      {seen && (
        <div className="sp-dim" onPointerDown={(e) => e.target === e.currentTarget && setSeen(null)}>
          <div className="sp-sheet" role="dialog" aria-label="Who saw it">
            <h2 className="text-[22px] font-bold tracking-[-0.025em]">{seen.length ? `Seen by ${seen.length}` : "Nobody has seen it yet"}</h2>
            <ul className="mt-2 max-h-[46vh] overflow-y-auto">
              {seen.map((id) => {
                const f = friends?.find((x) => x.id === id);
                return (
                  <li key={id} className="flex items-center gap-3 py-2 text-[16px] font-bold">
                    <Avatar name={f?.name ?? "Friend"} avatar={f?.avatar} size={42} /> {f?.name ?? "A friend"}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
    </Frame>
  );
}

function Frame({
  kind,
  who,
  at,
  n,
  i,
  load,
  onNext,
  onPrev,
  onClose,
  foot,
  paused,
  children,
}: {
  kind: "Snap" | "Story";
  who: string | null;
  at: number;
  n: number;
  i: number;
  load: () => Promise<Shown>;
  onNext: () => void;
  onPrev?: () => void;
  onClose: () => void;
  foot?: React.ReactNode;
  paused?: boolean;
  children?: React.ReactNode;
}) {
  const me = useChatMe();
  const friends = useFriends();
  const toast = useToast();
  const [shown, setShown] = useState<Shown | null>(null);
  const [bad, setBad] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [held, setHeld] = useState(false);
  const [words, setWords] = useState<string | null>(null);
  useBackClose(true, onClose);
  useSecure();
  const f = who === me ? { name: "You", avatar: undefined } : friends?.find((x) => x.id === who);
  const name = f?.name ?? "a friend";

  useEffect(() => {
    let gone = false;
    let url = "";
    load()
      .then((s) => {
        url = s.url;
        if (gone) URL.revokeObjectURL(url);
        else setShown(s);
      })
      .catch((e: Error) => !gone && setBad(e.message));
    return () => {
      gone = true;
      if (url) URL.revokeObjectURL(url);
      setShown(null);
      setBad(null);
    };
  }, [load, tries]);

  // Its time runs out, unless a finger rests on it or a reply is being written.
  const still = held || words !== null || !!paused;
  const left = useRef<{ of: Shown; ms: number } | null>(null);
  useEffect(() => {
    if (!shown?.secs || still) return;
    if (left.current?.of !== shown) left.current = { of: shown, ms: shown.secs * 1000 };
    const from = performance.now();
    const now = left.current;
    const t = window.setTimeout(onNext, now.ms);
    return () => {
      window.clearTimeout(t);
      now.ms = Math.max(1, now.ms - (performance.now() - from));
    };
  }, [shown, still, onNext]);
  // Put away means closed: it does not wait in the background to be seen again.
  useEffect(() => {
    const hide = () => document.hidden && shown && onClose();
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, [shown, onClose]);

  const other = who && who !== me ? who : null;
  async function reply(e: React.FormEvent) {
    e.preventDefault();
    const t = words?.trim();
    setWords(null);
    if (!t || !me || !other) return;
    await sendMessage(directThread(me, other), t).then(
      () => toast.show("Sent"),
      () => toast.show("Could not send it"),
    );
  }

  return (
    <div className="sp-root" role="dialog" aria-modal="true" aria-label={`${kind} from ${name}`}>
      {shown ? (
        // eslint-disable-next-line @next/next/no-img-element -- a picture that must not be kept anywhere
        <img src={shown.url} alt={`${kind} from ${name}`} className="sp-fill sp-in" draggable={false} />
      ) : bad ? (
        <div className="absolute inset-x-8 top-[38%] z-[1] text-center">
          <p className="text-[21px] font-bold">{bad}</p>
          {!/gone/.test(bad) && (
            <button type="button" className="sp-choose" onClick={() => setTries((x) => x + 1)}>
              Try again
            </button>
          )}
        </div>
      ) : (
        <Loader2 size={34} className="absolute top-1/2 left-1/2 -mt-4 -ml-4 animate-spin" aria-label="Opening" />
      )}
      <div
        className="absolute inset-0 touch-none"
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={() => setHeld(true)}
        onPointerCancel={() => setHeld(false)}
        onPointerUp={(e) => {
          setHeld(false);
          if (words !== null) return setWords(null);
          const r = e.currentTarget.getBoundingClientRect();
          // Held to look at it longer: letting go is not a tap.
          if (e.timeStamp - pressed.at > 350) return;
          if (onPrev && i > 0 && e.clientX - r.left < r.width * 0.3) onPrev();
          else onNext();
        }}
        onPointerDownCapture={(e) => (pressed.at = e.timeStamp)}
        role="button"
        tabIndex={0}
        aria-label={i + 1 < n ? `Next ${kind.toLowerCase()}` : "Close"}
      />
      <div className={cx("pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/55 to-transparent px-3 pt-[calc(var(--sat)+10px)] pb-8 transition-opacity", held && "opacity-0")}>
        <div className="flex gap-1.5">
          {Array.from({ length: n }, (_, k) => (
            <span key={k} className="h-1 flex-1 overflow-hidden rounded-full bg-white/35">
              {k < i ? (
                <span className="block h-full bg-white" />
              ) : k === i && shown?.secs ? (
                <span
                  key={shown.url}
                  className="sp-time block h-full bg-white"
                  style={{
                    animationDuration: `${shown.secs}s`,
                    animationPlayState: still ? "paused" : "running",
                  }}
                />
              ) : null}
            </span>
          ))}
        </div>
        <div className="mt-3 flex items-center gap-2.5">
          {f && <Avatar name={f.name} avatar={f.avatar} size={38} />}
          <span className="min-w-0 flex-1 leading-tight">
            <b className="block truncate text-[16px]">{f?.name ?? kind}</b>
            <small className="text-[13.5px] opacity-85">{at ? ago(at) : ""}</small>
          </span>
        </div>
      </div>
      <div className={cx("sp-foot !justify-stretch !gap-2.5 !px-4 transition-opacity", held && "opacity-0")}>
        {foot ??
          (other && (
            <>
              <form onSubmit={(e) => void reply(e)} className="flex h-[52px] min-w-0 flex-1 items-center rounded-full bg-black/45 pr-1.5 pl-5 ring-1 ring-white/35">
                <input
                  value={words ?? ""}
                  onFocus={() => setWords((w) => w ?? "")}
                  onChange={(e) => setWords(e.target.value)}
                  placeholder={`Reply to ${name.split(" ")[0]}`}
                  aria-label="Reply"
                  maxLength={500}
                  enterKeyHint="send"
                  className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-white/75"
                />
                {!!words?.trim() && (
                  <button type="submit" className="grid size-10 place-items-center rounded-full bg-[#ff7a33] text-[#15171c]" aria-label="Send">
                    <SendHorizontal size={18} />
                  </button>
                )}
              </form>
              <button type="button" className="sp-key !size-[52px]" onClick={() => snapUi({ kind: "camera", to: other })} aria-label="Send one back">
                <Camera size={23} />
              </button>
            </>
          ))}
      </div>
      {children}
    </div>
  );
}
const pressed = { at: 0 };
