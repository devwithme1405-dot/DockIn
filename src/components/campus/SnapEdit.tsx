"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BookImage, Check, Clock3, Download, Flame, Infinity as Forever, Loader2, Pencil, SendHorizontal, Sticker, Trash2, Type, Undo2, X } from "lucide-react";
import { Avatar, cx, useToast } from "@/components/ui";
import { useBackClose } from "@/lib/backClose";
import { FILTERS, LENSES, photoBlob } from "@/lib/campus/camera";
import { PLACES } from "@/lib/campus/map/places";
import { seasonOf } from "@/lib/campus/season";
import { COLORS, flatten, FONT, linesOf, onColor, paintStrokes, SIZE, type Item, type Stroke, type TextLook } from "@/lib/campus/snapArt";
import { pullSnaps, sendSnap, useSnaps } from "@/lib/campus/snaps";
import { useChatMe } from "@/lib/chat";
import { fmtTime, nowHM, toDateStr } from "@/lib/dates";
import { useFriends } from "@/lib/hooks";
import { DockIn, isNativeApp } from "@/lib/native";
import { Streak } from "./Streak";

const LOOKS: TextLook[] = ["big", "label", "bar"];
const SECS = [3, 5, 10, 0];
const PICS = ["party", "star", "mug", "kite", "diya", "holi", "sun", "flag", "camera", "pass", "todo"].map((p) => `/cp-i-${p}.webp`).concat(LENSES.filter((l) => l !== "dog" && l !== "cat").map((l) => `/cp-t-${l}.webp`));
const SPOTS = PLACES.filter((p) => !p.closed && !p.far && p.rank <= 2 && p.kind !== "hostel" && p.kind !== "gate").sort((a, b) => a.rank - b.rank).slice(0, 26);
let serial = 1;

type Tool = "" | "draw" | "text" | "stickers" | "send";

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
      ) : tool === "" && !held ? (
        <>
          <div className="sp-top">
            <button type="button" className="sp-key" onClick={onBack} aria-label="Take it again">
              <X size={24} />
            </button>
          </div>
          <div className="sp-side">
            <button
              type="button"
              className="sp-key"
              onClick={() => {
                setText({ id: null, words: "", look: "big", color: COLORS[0] });
                setTool("text");
              }}
              aria-label="Write on the photo"
            >
              <Type size={22} />
            </button>
            <button type="button" className="sp-key" onClick={() => setTool("draw")} aria-label="Draw">
              <Pencil size={21} />
            </button>
            <button type="button" className="sp-key" onClick={() => setTool("stickers")} aria-label="Stickers">
              <Sticker size={22} />
            </button>
            <button type="button" className="sp-key relative" onClick={() => setSecs(SECS[(SECS.indexOf(secs) + 1) % SECS.length])} aria-label={secs ? `Shown for ${secs} seconds` : "Shown until they close it"}>
              <Clock3 size={21} />
              <b className="absolute -right-1 -bottom-1 grid h-5 min-w-5 place-items-center rounded-full bg-white px-1 text-[12px] text-[#15171c]">{secs || <Forever size={13} strokeWidth={3} />}</b>
            </button>
            <button type="button" className="sp-key" onClick={() => void save()} aria-label="Save to my photos">
              <Download size={21} />
            </button>
          </div>
          <div className="sp-under">
            <ul className="sp-filters" aria-label="Filters">
              {FILTERS.map((x) => (
                <li key={x.id}>
                  <button type="button" aria-pressed={x.id === filter} onClick={() => setFilter(x.id)}>
                    <span
                      style={{
                        backgroundImage: `url(${thumb})`,
                        filter: x.css || undefined,
                      }}
                    />
                    {x.name}
                  </button>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex items-center gap-2.5 px-4">
              {plus && (
                <button type="button" className="sp-story" disabled={busy} onClick={() => void send([], true)}>
                  <BookImage size={20} /> My story
                </button>
              )}
              <button type="button" className="sp-send flex-1" disabled={busy} onClick={() => (to ? void send([to], false) : setTool("send"))}>
                {busy ? <Loader2 size={20} className="animate-spin" /> : <SendHorizontal size={20} />} {to ? "Send" : "Send to"}
              </button>
            </div>
          </div>
        </>
      ) : null}
      {held && (
        <div className={cx("sp-bin", held.bin && "sp-bin-on")} aria-hidden>
          <Trash2 size={24} />
        </div>
      )}

      {tool === "text" && (
        <form
          className="sp-write"
          onSubmit={(e) => {
            e.preventDefault();
            keepText();
          }}
        >
          <div className="sp-top !static">
            <div className="flex gap-1.5 rounded-full bg-white/15 p-1" role="radiogroup" aria-label="Style">
              {LOOKS.map((l) => (
                <button key={l} type="button" role="radio" aria-checked={text.look === l} onClick={() => setText({ ...text, look: l })} className={cx("h-10 rounded-full px-4 text-[14.5px] font-bold", text.look === l && "bg-white text-[#15171c]")}>
                  {l === "big" ? "Big" : l === "label" ? "Label" : "Strip"}
                </button>
              ))}
            </div>
            <span className="flex-1" />
            <button type="submit" className="sp-done">
              Done
            </button>
          </div>
          <textarea
            autoFocus
            rows={3}
            value={text.words}
            maxLength={160}
            onChange={(e) => setText({ ...text, words: e.target.value })}
            placeholder="Type something"
            aria-label="Words on the photo"
            style={{
              color: text.look === "label" ? onColor(text.color) : text.look === "bar" ? "#fff" : text.color,
              background: text.look === "label" ? text.color : text.look === "bar" ? "rgb(0 0 0 / .5)" : undefined,
            }}
          />
          {text.look !== "bar" ? <Colors value={text.color} onPick={(c) => setText({ ...text, color: c })} className="pb-[max(16px,var(--sab))]" /> : <span className="h-14" />}
        </form>
      )}
      {tool === "stickers" && <StickerSheet onClose={() => setTool("")} onPic={(src) => add({ kind: "pic", src, size: 130 })} onCard={(title, sub) => add({ kind: "card", title, sub })} />}
      {tool === "send" && me && <SnapPick me={me} busy={busy} onClose={() => setTool("")} onSend={(l, s) => void send(l, s)} />}
    </>
  );
}

function Thing({ i, fading }: { i: Item; fading: boolean }) {
  // Sizes in cqw: a hundredth of the stage's width, 4 of our units.
  const u = (n: number) => `${n / 4}cqw`;
  const style: React.CSSProperties = {
    left: `${i.x * 100}%`,
    top: `${i.y * 100}%`,
    transform: `translate(-50%, -50%) rotate(${i.r}rad) scale(${i.s})`,
    opacity: fading ? 0.4 : 1,
  };
  if (i.kind === "pic")
    // eslint-disable-next-line @next/next/no-img-element -- a small local picture
    return <img data-item={i.id} src={i.src} alt="" draggable={false} className="sp-item" style={{ ...style, width: u(i.size), height: u(i.size) }} />;
  if (i.kind === "card")
    return (
      <div
        data-item={i.id}
        className="sp-item text-center text-[#15171c]"
        style={{
          ...style,
          background: "#fff",
          borderRadius: u(18),
          padding: `0 ${u(18)}`,
          height: u(i.sub ? 66 : 48),
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          fontFamily: FONT,
        }}
      >
        <b style={{ fontSize: u(26), lineHeight: 1.05, fontWeight: 750 }}>{i.title}</b>
        {i.sub && (
          <small
            style={{
              fontSize: u(14),
              lineHeight: 1.3,
              fontWeight: 600,
              color: "#b34406",
            }}
          >
            {i.sub}
          </small>
        )}
      </div>
    );
  const px = SIZE[i.look];
  return (
    <div
      data-item={i.id}
      className="sp-item text-center whitespace-pre"
      style={{
        ...style,
        fontFamily: FONT,
        fontSize: u(px),
        lineHeight: 1.22,
        fontWeight: i.look === "big" ? 800 : 650,
        color: i.look === "label" ? onColor(i.color) : i.look === "bar" ? "#fff" : i.color,
        ...(i.look === "bar"
          ? {
              background: "rgb(0 0 0 / .58)",
              padding: `${u(8)} 0`,
              width: "200cqw",
            }
          : i.look === "label"
            ? {
                background: i.color,
                borderRadius: u(14),
                padding: `${u(7)} ${u(14)}`,
              }
            : { textShadow: "0 0 2.500cqw rgb(0 0 0 / .45)" }),
      }}
    >
      {linesOf(i.text, i.look).join("\n")}
    </div>
  );
}

function Colors({ value, onPick, className }: { value: string; onPick: (c: string) => void; className?: string }) {
  return (
    <div className={cx("flex justify-center gap-2.5 px-4", className)} role="radiogroup" aria-label="Colour">
      {COLORS.map((c, i) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={c === value}
          aria-label={`Colour ${i + 1}`}
          onClick={() => onPick(c)}
          className={cx("size-9 rounded-full border-[3px] border-white transition-transform", c === value && "scale-125")}
          style={{ background: c }}
        />
      ))}
    </div>
  );
}

function StickerSheet({ onClose, onPic, onCard }: { onClose: () => void; onPic: (src: string) => void; onCard: (title: string, sub: string) => void }) {
  const d = new Date();
  const time = fmtTime(nowHM());
  const day = d.toLocaleDateString("en-GB", { weekday: "long" });
  const date = d.toLocaleDateString("en-GB", { day: "numeric", month: "long" });
  const year = d.getMonth() === 11 ? d.getFullYear() + 1 : d.getFullYear();
  const cards: [string, string][] = [[time, day], [day, date], ...(seasonOf(toDateStr()) === "newyear" ? ([[`Happy ${year}`, "From Bennett"]] as [string, string][]) : []), ["Bunk?", "Yes or no"], ["Chai?", "Who is coming"], ["Exam mode", "Do not disturb"]];
  return (
    <div className="sp-dim" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sp-sheet" role="dialog" aria-label="Stickers">
        <h2 className="text-[22px] font-bold tracking-[-0.025em]">Stickers</h2>
        <div className="mt-3 max-h-[52vh] overflow-y-auto overscroll-contain">
          <div className="flex flex-wrap gap-2">
            {cards.map(([a, b]) => (
              <button key={a} type="button" onClick={() => onCard(a, b)} className="rounded-2xl bg-card px-4 py-2 text-center leading-tight active:scale-95">
                <b className="block text-[16.5px]">{a}</b>
                <small className="text-[12.5px] font-semibold text-accent">{b}</small>
              </button>
            ))}
          </div>
          <h3 className="mt-5 text-[15.5px] font-bold">Where are you?</h3>
          <div className="-mx-5 mt-2 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
            {SPOTS.map((p) => (
              <button key={p.id} type="button" onClick={() => onCard(p.name, "Bennett University")} className="h-10 shrink-0 rounded-full bg-surface-2 px-4 text-[14.5px] font-bold active:scale-95">
                {p.name}
              </button>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-5 gap-2 pb-2">
            {PICS.map((p) => (
              <button key={p} type="button" onClick={() => onPic(p)} className="grid aspect-square place-items-center rounded-2xl active:bg-card" aria-label={`Sticker, ${p.split("-").pop()!.replace(".webp", "")}`}>
                {/* eslint-disable-next-line @next/next/no-img-element -- a small local picture */}
                <img src={p} alt="" width={58} height={58} loading="lazy" draggable={false} />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function SnapPick({ me, busy, onClose, onSend }: { me: string; busy: boolean; onClose: () => void; onSend: (to: string[], story: boolean) => void }) {
  const snaps = useSnaps();
  const friends = useFriends();
  useEffect(() => void pullSnaps(me, 15_000), [me]);
  const [on, setOn] = useState<string[]>([]);
  const [story, setStory] = useState(false);
  const all = (friends ?? []).filter((f) => f.status === "accepted");
  const last = (id: string) => snaps.list.reduce((m, s) => (s.receiver === id || s.sender === id ? Math.max(m, s.at) : m), 0);
  const ready = all.filter((f) => snaps.ready.has(f.id)).sort((a, b) => last(b.id) - last(a.id));
  const later = all.length - ready.length;
  const flip = (id: string) => setOn((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  const row = (id: string, name: string, note: React.ReactNode, picked: boolean, tap: () => void, face: React.ReactNode) => (
    <li key={id}>
      <button type="button" role="checkbox" aria-checked={picked} aria-label={name} onClick={tap} className="flex w-full items-center gap-3.5 py-2 text-left">
        {face}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16.5px] font-bold">{name}</span>
          {note && <span className="block text-[14px] text-muted">{note}</span>}
        </span>
        <span className={cx("grid size-7 place-items-center rounded-full", picked ? "bg-[#ff7a33] text-[#15171c]" : "border-2 border-muted/60")}>{picked && <Check size={16} strokeWidth={3.4} />}</span>
      </button>
    </li>
  );
  const n = on.length;
  return (
    <div className="sp-dim" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sp-sheet" role="dialog" aria-label="Send to">
        <h2 className="text-[22px] font-bold tracking-[-0.025em]">Send to</h2>
        <ul className="mt-2 max-h-[46vh] overflow-y-auto overscroll-contain">
          {snaps.plus &&
            row(
              "story",
              "My story",
              "All your friends, for 24 hours",
              story,
              () => setStory((s) => !s),
              <span className="grid size-12 place-items-center rounded-full bg-[#0f4d49] text-white">
                <BookImage size={22} />
              </span>,
            )}
          {ready.map((f) => {
            const k = snaps.streaks.get(f.id);
            return row(f.id, f.name, k ? <Streak {...k} words /> : "", on.includes(f.id), () => flip(f.id), <Avatar name={f.name} avatar={f.avatar} size={48} />);
          })}
          {row(me, "Yourself", "See how a snap looks when it arrives", on.includes(me), () => flip(me), <Avatar name="You" size={48} />)}
        </ul>
        {later > 0 && <p className="mt-2 text-[14px] text-muted">{later === 1 ? "1 friend" : `${later} friends`} can get snaps once their DockIn has them.</p>}
        <button type="button" disabled={(!n && !story) || busy} onClick={() => onSend(on, story)} className="mt-4 flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-ink text-[16.5px] font-bold text-on-ink disabled:opacity-35">
          {busy ? <Loader2 size={20} className="animate-spin" /> : <SendHorizontal size={19} />} {n > 1 ? `Send to ${n}` : "Send"}
        </button>
      </div>
    </div>
  );
}
