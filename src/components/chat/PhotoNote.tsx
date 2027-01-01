"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { Download, ImageOff, Loader2, X } from "lucide-react";
import { useToast } from "@/components/ui";
import { useBackClose } from "@/lib/backClose";
import { type ChatFile, downloadChatFile } from "@/lib/chat";
import { db } from "@/lib/db";
import { DockIn, isNativeApp } from "@/lib/native";
import { useBlobUrl } from "@/lib/useBlobUrl";

const WIDE = 264;
const TALL = 330;

/** A photo's place in the chat, before the photo is there: nothing jumps when it comes. */
function sizeOf(f: ChatFile): { width: number; height: number } {
  const [w, h] = [f.w || 4, f.h || 3];
  const k = Math.min(WIDE / w, TALL / h);
  return { width: Math.round(Math.max(150, w * k)), height: Math.round(Math.max(110, Math.min(TALL, h * k))) };
}

export function PhotoNote({ f, sending, from, onOpen }: { f: ChatFile; sending: boolean; from: string; onOpen?: () => void }) {
  const box = useRef<HTMLButtonElement>(null);
  const [gone, setGone] = useState(false);
  const [open, setOpen] = useState(false);
  const kept = useLiveQuery(() => db.fileCache.get(f.path), [f.path]);
  const url = useBlobUrl(kept?.blob);
  const size = sizeOf(f);
  // Fetched when it comes near the screen, then kept on the phone.
  useEffect(() => {
    const el = box.current;
    if (!el || kept || gone) return;
    const eye = new IntersectionObserver(
      (e) => {
        if (!e.some((x) => x.isIntersecting)) return;
        eye.disconnect();
        downloadChatFile(f).catch(() => setGone(true));
      },
      { rootMargin: "300px" },
    );
    eye.observe(el);
    return () => eye.disconnect();
  }, [f, kept, gone]);
  return (
    <>
      <button
        ref={box}
        type="button"
        className="cv-photo"
        style={{ ...size, backgroundImage: f.tiny?.startsWith("data:image/") ? `url("${f.tiny}")` : undefined }}
        onClick={() => {
          if (gone) setGone(false);
          else if (url) {
            onOpen?.();
            setOpen(true);
          }
        }}
        aria-label={gone ? "Load the photo again" : "Open the photo"}
      >
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element -- a picture kept on this phone
          <img src={url} alt="" draggable={false} />
        ) : (
          <span className="cv-wait">{gone ? <ImageOff size={24} /> : <Loader2 size={24} className="animate-spin" />}</span>
        )}
        {sending && url && (
          <span className="cv-wait">
            <Loader2 size={24} className="animate-spin" />
          </span>
        )}
      </button>
      {open && url && kept && createPortal(<PhotoView url={url} blob={kept.blob} from={from} onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

/** The whole screen. Two fingers or a double tap come closer; a pull down closes it. */
function PhotoView({ url, blob, from, onClose }: { url: string; blob: Blob; from: string; onClose: () => void }) {
  useBackClose(true, onClose);
  const toast = useToast();
  const pic = useRef<HTMLImageElement>(null);
  const at = useRef({ k: 1, x: 0, y: 0 });
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const from0 = useRef({ k: 1, x: 0, y: 0, gap: 0, mx: 0, my: 0 });
  const tapped = useRef(0);
  const put = (glide = false) => {
    const el = pic.current;
    if (!el) return;
    const { k, x, y } = at.current;
    el.style.transition = glide ? "transform 200ms ease-out" : "none";
    el.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${k})`;
  };
  const begin = () => {
    const p = [...fingers.current.values()];
    from0.current = { ...at.current, gap: p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0, mx: p.reduce((s, f) => s + f.x, 0) / p.length, my: p.reduce((s, f) => s + f.y, 0) / p.length };
  };
  const end = (e: React.PointerEvent) => {
    fingers.current.delete(e.pointerId);
    if (fingers.current.size) return begin();
    const a = at.current;
    if (a.k <= 1.02) {
      if (a.y > 110) return onClose();
      at.current = { k: 1, x: 0, y: 0 };
    } else {
      const [mx, my] = [(window.innerWidth * (a.k - 1)) / 2, (window.innerHeight * (a.k - 1)) / 2];
      at.current = { k: a.k, x: Math.max(-mx, Math.min(mx, a.x)), y: Math.max(-my, Math.min(my, a.y)) };
    }
    put(true);
  };
  async function save() {
    try {
      if (isNativeApp()) {
        const data = await new Promise<string>((ok, no) => {
          const r = new FileReader();
          r.onload = () => ok(String(r.result).split(",")[1]);
          r.onerror = () => no(new Error("read"));
          r.readAsDataURL(blob);
        });
        await DockIn.saveImage({ data, type: blob.type });
        toast.show("Saved to your photos");
      } else {
        const a = document.createElement("a");
        a.href = url;
        a.download = `DockIn-${Date.now()}.jpg`;
        a.click();
      }
    } catch {
      toast.show("Could not save it on this phone.");
    }
  }
  return (
    <div className="cv-full" role="dialog" aria-modal="true" aria-label={`Photo from ${from}`}>
      <div
        className="cv-stage"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          begin();
          if (fingers.current.size > 1) return;
          const t = Date.now();
          if (t - tapped.current < 280) {
            at.current = at.current.k > 1 ? { k: 1, x: 0, y: 0 } : { k: 2.5, x: (window.innerWidth / 2 - e.clientX) * 1.5, y: (window.innerHeight / 2 - e.clientY) * 1.5 };
            put(true);
            begin();
            tapped.current = 0;
          } else tapped.current = t;
        }}
        onPointerMove={(e) => {
          if (!fingers.current.has(e.pointerId)) return;
          fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          const p = [...fingers.current.values()];
          const s = from0.current;
          const mx = p.reduce((a, f) => a + f.x, 0) / p.length - s.mx;
          const my = p.reduce((a, f) => a + f.y, 0) / p.length - s.my;
          if (Math.hypot(mx, my) < 4 && p.length < 2) return;
          const k = p.length > 1 && s.gap ? Math.max(1, Math.min(5, (s.k * Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y)) / s.gap)) : s.k;
          at.current = k > 1.02 ? { k, x: s.x + mx, y: s.y + my } : { k: 1, x: 0, y: Math.max(0, my) };
          put();
        }}
        onPointerUp={end}
        onPointerCancel={end}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- a picture kept on this phone */}
        <img ref={pic} src={url} alt={`Photo from ${from}`} draggable={false} />
      </div>
      <header>
        <button type="button" onClick={onClose} aria-label="Close">
          <X size={24} />
        </button>
        <b>{from}</b>
        <button type="button" onClick={() => void save()} aria-label="Save the photo">
          <Download size={22} />
        </button>
      </header>
    </div>
  );
}
