"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { cx } from "@/components/ui";
import { H_CAMPUS, H_GATE, H_HALL, H_LAWN, campusArt, gateArt, hallArt, lawnArt, lookFrom, personArt, type Look } from "./art";
import { Art, skyVars, useMinute } from "./Scene";

const ME = lookFrom();
const PEOPLE: [Look, number, number, number][] = [
  [{ hair: "long", skin: "#e8b78f", shirt: "#d9415d", pants: "#2b3a55" }, 92, 286, 1.15],
  [{ hair: "curly", skin: "#b06f43", shirt: "#2f7fc1", pants: "#3a3f4a" }, 284, 288, 1.15],
  [{ ...ME, pants: "#2b3a55" }, 188, 304, 1.3],
];
const at = (art: string, x: number, y: number, z: number) => `<g transform="translate(${x} ${y}) scale(${z})">${art}</g>`;

/** Three things DockIn does, each at its own place on campus. Swipe or tap. */
export function CampusIntro({ onDone }: { onDone: () => void }) {
  const t = Math.floor(useMinute() / 10) * 10;
  const [i, setI] = useState(0);
  const from = useRef<{ x: number; y: number } | null>(null);
  const slides = useMemo(
    () => [
      { title: "Your whole college day in one app", line: "Classes, attendance, mess, tasks, friends and outpass.", h: H_CAMPUS + 60, art: at(campusArt(t), 0, 0, 1) + `<path d="M-60 296h510v90H-60z" fill="#74bf5c"/>` + at(personArt(ME, "wave"), 130, 340, 1.25), sky: true },
      {
        title: "Know how many classes you can miss",
        line: "Every subject, worked out from your own MyCamu.",
        h: H_HALL,
        art: hallArt(
          t,
          ["#e2603c", "#2f7fc1", "#2c8a63", "#d9415d"].map((color, n) => ({ color, open: n === 1, past: false })),
          personArt(ME, "stand"),
          1,
        ),
        sky: false,
      },
      { title: "See which friends are free now", line: "Chat, share work, or just call them for chai.", h: H_LAWN, art: lawnArt(t) + PEOPLE.map(([l, x, y, z]) => at(personArt(l, "sit"), x, y, z)).join(""), sky: true },
    ],
    [t],
  );
  const go = (n: number) => (n >= slides.length ? onDone() : setI(Math.max(0, n)));
  return (
    <div
      className="cp-font fixed inset-0 z-50 flex touch-pan-y flex-col overflow-hidden bg-bg text-text"
      role="region"
      aria-label="Welcome to DockIn"
      onPointerDown={(e) => (from.current = { x: e.clientX, y: e.clientY })}
      onPointerUp={(e) => {
        const f = from.current;
        from.current = null;
        if (!f) return;
        const dx = e.clientX - f.x;
        if (Math.abs(dx) < 50 || Math.abs(e.clientY - f.y) > Math.abs(dx)) return;
        if (dx > 0) go(i - 1);
        else if (i < slides.length - 1) go(i + 1);
      }}
    >
      <div className="relative min-h-0 flex-1">
        {slides.map((s, n) => (
          <section
            key={s.title}
            aria-hidden={n !== i}
            className={cx("absolute inset-0 overflow-hidden transition-[opacity,transform] duration-300", n === i ? "opacity-100" : cx("pointer-events-none opacity-0", n < i ? "-translate-x-6" : "translate-x-6"))}
            style={s.sky ? skyVars(t) : { background: "var(--sc-hall)", color: "var(--hall-ink)" }}
          >
            <Art html={s.art} h={s.h} />
            <div className="relative mx-auto max-w-md px-6 pt-[calc(var(--sat)+0.75rem)]">
              <div className="flex h-11 items-center">
                <p className="flex-1 text-[19px] font-bold">DockIn</p>
              </div>
              <h1 className="mt-4 max-w-[21rem] text-[38px] leading-[1.02] font-bold tracking-[-0.045em]">{s.title}</h1>
              <p className="mt-3 max-w-[19rem] text-[17px] leading-snug font-medium">{s.line}</p>
            </div>
          </section>
        ))}
        {i < slides.length - 1 && (
          <button type="button" onClick={onDone} className="absolute top-[calc(var(--sat)+0.75rem)] right-5 z-[1] h-11 rounded-full bg-white px-5 text-[15px] font-bold text-[#15171c]">
            Skip
          </button>
        )}
      </div>
      <div className="mx-auto w-full max-w-md px-6 pt-5 pb-[max(1.25rem,calc(var(--sab)+0.75rem))]">
        <div className="mb-4 flex justify-center gap-2" aria-label={`${i + 1} of ${slides.length}`}>
          {slides.map((s, n) => (
            <span key={s.title} className={cx("h-2 rounded-full transition-[width]", n === i ? "w-7 bg-text" : "w-2 bg-card-edge")} />
          ))}
        </div>
        <div className="flex gap-3">
          {i > 0 && (
            <button type="button" onClick={() => go(i - 1)} aria-label="Back" className="btn-paper grid size-14 shrink-0 place-items-center rounded-full">
              <ArrowLeft size={22} />
            </button>
          )}
          <button type="button" onClick={() => go(i + 1)} className="btn-leather flex h-14 flex-1 items-center justify-center gap-2 rounded-full text-[17px]">
            {i === 0 ? "Get started" : i === slides.length - 1 ? "Let's go" : "Next"} <ArrowRight size={20} />
          </button>
        </div>
      </div>
    </div>
  );
}

export type Place = "gate" | "lawn" | "hall";

/** The top of the sign-in, name and setup screens. */
export function CampusBand({ step, of, onBack, title, sub, place }: { step?: number; of?: number; onBack?: () => void; title: ReactNode; sub?: ReactNode; place: Place }) {
  const t = Math.floor(useMinute() / 10) * 10;
  const [art, h] = useMemo<[string, number]>(() => {
    if (place === "gate") return [gateArt(t, false, ME), H_GATE];
    if (place === "hall") return [hallArt(t, ["#e2603c", "#2f7fc1", "#2c8a63", "#d9415d"].map((color, n) => ({ color, open: n < (step ?? 0), past: false })), personArt(ME, "stand"), Math.min(3, step ?? 0)), H_HALL];
    return [`<g transform="translate(0 -96)">${lawnArt(t, false)}${at(personArt(ME, "wave"), 150, 290, 1.1)}</g>`, H_LAWN - 96];
  }, [place, t, step]);
  return (
    <header className="cp-scene" style={{ ...(place === "hall" ? { background: "var(--sc-hall)", color: "var(--hall-ink)" } : skyVars(t)) }}>
      <Art html={art} h={h} />
      <div className={cx("relative px-5 pt-[calc(var(--sat)+0.6rem)]", place === "gate" ? "pb-[58%]" : place === "hall" ? "pb-[48%]" : "pb-[42%]")}>
        <div className="flex h-11 items-center gap-3">
          {onBack && (
            <button type="button" onClick={onBack} aria-label="Back" className="cp-round">
              <ArrowLeft size={20} />
            </button>
          )}
          {of ? (
            <div className="flex flex-1 gap-1.5" aria-label={`${step ?? 0} of ${of} done`}>
              {Array.from({ length: of }, (_, n) => (
                <span key={n} className={cx("h-1.5 flex-1 rounded-full bg-current", n < (step ?? 0) ? "" : "opacity-25")} />
              ))}
            </div>
          ) : null}
        </div>
        <h1 className="cp-say mt-2 line-clamp-2 [overflow-wrap:anywhere]">{title}</h1>
        {sub && <p className="mt-1.5 max-w-[17rem] text-[15.5px] leading-snug font-medium">{sub}</p>}
      </div>
    </header>
  );
}

/** The lawn behind a friend's or a group's picture. */
export function PhotoScene({ children }: { children: ReactNode }) {
  const t = Math.floor(useMinute() / 10) * 10;
  const art = useMemo(() => `<g transform="translate(0 -40)">${lawnArt(t, false)}</g>`, [t]);
  return (
    <div className="cp-scene" style={{ ...skyVars(t), minHeight: "calc(var(--sat) + 290px)" }}>
      <Art html={art} h={H_LAWN - 40} />
      <div className="relative flex justify-center pt-[calc(var(--sat)+92px)] pb-14">{children}</div>
    </div>
  );
}
