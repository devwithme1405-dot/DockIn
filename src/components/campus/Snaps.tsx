"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Camera, Check, ChevronRight, Clock, ImagePlus, Loader2, SendHorizontal, SwitchCamera, Type, X, Zap, ZapOff } from "lucide-react";
import { Avatar, cx, useToast } from "@/components/ui";
import { useBackClose } from "@/lib/backClose";
import { useChatMe } from "@/lib/chat";
import { seasonOf } from "@/lib/campus/season";
import { openSnap, pullSnaps, sendSnap, snapUi, useSnapUi, useSnaps } from "@/lib/campus/snaps";
import { nowHM, toDateStr, fmtTime } from "@/lib/dates";
import { useFriends } from "@/lib/hooks";
import { DockIn, isNativeApp } from "@/lib/native";

/** The camera and the viewer, above everything. Loaded the first time either is asked for. */
export default function SnapLayer() {
  const ui = useSnapUi();
  const close = useCallback(() => snapUi(null), []);
  if (!ui) return null;
  return ui.kind === "camera" ? <SnapCamera to={ui.to} onClose={close} /> : <SnapViewer key={ui.ids.join()} ids={ui.ids} onClose={close} />;
}

// ---------- the photo ----------

type Stamp = "none" | "time" | "year";
const MAX_H = 1600;

/** The part of the camera picture the screen shows, no bigger than it needs to be. */
function crop(src: CanvasImageSource, sw: number, sh: number, ratio: number, mirror: boolean): HTMLCanvasElement {
  const [w, h] = sw / sh > ratio ? [sh * ratio, sh] : [sw, sw / ratio];
  const c = document.createElement("canvas");
  c.height = Math.min(MAX_H, Math.round(Math.max(h, 960)));
  c.width = Math.round(c.height * ratio);
  const x = c.getContext("2d")!;
  if (mirror) {
    x.translate(c.width, 0);
    x.scale(-1, 1);
  }
  x.drawImage(src, (sw - w) / 2, (sh - h) / 2, w, h, 0, 0, c.width, c.height);
  return c;
}

const FONT = '"Google Sans Flex", "Outfit", system-ui, sans-serif';
/** Photo, stamp and words on one canvas: what is on screen is exactly what is sent. */
function paint(out: HTMLCanvasElement, photo: HTMLCanvasElement, words: string, at: number, stamp: Stamp) {
  out.width = photo.width;
  out.height = photo.height;
  const x = out.getContext("2d")!;
  const [w, h] = [out.width, out.height];
  const u = w / 400;
  x.drawImage(photo, 0, 0);
  x.textAlign = "center";
  x.textBaseline = "middle";
  if (stamp !== "none") {
    x.fillStyle = "#fff";
    x.shadowColor = "rgba(0,0,0,.45)";
    x.shadowBlur = 14 * u;
    if (stamp === "time") {
      const d = new Date();
      x.font = `750 ${66 * u}px ${FONT}`;
      x.fillText(fmtTime(nowHM()).replace(/ (am|pm)$/i, ""), w / 2, h * 0.2);
      x.font = `600 ${17 * u}px ${FONT}`;
      x.fillText(d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }), w / 2, h * 0.2 + 48 * u);
    } else {
      const d = new Date();
      const year = d.getMonth() === 11 ? d.getFullYear() + 1 : d.getFullYear();
      // The same snow every time it is drawn, so typing does not make it jump.
      for (let i = 0; i < 90; i++) {
        const f = (k: number) => ((Math.sin(i * k) * 43758.5453) % 1 + 1) % 1;
        x.globalAlpha = 0.45 + f(3.7) * 0.5;
        x.beginPath();
        x.arc(f(12.9) * w, f(78.2) * h, (1 + f(5.1) * 3.4) * u, 0, 7);
        x.fill();
      }
      x.globalAlpha = 1;
      x.font = `600 ${22 * u}px ${FONT}`;
      x.fillText("Happy New Year", w / 2, h * 0.17);
      x.font = `800 ${92 * u}px ${FONT}`;
      x.fillStyle = "#ffd36b";
      x.fillText(String(year), w / 2, h * 0.17 + 62 * u);
    }
    x.shadowBlur = 0;
  }
  if (words.trim()) {
    x.font = `600 ${18 * u}px ${FONT}`;
    const lines: string[] = [];
    for (const word of words.trim().split(/\s+/)) {
      const last = lines[lines.length - 1];
      if (last !== undefined && x.measureText(`${last} ${word}`).width < w - 40 * u) lines[lines.length - 1] = `${last} ${word}`;
      else lines.push(word);
    }
    const box = lines.slice(0, 4);
    const lh = 25 * u;
    const bh = box.length * lh + 18 * u;
    const y = Math.max(bh / 2, Math.min(h - bh / 2, at * h));
    x.fillStyle = "rgba(0,0,0,.58)";
    x.fillRect(0, y - bh / 2, w, bh);
    x.fillStyle = "#fff";
    box.forEach((l, i) => x.fillText(l, w / 2, y + (i - (box.length - 1) / 2) * lh, w - 20 * u));
  }
}

const blobOf = (c: HTMLCanvasElement) =>
  new Promise<Blob>((done, fail) =>
    c.toBlob(
      (b) => {
        // A phone that cannot write webp quietly hands back a PNG ten times the size.
        if (b?.type === "image/webp") done(b);
        else c.toBlob((j) => (j ? done(j) : fail(new Error("photo"))), "image/jpeg", 0.82);
      },
      "image/webp",
      0.8,
    ),
  );

// ---------- the camera ----------

function SnapCamera({ to, onClose }: { to?: string; onClose: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const track = useRef<MediaStreamTrack | null>(null);
  const [front, setFront] = useState(false);
  const [live, setLive] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [torch, setTorch] = useState<boolean | null>(null);
  const [photo, setPhoto] = useState<HTMLCanvasElement | null>(null);
  const [blink, setBlink] = useState(false);
  // Back: from the photo to the camera first, then out.
  const back = useCallback(() => (photo ? setPhoto(null) : onClose()), [photo, onClose]);
  useBackClose(!photo, onClose);
  useBackClose(!!photo, back);

  useEffect(() => {
    if (photo) return;
    let gone = false;
    let stream: MediaStream | null = null;
    const start = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: front ? "user" : "environment", width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
      } catch {
        if (!gone) setBlocked(true);
        return;
      }
      if (gone || !video.current) return stream.getTracks().forEach((t) => t.stop());
      setBlocked(false);
      track.current = stream.getVideoTracks()[0] ?? null;
      const caps = (track.current?.getCapabilities?.() ?? {}) as { torch?: boolean };
      setTorch(caps.torch ? false : null);
      video.current.srcObject = stream;
      await video.current.play().catch(() => {});
    };
    const stop = () => {
      stream?.getTracks().forEach((t) => t.stop());
      stream = null;
      track.current = null;
      setLive(false);
    };
    // The camera is only on while it is being looked at.
    const seen = () => (document.hidden ? stop() : !stream && void start());
    document.addEventListener("visibilitychange", seen);
    void start();
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", seen);
      stop();
    };
  }, [front, photo]);

  const ratio = () => {
    const r = root.current!.getBoundingClientRect();
    return Math.max(0.42, Math.min(0.8, r.width / r.height));
  };
  function shoot() {
    const v = video.current;
    if (!v?.videoWidth) return;
    navigator.vibrate?.(12);
    setBlink(true);
    const c = crop(v, v.videoWidth, v.videoHeight, ratio(), front);
    window.setTimeout(() => {
      setBlink(false);
      setPhoto(c);
    }, 90);
  }
  async function choose(f: File | undefined) {
    if (!f) return;
    const img = await createImageBitmap(f).catch(() => null);
    if (img) setPhoto(crop(img, img.width, img.height, ratio(), false));
  }

  return (
    <div ref={root} className="sp-root" role="dialog" aria-modal="true" aria-label="Snap camera">
      {photo ? (
        <SnapEdit photo={photo} to={to} onBack={() => setPhoto(null)} onDone={onClose} />
      ) : (
        <>
          <video ref={video} playsInline muted onPlaying={() => setLive(true)} className={cx("sp-fill", front && "sp-mirror", live && "sp-in")} />
          {blink && <div className="absolute inset-0 bg-black" />}
          <div className="sp-top">
            <button type="button" className="sp-key" onClick={onClose} aria-label="Close camera">
              <X size={24} />
            </button>
            <span className="flex-1" />
            {torch !== null && (
              <button
                type="button"
                className="sp-key"
                aria-pressed={torch}
                aria-label="Flash"
                onClick={() => {
                  const on = !torch;
                  void track.current?.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] }).then(() => setTorch(on), () => setTorch(null));
                }}
              >
                {torch ? <Zap size={22} fill="currentColor" /> : <ZapOff size={22} />}
              </button>
            )}
          </div>
          {blocked && (
            <div className="absolute inset-x-8 top-1/3 text-center">
              <Camera size={40} className="mx-auto" />
              <p className="mt-3 text-[20px] font-bold">The camera is not allowed</p>
              <p className="mt-1.5 text-[15px] opacity-80">Allow it in your phone&apos;s settings for DockIn, or choose a photo.</p>
              <label className="sp-choose">
                <ImagePlus size={19} /> Choose a photo
                <input type="file" accept="image/*" className="sr-only" onChange={(e) => void choose(e.target.files?.[0])} />
              </label>
            </div>
          )}
          <div className="sp-foot">
            <span className="w-14" />
            <button type="button" className="sp-shot" onClick={shoot} disabled={!live} aria-label="Take the photo" />
            <button type="button" className="sp-key !size-14" onClick={() => setFront((f) => !f)} aria-label="Switch camera">
              <SwitchCamera size={25} />
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function SnapEdit({ photo, to, onBack, onDone }: { photo: HTMLCanvasElement; to?: string; onBack: () => void; onDone: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const me = useChatMe();
  const [words, setWords] = useState("");
  const [typing, setTyping] = useState(false);
  const [at, setAt] = useState(0.62);
  const season = seasonOf(toDateStr()) === "newyear";
  const stamps: Stamp[] = season ? ["none", "year", "time"] : ["none", "time"];
  const [stamp, setStamp] = useState<Stamp>("none");
  const [pick, setPick] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (canvas.current) paint(canvas.current, photo, words, at, stamp);
  }, [photo, words, at, stamp]);
  // The font may land a moment later; the picture is drawn with it.
  useEffect(() => {
    void document.fonts?.load(`700 40px "Google Sans Flex"`).then(() => canvas.current && paint(canvas.current, photo, words, at, stamp)).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once
  }, []);

  async function send(people: string[]) {
    if (!me || !canvas.current || busy) return;
    setBusy(true);
    try {
      await sendSnap(me, await blobOf(canvas.current), people);
      navigator.vibrate?.(20);
      toast.show(people.length === 1 ? "Snap sent" : `Snap sent to ${people.length} people`);
      onDone();
    } catch (e) {
      toast.show(e instanceof Error ? e.message : "The snap was not sent");
      setBusy(false);
    }
  }

  const drag = useRef<{ y: number; at: number; moved: boolean } | null>(null);
  return (
    <>
      <canvas
        ref={canvas}
        className="sp-fill sp-in touch-none"
        onPointerDown={(e) => {
          drag.current = { y: e.clientY, at, moved: false };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || !words) return;
          const dy = (e.clientY - d.y) / e.currentTarget.getBoundingClientRect().height;
          if (Math.abs(dy) > 0.012) d.moved = true;
          if (d.moved) setAt(Math.max(0.1, Math.min(0.86, d.at + dy)));
        }}
        onPointerUp={() => {
          if (!drag.current?.moved) setTyping(true);
          drag.current = null;
        }}
      />
      <div className="sp-top">
        <button type="button" className="sp-key" onClick={onBack} aria-label="Take it again">
          <X size={24} />
        </button>
        <span className="flex-1" />
        <button type="button" className="sp-key" onClick={() => setStamp(stamps[(stamps.indexOf(stamp) + 1) % stamps.length])} aria-label={season ? "New Year or time on the photo" : "Time on the photo"}>
          <Clock size={22} />
        </button>
        <button type="button" className="sp-key" onClick={() => setTyping(true)} aria-label="Write on the photo">
          <Type size={22} />
        </button>
      </div>
      {typing && (
        <form
          className="absolute inset-0 z-[2] flex items-end bg-black/35 pb-[max(1rem,var(--sab))]"
          onSubmit={(e) => {
            e.preventDefault();
            setTyping(false);
          }}
          onPointerDown={(e) => e.target === e.currentTarget && setTyping(false)}
        >
          <div className="mx-3 flex flex-1 items-center gap-2 rounded-full bg-white py-1.5 pr-1.5 pl-5 text-[#15171c]">
            <input ref={field} autoFocus value={words} maxLength={120} onChange={(e) => setWords(e.target.value)} placeholder="Write something" aria-label="Words on the photo" className="h-11 min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-[#5d636b]" enterKeyHint="done" />
            <button type="submit" className="grid size-11 place-items-center rounded-full bg-[#15171c] text-white" aria-label="Done">
              <Check size={20} />
            </button>
          </div>
        </form>
      )}
      {!typing && (
        <div className="sp-foot !justify-between">
          <p className="max-w-[55%] text-[14px] leading-snug font-semibold [text-shadow:0_1px_4px_rgb(0_0_0/0.6)]">Opens once, gone in 24 hours</p>
          <button type="button" className="sp-send" disabled={busy} onClick={() => (to ? void send([to]) : setPick(true))}>
            {busy ? <Loader2 size={20} className="animate-spin" /> : <SendHorizontal size={20} />} {busy ? "Sending" : to ? "Send" : "Send to"}
          </button>
        </div>
      )}
      {pick && me && <SnapPick me={me} busy={busy} onClose={() => setPick(false)} onSend={(l) => void send(l)} />}
    </>
  );
}

function SnapPick({ me, busy, onClose, onSend }: { me: string; busy: boolean; onClose: () => void; onSend: (to: string[]) => void }) {
  const snaps = useSnaps();
  const friends = useFriends();
  useEffect(() => void pullSnaps(me, 15_000), [me]);
  useBackClose(true, onClose);
  const [on, setOn] = useState<string[]>([]);
  const all = (friends ?? []).filter((f) => f.status === "accepted");
  const ready = all.filter((f) => snaps.ready.has(f.id));
  const later = all.length - ready.length;
  const flip = (id: string) => setOn((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  const row = (id: string, name: string, note: string, avatar?: string) => (
    <li key={id}>
      <button type="button" role="checkbox" aria-checked={on.includes(id)} onClick={() => flip(id)} className="flex w-full items-center gap-3.5 py-2 text-left">
        <Avatar name={name} avatar={avatar} size={48} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16.5px] font-bold">{name}</span>
          {note && <span className="block text-[14px] text-muted">{note}</span>}
        </span>
        <span className={cx("grid size-7 place-items-center rounded-full", on.includes(id) ? "bg-[#ff7a33] text-[#15171c]" : "border-2 border-muted/60")}>{on.includes(id) && <Check size={16} strokeWidth={3.4} />}</span>
      </button>
    </li>
  );
  return (
    <div className="absolute inset-0 z-[3] flex items-end bg-black/40" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sp-sheet" role="dialog" aria-label="Send to">
        <h2 className="text-[22px] font-bold tracking-[-0.025em]">Send to</h2>
        <ul className="mt-2 max-h-[46vh] overflow-y-auto overscroll-contain">
          {ready.map((f) => row(f.id, f.name, "", f.avatar))}
          {row(me, "Yourself", "See how a snap looks when it arrives")}
        </ul>
        {later > 0 && <p className="mt-2 text-[14px] text-muted">{later === 1 ? "1 friend" : `${later} friends`} can get snaps once their DockIn has them.</p>}
        <button type="button" disabled={!on.length || busy} onClick={() => onSend(on)} className="mt-4 flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-ink text-[16.5px] font-bold text-on-ink disabled:opacity-35">
          {busy ? <Loader2 size={20} className="animate-spin" /> : <SendHorizontal size={19} />} {busy ? "Sending" : on.length > 1 ? `Send to ${on.length}` : "Send"}
        </button>
      </div>
    </div>
  );
}

// ---------- the viewer ----------

const SECONDS = 10;

function SnapViewer({ ids, onClose }: { ids: string[]; onClose: () => void }) {
  const snaps = useSnaps();
  const friends = useFriends();
  const me = useChatMe();
  const [i, setI] = useState(0);
  const [src, setSrc] = useState<string | null>(null);
  const [bad, setBad] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  useBackClose(true, onClose);
  const id = ids[i];
  const snap = snaps.list.find((s) => s.id === id);
  const who = snap?.sender === me ? { id: me!, name: "You", avatar: undefined } : friends?.find((f) => f.id === snap?.sender);
  const next = useCallback(() => (i + 1 < ids.length ? setI(i + 1) : onClose()), [i, ids.length, onClose]);

  // Nobody can capture it from this phone's screen either.
  useEffect(() => {
    if (!isNativeApp()) return;
    void DockIn.secure({ on: true }).catch(() => {});
    return () => void DockIn.secure({ on: false }).catch(() => {});
  }, []);
  useEffect(() => {
    let gone = false;
    let url = "";
    openSnap(id)
      .then((b) => {
        if (gone) return;
        url = URL.createObjectURL(b);
        setSrc(url);
      })
      .catch((e: Error) => !gone && setBad(e.message));
    return () => {
      gone = true;
      if (url) URL.revokeObjectURL(url);
      setSrc(null);
      setBad(null);
    };
  }, [id, tries]);
  useEffect(() => {
    if (!src) return;
    const t = window.setTimeout(next, SECONDS * 1000);
    return () => window.clearTimeout(t);
  }, [src, next]);
  // Put away means closed: it does not wait in the background to be seen again.
  useEffect(() => {
    const hide = () => document.hidden && src && onClose();
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, [src, onClose]);
  const ago = useMemo(() => {
    if (!snap) return "";
    // eslint-disable-next-line react-hooks/purity -- read once, when it opens
    const m = Math.max(0, Math.round((Date.now() - snap.at) / 60_000));
    return m < 1 ? "just now" : m < 60 ? `${m} min ago` : `${Math.floor(m / 60)} h ago`;
  }, [snap]);

  return (
    <div className="sp-root" role="dialog" aria-modal="true" aria-label={`Snap from ${who?.name ?? "a friend"}`}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- a picture that must not be kept anywhere
        <img src={src} alt={`Snap from ${who?.name ?? "a friend"}`} className="sp-fill sp-in" draggable={false} onContextMenu={(e) => e.preventDefault()} />
      ) : bad ? (
        <div className="absolute inset-x-8 top-[38%] text-center">
          <p className="text-[21px] font-bold">{bad}</p>
          {!/gone/.test(bad) && (
            <button type="button" className="sp-choose" onClick={() => setTries((n) => n + 1)}>
              Try again
            </button>
          )}
        </div>
      ) : (
        <Loader2 size={34} className="absolute top-1/2 left-1/2 -mt-4 -ml-4 animate-spin" aria-label="Opening" />
      )}
      <button type="button" className="absolute inset-0" onClick={next} aria-label={i + 1 < ids.length ? "Next snap" : "Close"} />
      <div className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/55 to-transparent px-3 pt-[calc(var(--sat)+10px)] pb-8">
        <div className="flex gap-1.5">
          {ids.map((x, k) => (
            <span key={x} className="h-1 flex-1 overflow-hidden rounded-full bg-white/35">
              {k < i ? <span className="block h-full bg-white" /> : k === i && src ? <span className="sp-time block h-full bg-white" style={{ animationDuration: `${SECONDS}s` }} /> : null}
            </span>
          ))}
        </div>
        <div className="mt-3 flex items-center gap-2.5">
          {who && <Avatar name={who.name} avatar={who.avatar} size={38} />}
          <span className="min-w-0 flex-1 leading-tight">
            <b className="block truncate text-[16px]">{who?.name ?? "Snap"}</b>
            <small className="text-[13.5px] opacity-85">{ago}</small>
          </span>
        </div>
      </div>
      {who && who.id !== me && (src || bad) && (
        <button type="button" className="sp-back" onClick={() => snapUi({ kind: "camera", to: who.id })}>
          <Camera size={19} /> Send one back <ChevronRight size={18} />
        </button>
      )}
    </div>
  );
}
