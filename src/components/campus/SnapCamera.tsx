"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, ImagePlus, Images, Loader2, SwitchCamera, Timer, TimerOff, X, Zap, ZapOff } from "lucide-react";
import { cx, useToast } from "@/components/ui";
import { useBackClose } from "@/lib/backClose";
import { crop, faceTracker, keepSide, lastSide, LENSES, LENS_NAME, openPhoto, picture, stop, takeCamera, wear, type Face, type Lens } from "@/lib/campus/camera";
import { isNativeApp } from "@/lib/native";
import { isIOSWeb } from "@/lib/webApp";
import { SnapEdit } from "./SnapEdit";

const STEP = 78;
const wait = (ms: number) => new Promise((d) => setTimeout(d, ms));

/**
 * Point, slide to a lens, tap. The camera stays on while a photo is being
 * worked on, so taking it again costs nothing; it goes off when the app is put
 * away and when this closes.
 */
export function SnapCamera({ to, onClose }: { to?: string; onClose: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const over = useRef<HTMLCanvasElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const faces = useRef<Face[]>([]);
  const toast = useToast();
  const [front, setFront] = useState(lastSide);
  const [live, setLive] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [flash, setFlash] = useState(false);
  const [timer, setTimer] = useState<0 | 3 | 10>(0);
  const [count, setCount] = useState(0);
  const [lens, setLens] = useState<Lens | null>(null);
  const [ready, setReady] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [photo, setPhoto] = useState<HTMLCanvasElement | null>(null);
  const [white, setWhite] = useState(false);
  const back = useCallback(() => setPhoto(null), []);
  useBackClose(true, onClose);
  useBackClose(!!photo, back);

  // ---------- the stream ----------
  useEffect(() => {
    let gone = false;
    const start = async () => {
      try {
        const s = await takeCamera(front);
        if (gone || document.hidden || !video.current) return stop(s);
        stream.current = s;
        setBlocked(false);
        video.current.srcObject = s;
        await video.current.play().catch(() => {});
      } catch {
        if (!gone) setBlocked(true);
      }
    };
    const end = () => {
      stop(stream.current);
      stream.current = null;
      setLive(false);
    };
    const seen = () => (document.hidden ? end() : !stream.current && void start());
    document.addEventListener("visibilitychange", seen);
    void start();
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", seen);
      end();
    };
  }, [front]);
  const flip = () => {
    keepSide(!front);
    setLive(false);
    setZoom(1);
    setFront(!front);
  };

  const zoomRef = useRef(1);
  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  // ---------- the lens ----------
  useEffect(() => {
    faces.current = [];
    const c = over.current;
    c?.getContext("2d")?.clearRect(0, 0, c.width, c.height);
    if (!lens || photo) return;
    let gone = false;
    let raf = 0;
    picture(`/cp-l-${lens}.webp`);
    faceTracker()
      .then((find) => {
        if (gone) return;
        setReady(true);
        const draw = () => {
          const [v, o] = [video.current, over.current];
          const x = o?.getContext("2d");
          if (!v || !o || !x) return;
          const k = Math.min(2, window.devicePixelRatio || 1);
          const [w, h] = [o.clientWidth, o.clientHeight];
          if (o.width !== Math.round(w * k)) [o.width, o.height] = [Math.round(w * k), Math.round(h * k)];
          x.clearRect(0, 0, o.width, o.height);
          // The video covers the screen: its edges hang over, and a selfie is a mirror.
          const s = Math.max(o.width / v.videoWidth, o.height / v.videoHeight) * zoomRef.current;
          const [vw, vh] = [v.videoWidth * s, v.videoHeight * s];
          x.save();
          x.translate((o.width - vw) / 2, (o.height - vh) / 2);
          if (front) {
            x.translate(vw, 0);
            x.scale(-1, 1);
          }
          for (const f of faces.current) wear(x, lens, f, vw, vh);
          x.restore();
        };
        const loop = async () => {
          const v = video.current;
          if (gone || !v) return;
          if (v.videoWidth && !v.paused) {
            const now = await find(v, v.videoWidth, v.videoHeight).catch(() => [] as Face[]);
            if (gone) return;
            // Eased towards where the face is, so the lens sits still when the head does.
            faces.current = now.map((f) => {
              const was = faces.current.find((o) => Math.hypot(o.x - f.x, o.y - f.y) < 0.12);
              if (!was) return f;
              const e = Math.min(1, 0.45 + Math.hypot(was.x - f.x, was.y - f.y) * 14);
              return {
                x: was.x + (f.x - was.x) * e,
                y: was.y + (f.y - was.y) * e,
                d: was.d + (f.d - was.d) * 0.4,
                roll: was.roll + (f.roll - was.roll) * 0.5,
              };
            });
            draw();
          }
          raf = requestAnimationFrame(() => void loop());
        };
        void loop();
      })
      .catch(() => {
        if (gone) return;
        toast.show("Lenses need the internet the first time");
        setLens(null);
        row.current?.scrollTo({ left: 0, behavior: "smooth" });
      });
    return () => {
      gone = true;
      cancelAnimationFrame(raf);
    };
  }, [lens, front, photo, toast]);

  // ---------- zoom with two fingers, turn round with two taps ----------
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; z: number } | null>(null);
  const tapAt = useRef(0);
  const apart = () => {
    const [a, b] = [...fingers.current.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  // ---------- the photo ----------
  const ratio = () => {
    const r = root.current!.getBoundingClientRect();
    return Math.max(0.42, Math.min(0.8, r.width / r.height));
  };
  async function shoot() {
    const v = video.current;
    if (!v?.videoWidth || count) return;
    for (let i = timer; i > 0; i--) {
      setCount(i);
      await wait(1000);
      if (!video.current) return;
    }
    setCount(0);
    const track = stream.current?.getVideoTracks()[0];
    const torch = flash && !front && !!(track?.getCapabilities?.() as { torch?: boolean } | undefined)?.torch;
    if (flash) {
      if (torch)
        await track!
          .applyConstraints({
            advanced: [{ torch: true } as MediaTrackConstraintSet],
          })
          .catch(() => {});
      else setWhite(true); // the screen itself is the flash for a selfie
      await wait(torch ? 380 : 260);
    }
    navigator.vibrate?.(12);
    const c = crop(v, v.videoWidth, v.videoHeight, ratio(), front, zoom);
    if (torch)
      void track!
        .applyConstraints({
          advanced: [{ torch: false } as MediaTrackConstraintSet],
        })
        .catch(() => {});
    if (lens) {
      // Looked for once more in the photo itself: nobody holds still while tapping.
      const found = await faceTracker()
        .then((find) => find(c, c.width, c.height))
        .catch(() => [] as Face[]);
      const x = c.getContext("2d")!;
      for (const f of found) wear(x, lens, f, c.width, c.height);
    }
    setWhite(false);
    setPhoto(c);
  }
  async function choose(f: File | undefined) {
    if (!f) return;
    const img = await openPhoto(f);
    if (!img) return toast.show("That photo could not be opened");
    setPhoto(crop(img, img.naturalWidth, img.naturalHeight, ratio(), false));
  }

  // ---------- the row of lenses, the shutter round the middle one ----------
  const settle = useRef(0);
  const onRow = () => {
    window.clearTimeout(settle.current);
    settle.current = window.setTimeout(() => {
      const i = Math.round((row.current?.scrollLeft ?? 0) / STEP);
      setLens(i ? (LENSES[i - 1] ?? null) : null);
    }, 90);
  };
  const at = lens ? LENSES.indexOf(lens) + 1 : 0;
  const tapRow = (i: number) => (i === at ? void shoot() : row.current?.scrollTo({ left: i * STEP, behavior: "smooth" }));

  return (
    <div ref={root} className="sp-root" role="dialog" aria-modal="true" aria-label="Snap camera">
      <div
        className="absolute inset-0 touch-none overflow-hidden"
        onPointerDown={(e) => {
          fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (fingers.current.size === 2) pinch.current = { d: apart(), z: zoom };
        }}
        onPointerMove={(e) => {
          if (!fingers.current.has(e.pointerId)) return;
          fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pinch.current && fingers.current.size === 2) setZoom(Math.max(1, Math.min(6, (pinch.current.z * apart()) / pinch.current.d)));
        }}
        onPointerUp={(e) => {
          fingers.current.delete(e.pointerId);
          if (pinch.current) {
            if (!fingers.current.size) pinch.current = null;
            return;
          }
          if (e.timeStamp - tapAt.current < 320) flip();
          tapAt.current = e.timeStamp;
        }}
        onPointerCancel={(e) => {
          fingers.current.delete(e.pointerId);
          pinch.current = null;
        }}
      >
        <video ref={video} playsInline muted onPlaying={() => setLive(true)} className={cx("sp-fill", live && "sp-in")} style={{ transform: `scale(${front ? -zoom : zoom}, ${zoom})` }} />
        <canvas ref={over} className="absolute inset-0 h-full w-full" aria-hidden />
      </div>
      {white && <div className="absolute inset-0 bg-white" />}
      {count > 0 && (
        <p key={count} className="sp-count" aria-live="assertive">
          {count}
        </p>
      )}
      {!live && !blocked && !photo && <Loader2 size={34} className="absolute top-1/2 left-1/2 -mt-4 -ml-4 animate-spin" aria-label="Starting the camera" />}

      {photo ? (
        <SnapEdit photo={photo} to={to} onBack={back} onDone={onClose} />
      ) : (
        <>
          <div className="sp-top">
            <button type="button" className="sp-key" onClick={onClose} aria-label="Close camera">
              <X size={24} />
            </button>
            <span className="flex-1" />
            {zoom > 1.05 && <span className="rounded-full bg-black/45 px-3 py-1.5 text-[14px] font-bold tnum">{zoom.toFixed(1)}x</span>}
          </div>
          <div className="sp-side">
            <button type="button" className="sp-key" onClick={flip} aria-label="Switch camera">
              <SwitchCamera size={22} />
            </button>
            <button type="button" className="sp-key" aria-pressed={flash} onClick={() => setFlash((f) => !f)} aria-label="Flash">
              {flash ? <Zap size={21} fill="currentColor" /> : <ZapOff size={21} />}
            </button>
            <button type="button" className="sp-key relative" aria-pressed={timer > 0} onClick={() => setTimer(timer === 0 ? 3 : timer === 3 ? 10 : 0)} aria-label={timer ? `Timer, ${timer} seconds` : "Timer off"}>
              {timer ? <Timer size={21} /> : <TimerOff size={21} />}
              {timer > 0 && <b className="absolute -right-1 -bottom-1 grid h-5 min-w-5 place-items-center rounded-full bg-white px-1 text-[12px] text-[#15171c]">{timer}</b>}
            </button>
            <label className="sp-key cursor-pointer" aria-label="Choose a photo">
              <Images size={21} />
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => void choose(e.target.files?.[0])} />
            </label>
          </div>
          {blocked && (
            <div className="absolute inset-x-8 top-1/4 text-center">
              <Camera size={40} className="mx-auto" />
              <p className="mt-3 text-[20px] font-bold">The camera is not allowed</p>
              <p className="mt-1.5 text-[15px] opacity-80">{isNativeApp() ? "Allow it in your phone's settings for DockIn, or choose a photo." : isIOSWeb() ? "Allow it in Settings, Safari, Camera, or choose a photo." : "Allow it for this site in your browser's settings, or choose a photo."}</p>
              <label className="sp-choose">
                <ImagePlus size={19} /> Choose a photo
                <input type="file" accept="image/*" className="sr-only" onChange={(e) => void choose(e.target.files?.[0])} />
              </label>
            </div>
          )}
          <div className="sp-dial">
            <p className="h-6 text-center text-[15px] font-bold [text-shadow:0_1px_4px_rgb(0_0_0/0.6)]" aria-live="polite">
              {lens && !ready ? "Getting the lens ready" : lens ? LENS_NAME[lens] : ""}
            </p>
            <div className="relative mt-1.5">
              <div ref={row} className="sp-lenses" onScroll={onRow}>
                {[null, ...LENSES].map((l, i) => (
                  <button key={l ?? "none"} type="button" onClick={() => tapRow(i)} disabled={i === at && !live} aria-label={i === at ? "Take the photo" : l ? `${LENS_NAME[l]} lens` : "No lens"} className={cx("sp-lens", i === at && "sp-lens-on")}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- a small local picture */}
                    {l ? <img src={`/cp-t-${l}.webp`} alt="" width={46} height={46} draggable={false} /> : null}
                  </button>
                ))}
              </div>
              <span className={cx("sp-ring", !live && "opacity-40")} aria-hidden />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
