"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Trash2, Undo2 } from "lucide-react";
import { EditTools } from "@/components/campus/snap/EditTools";
import { Thing } from "@/components/campus/snap/Thing";
import { WriteBox } from "@/components/campus/snap/WriteBox";
import type { Tool } from "@/components/campus/snap/looks";
import { Colors, SnapPick, StickerSheet } from "@/components/campus/snap/sheets";
import { cx, useToast } from "@/components/ui";
import { useBackClose } from "@/lib/backClose";
import { FILTERS, photoBlob } from "@/lib/campus/camera";
import { COLORS, flatten, type Item, paintStrokes, type Stroke, type TextLook } from "@/lib/campus/snapArt";
import { sendSnap, useSnaps } from "@/lib/campus/snaps";
import { useChatMe } from "@/lib/chat";
import { DockIn, isNativeApp } from "@/lib/native";

let serial = 1;

/** The photo with everything that can go on it. Fingers move, pinch and turn whatever they land on. */
export function SnapEdit({ photo, to, onBack, onDone }: { photo: HTMLCanvasElement; to?: string; onBack: () => void; onDone: () => void }) {
  const stage = useRef<HTMLDivElement>(null);
  const base = useRef<HTMLCanvasElement>(null);
  const ink = useRef<HTMLCanvasElement>(null);
  const toast = useToast();
  const me = useChatMe();
  const { plus } = useSnaps();
  const [tool, setTool] = useState<Tool>("");
  const [filter, setFilter] = useState("none");
  const [flash, setFlash] = useState(0);
  const [items, setItems] = useState<Item[]>([]);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [color, setColor] = useState(COLORS[2]);
  const [secs, setSecs] = useState(10);
  const [text, setText] = useState<{
    id: number | null;
    words: string;
    look: TextLook;
    color: string;
  }>({ id: null, words: "", look: "big", color: COLORS[0] });
  const [held, setHeld] = useState<{ id: number; bin: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  useBackClose(tool !== "", () => setTool(""));

  // ---------- the layers ----------
  useEffect(() => {
    const c = base.current;
    if (!c) return;
    c.width = photo.width;
    c.height = photo.height;
    c.getContext("2d")!.drawImage(photo, 0, 0);
  }, [photo]);
  const thumb = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 96;
    c.height = 96;
    const s = Math.min(photo.width, photo.height);
    c.getContext("2d")!.drawImage(photo, (photo.width - s) / 2, (photo.height - s) * 0.35, s, s, 0, 0, 96, 96);
    return c.toDataURL("image/jpeg", 0.7);
  }, [photo]);
  useEffect(() => {
    const c = ink.current;
    if (!c) return;
    const k = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(c.clientWidth * k);
    c.height = Math.round(c.clientHeight * k);
    paintStrokes(c.getContext("2d")!, strokes, c.width, c.height);
  }, [strokes]);
  const f = FILTERS.find((x) => x.id === filter)!;
  const turnTo = (by: number) => {
    const i = FILTERS.findIndex((x) => x.id === filter);
    setFilter(FILTERS[(i + by + FILTERS.length) % FILTERS.length].id);
    setFlash((n) => n + 1);
  };

  const add = (i: Omit<Extract<Item, { kind: "pic" }>, "id" | "x" | "y" | "s" | "r"> | Omit<Extract<Item, { kind: "card" }>, "id" | "x" | "y" | "s" | "r">) => {
    setItems((l) => [
      ...l,
      {
        ...i,
        id: serial++,
        x: 0.5,
        y: 0.22 + (l.length % 3) * 0.1,
        s: 1,
        r: 0,
      } as Item,
    ]);
    setTool("");
  };

  // ---------- fingers ----------
  const at = (e: React.PointerEvent) => {
    const r = stage.current!.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) / r.width,
      y: (e.clientY - r.top) / r.height,
      w: r.width,
      h: r.height,
    };
  };
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const hold = useRef<{
    id: number;
    from: Item;
    x: number;
    y: number;
    two: { d: number; a: number } | null;
    moved: boolean;
  } | null>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const spread = (r: { w: number; h: number }) => {
    const [a, b] = [...fingers.current.values()];
    const [dx, dy] = [(b.x - a.x) * r.w, (b.y - a.y) * r.h];
    return { d: Math.max(20, Math.hypot(dx, dy)), a: Math.atan2(dy, dx) };
  };
  function down(e: React.PointerEvent) {
    if (tool === "text" || tool === "stickers" || tool === "send") return;
    const p = at(e);
    e.currentTarget.setPointerCapture(e.pointerId);
    fingers.current.set(e.pointerId, p);
    if (tool === "draw") {
      if (fingers.current.size === 1) setStrokes((l) => [...l, { c: color, w: 6, p: [[p.x, p.y]] }]);
      return;
    }
    if (hold.current) {
      if (fingers.current.size === 2) {
        const it = items.find((i) => i.id === hold.current!.id);
        if (it)
          hold.current = {
            ...hold.current,
            from: it,
            two: spread(p),
            moved: true,
          };
      }
      return;
    }
    const id = Number((e.target as HTMLElement).closest<HTMLElement>("[data-item]")?.dataset.item ?? 0);
    const it = items.find((i) => i.id === id);
    if (it) {
      hold.current = { id, from: it, x: p.x, y: p.y, two: null, moved: false };
      setItems((l) => [...l.filter((i) => i.id !== id), it]);
    } else swipe.current = { x: p.x, y: p.y };
  }
  function move(e: React.PointerEvent) {
    if (!fingers.current.has(e.pointerId)) return;
    const p = at(e);
    fingers.current.set(e.pointerId, p);
    if (tool === "draw") {
      setStrokes((l) => {
        const s = l[l.length - 1];
        const [lx, ly] = s.p[s.p.length - 1];
        if (Math.hypot(p.x - lx, p.y - ly) < 0.004) return l;
        return [...l.slice(0, -1), { ...s, p: [...s.p, [p.x, p.y]] }];
      });
      return;
    }
    const h = hold.current;
    if (!h) return;
    if (h.two && fingers.current.size === 2) {
      const n = spread(p);
      const s = Math.max(0.4, Math.min(6, (h.from.s * n.d) / h.two.d));
      setItems((l) => l.map((i) => (i.id === h.id ? { ...i, s, r: h.from.r + n.a - h.two!.a } : i)));
      return;
    }
    const [dx, dy] = [p.x - h.x, p.y - h.y];
    if (!h.moved && Math.hypot(dx * p.w, dy * p.h) < 6) return;
    h.moved = true;
    const bin = p.y > 0.87 && Math.abs(p.x - 0.5) < 0.2;
    if (held?.id !== h.id || held.bin !== bin) setHeld({ id: h.id, bin });
    setItems((l) => l.map((i) => (i.id === h.id ? { ...i, x: h.from.x + dx, y: h.from.y + dy } : i)));
  }
  function up(e: React.PointerEvent) {
    const p = at(e);
    fingers.current.delete(e.pointerId);
    const h = hold.current;
    if (h) {
      if (fingers.current.size) {
        // One finger is still on it: carry on from here.
        const [rest] = [...fingers.current.values()];
        const it = items.find((i) => i.id === h.id);
        if (it) hold.current = { ...h, from: it, x: rest.x, y: rest.y, two: null };
        return;
      }
      if (held?.bin) setItems((l) => l.filter((i) => i.id !== h.id));
      else if (!h.moved && h.from.kind === "text") {
        setText({
          id: h.id,
          words: h.from.text,
          look: h.from.look,
          color: h.from.color,
        });
        setTool("text");
      }
      hold.current = null;
      setHeld(null);
      return;
    }
    const s = swipe.current;
    swipe.current = null;
    if (!s || tool) return;
    const dx = (p.x - s.x) * p.w;
    if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs((p.y - s.y) * p.h)) turnTo(dx < 0 ? 1 : -1);
    else if (Math.abs(dx) < 8 && Math.abs((p.y - s.y) * p.h) < 8) {
      setText({ id: null, words: "", look: text.look, color: text.color });
      setTool("text");
    }
  }

  function keepText() {
    const words = text.words.trim();
    setItems((l) => {
      if (text.id) return words ? l.map((i) => (i.id === text.id && i.kind === "text" ? { ...i, text: words, look: text.look, color: text.color } : i)) : l.filter((i) => i.id !== text.id);
      return words
        ? [
            ...l,
            {
              kind: "text",
              id: serial++,
              text: words,
              look: text.look,
              color: text.color,
              x: 0.5,
              y: 0.45,
              s: 1,
              r: 0,
            },
          ]
        : l;
    });
    setTool("");
  }

  // ---------- out ----------
  async function send(people: string[], story: boolean) {
    if (!me || busy) return;
    setBusy(true);
    try {
      await sendSnap(me, await photoBlob(await flatten(photo, filter, strokes, items)), people, { story, secs });
      navigator.vibrate?.(20);
      onDone();
    } catch {
      toast.show("The photo could not be made. Try again");
      setBusy(false);
    }
  }
  async function save() {
    try {
      const b = await photoBlob(await flatten(photo, filter, strokes, items));
      if (isNativeApp()) {
        const data = await new Promise<string>((done) => {
          const r = new FileReader();
          r.onload = () => done(String(r.result).split(",")[1]);
          r.readAsDataURL(b);
        });
        await DockIn.saveImage({ data, type: b.type });
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(b);
        a.download = "dockin-snap.webp";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      }
      toast.show("Saved to your photos");
    } catch {
      toast.show("Could not save it on this phone");
    }
  }

  return (
    <>
      <div ref={stage} className="sp-stage" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <canvas ref={base} className="sp-fill sp-in" style={{ filter: f.css || undefined }} />
        {f.wash && (
          <div
            className="absolute inset-0"
            style={{
              background: `linear-gradient(to bottom right, ${f.wash[0]}, ${f.wash[1]})`,
              mixBlendMode: f.wash[2],
            }}
            aria-hidden
          />
        )}
        <canvas ref={ink} className="absolute inset-0 h-full w-full" aria-hidden />
        {items.map((i) => (
          <Thing key={i.id} i={i} fading={held?.id === i.id && held.bin} />
        ))}
        {flash > 0 && !tool && (
          <p key={flash} className="sp-filtername">
            {f.name}
          </p>
        )}
      </div>

      {tool === "draw" ? (
        <>
          <div className="sp-top">
            <button type="button" className="sp-key" onClick={() => setStrokes((l) => l.slice(0, -1))} disabled={!strokes.length} aria-label="Undo">
              <Undo2 size={22} />
            </button>
            <span className="flex-1" />
            <button type="button" className="sp-done" onClick={() => setTool("")}>
              Done
            </button>
          </div>
          <Colors value={color} onPick={setColor} className="absolute inset-x-0 bottom-[max(28px,calc(var(--sab)+16px))]" />
        </>
      ) : tool === "" && !held ? <EditTools busy={busy} filter={filter} onBack={onBack} plus={plus} save={save} secs={secs} send={send} setFilter={setFilter} setSecs={setSecs} setText={setText} setTool={setTool} thumb={thumb} to={to} /> : null}
      {held && (
        <div className={cx("sp-bin", held.bin && "sp-bin-on")} aria-hidden>
          <Trash2 size={24} />
        </div>
      )}

      {tool === "text" && <WriteBox keepText={keepText} setText={setText} text={text} />}
      {tool === "stickers" && <StickerSheet onClose={() => setTool("")} onPic={(src) => add({ kind: "pic", src, size: 130 })} onCard={(title, sub) => add({ kind: "card", title, sub })} />}
      {tool === "send" && me && <SnapPick me={me} busy={busy} onClose={() => setTool("")} onSend={(l, s) => void send(l, s)} />}
    </>
  );
}
