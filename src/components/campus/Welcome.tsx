"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useScrolled } from "@/components/PageHeader";
import { Avatar, cx } from "@/components/ui";
import { H_GATE, H_HALL, H_LAWN, gateArt, hallArt, lawnArt, lookFrom, personArt } from "./art";
import { Art, skyVars, useMinute } from "./Scene";
import { LENSES } from "@/lib/campus/camera";
import { isNativeApp } from "@/lib/native";
import type { Pic } from "@/lib/campus/dayoff";
import { CampusView, Classroom, Pic3D } from "./View";

const ME = lookFrom();

/** Everything there is, on the very first screen. */
const ALL: [Pic, string][] = [
  ["ring", "Attendance"],
  ["book", "Classes"],
  ["pass", "Mess QR"],
  ["thali", "Mess menu"],
  ["door", "Outpass"],
  ["map", "Campus map"],
  ["camera", "Snaps"],
  ["chat", "Chats"],
  ["todo", "LMS tasks"],
];
const ON_MAP: [string, number, number][] = [
  ["Ananya", 33, 34],
  ["Kabir", 55, 58],
  ["Riya", 74, 36],
];
/** A picture made for its screen: as large as it fits. */
const Full = ({ src, w, h, className }: { src: string; w: number; h: number; className: string }) => (
  // eslint-disable-next-line @next/next/no-img-element -- local and already its final size
  <img src={src} alt="" width={w} height={h} decoding="async" draggable={false} className={cx("absolute max-w-none", className)} />
);

/** What DockIn does, shown with its own pictures. Swipe or tap; Skip goes straight to signing in. */
export function CampusIntro({ onDone }: { onDone: () => void }) {
  const t = Math.floor(useMinute() / 10) * 10;
  const [i, setI] = useState(0);
  const from = useRef<{ x: number; y: number } | null>(null);
  // What a web app on an iPhone cannot do is not promised there.
  const app = isNativeApp();
  const slides: { title: string; line: string; tint: string; stage: ReactNode; has?: string[] }[] = [
    { title: "Your whole college day in one app", line: "Made for Bennett. Everything below is inside.", tint: "", stage: null },
    {
      title: "Know how many classes you can miss",
      line: "Worked out from your own MyCamu, for every subject.",
      tint: "#2f7fc1",
      stage: (
        <div className="absolute inset-x-0 bottom-0">
          <div className="mx-6 mb-6 flex items-center gap-4 rounded-[28px] bg-white py-3 pr-5 pl-3 text-[#15171c]">
            <Pic3D pic="ring" size={84} />
            <p className="leading-tight">
              <b className="block text-[26px] tracking-[-0.03em]">80% overall</b>
              <span className="text-[15.5px] font-semibold text-[#1f7a54]">26 classes you can still skip</span>
            </p>
          </div>
          <Classroom
            full
            left={
              <>
                <small>DBMS, 84%</small>
                <b>4 skips left</b>
                <small>Target 75%</small>
              </>
            }
            right={
              <>
                <small>Next, 11:25 am</small>
                <b>P Block 204</b>
                <small>in 10 minutes</small>
              </>
            }
          />
        </div>
      ),
      has: ["Every semester", "Subject history", "Trip planner", ...(app ? ["Class reminders"] : []), "Timetable"],
    },
    { title: "Mess and outpass without the hassle", line: "Show your mess QR in one tap. Ask for an outpass and see when it is approved.", tint: "#ffd36b", stage: <Full src="/cp-w-mess.webp" w={900} h={900} className="inset-x-0 bottom-0 mx-auto h-auto max-h-[92%] w-[96%] object-contain" />, has: ["Today's menu", "Mess QR", "Day out and home pass", "Live status", "Gate pass"] },
    {
      title: "The whole campus on a map",
      line: "Find any block, hostel or court, and the friends who are there.",
      tint: "#7cbf5b",
      stage: (
        <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: "url(/campus-map.webp)" }}>
          {ON_MAP.map(([name, x, y]) => (
            <span key={name} className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-[3.5px] border-white shadow-lg" style={{ left: `${x}%`, top: `${y}%` }}>
              <Avatar name={name} size={54} />
            </span>
          ))}
        </div>
      ),
      has: ["Friends on campus", "Live location, only if you want", "Every block and hostel"],
    },
    {
      title: "Snaps that open once",
      line: "Lenses, filters, drawing and stickers, then gone. Or keep it on your story for a day.",
      tint: "#ffb52e",
      stage: (
        <>
          <div className="absolute top-[calc(var(--sat)+4.6rem)] flex w-[340px] flex-wrap justify-center gap-2">
            {LENSES.map((l) => (
              <span key={l} className="grid size-14 place-items-center rounded-full bg-white/70">
                {/* eslint-disable-next-line @next/next/no-img-element -- a small local picture */}
                <img src={`/cp-t-${l}.webp`} alt="" width={42} height={42} draggable={false} />
              </span>
            ))}
          </div>
          <Full src="/cp-crew.webp" w={945} h={700} className="bottom-0 left-1/2 h-auto max-h-[64%] w-[112%] -translate-x-1/2 object-contain object-bottom" />
        </>
      ),
      has: ["10 lenses", "Filters", "Stories", "Streaks", "Stickers"],
    },
    { title: "Friends, tasks and reminders together", line: "Chat and share files, see who is free, and never miss an LMS deadline.", tint: "#bfe3dc", stage: <Full src="/cp-w-friends.webp" w={900} h={900} className="inset-x-0 bottom-0 mx-auto h-auto max-h-[92%] w-[96%] object-contain" />, has: ["Groups and polls", "Who is free now", "LMS tasks", "Compare attendance", ...(app ? ["Home screen widgets"] : [])] },
  ];
  const go = (n: number) => (n >= slides.length ? onDone() : setI(Math.max(0, n)));
  return (
    <div
      className="cd-intro cp-font fixed inset-0 z-50 flex touch-pan-y flex-col overflow-hidden bg-bg text-text"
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
          <section key={s.title} aria-hidden={n !== i} className={cx("absolute inset-0 flex flex-col transition-[opacity,transform] duration-300", n === i ? "opacity-100" : cx("pointer-events-none opacity-0", n < i ? "-translate-x-6" : "translate-x-6"))}>
            {/* The one after this is drawn too, so that it is there when it is swiped to. */}
            {n > i + 1 ? null : n === 0 ? (
              <>
                <div className="relative min-h-0 flex-1 overflow-hidden" style={skyVars(t)}>
                  <CampusView t={t} />
                  <p className="relative z-[2] px-6 pt-[calc(var(--sat)+1.4rem)] text-[21px] font-bold">DockIn</p>
                </div>
                <div className="cd-introsay cp-sheet relative z-[2] px-6 pt-6">
                  <h1 className="text-[32px] leading-[1.04] font-bold tracking-[-0.04em]">{s.title}</h1>
                  <p className="mt-2 text-[16px] text-muted">{s.line}</p>
                  <ul className="mt-4 grid grid-cols-3 gap-2">
                    {ALL.map(([pic, name]) => (
                      <li key={name} className="flex flex-col items-center rounded-[20px] bg-card pt-2 pb-2.5 text-center text-[13.5px] font-bold">
                        <Pic3D pic={pic} size={50} className="mb-1" />
                        {name}
                      </li>
                    ))}
                  </ul>
                </div>
              </>
            ) : (
              <>
                <div className="relative grid min-h-0 flex-1 place-items-center overflow-hidden pt-[var(--sat)]" style={{ background: s.tint }}>
                  {s.stage}
                </div>
                <div className="cd-introsay px-6 pt-6">
                  <h1 className="text-[32px] leading-[1.04] font-bold tracking-[-0.04em]">{s.title}</h1>
                  <p className="mt-2.5 text-[16.5px] leading-snug text-muted">{s.line}</p>
                  <ul className="mt-4 flex min-h-[88px] flex-wrap content-start gap-2">
                    {s.has!.map((x) => (
                      <li key={x} className="rounded-full bg-card px-4 py-2 text-[14.5px] font-bold">
                        {x}
                      </li>
                    ))}
                  </ul>
                </div>
              </>
            )}
          </section>
        ))}
        {i < slides.length - 1 && (
          <button type="button" onClick={onDone} className="absolute top-[calc(var(--sat)+0.9rem)] right-5 z-[3] h-11 rounded-full bg-white px-5 lg:bg-card lg:text-text text-[15px] font-bold text-[#15171c]">
            Skip
          </button>
        )}
      </div>
      <div className="cd-introkeys mx-auto w-full max-w-md px-6 pt-4 pb-[max(1.25rem,calc(var(--sab)+0.75rem))]">
        <div className="mb-3.5 flex justify-center gap-2" aria-label={`${i + 1} of ${slides.length}`}>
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
            {i === 0 ? "See what it does" : i === slides.length - 1 ? "Let's go" : "Next"} <ArrowRight size={20} />
          </button>
        </div>
      </div>
    </div>
  );
}

const at = (art: string, x: number, y: number, z: number) => `<g transform="translate(${x} ${y}) scale(${z})">${art}</g>`;

export type Place = "gate" | "lawn" | "hall";

/** The top of the sign-in, name and setup screens. */
export function CampusBand({ step, of, onBack, title, sub, place }: { step?: number; of?: number; onBack?: () => void; title: ReactNode; sub?: ReactNode; place: Place }) {
  const t = Math.floor(useMinute() / 10) * 10;
  const [art, h] = useMemo<[string, number]>(() => {
    if (place === "gate") return [gateArt(t, false, ME), H_GATE];
    if (place === "hall") return [hallArt(t, ["#e2603c", "#2f7fc1", "#2c8a63", "#d9415d"].map((color, n) => ({ color, open: n < (step ?? 0), past: false })), personArt(ME, "stand"), Math.min(3, step ?? 0)), H_HALL];
    return [`<g transform="translate(0 -96)">${lawnArt(t, false)}${at(personArt(ME, "wave"), 150, 290, 1.1)}</g>`, H_LAWN - 96];
  }, [place, t, step]);
  const past = useScrolled(56);
  return (
    <>
    <div className="sticky top-0 z-30 h-0">
      <div aria-hidden={!past} className={cx("cp-bar", past && "cp-bar-on")}>
        {onBack && (
          <button type="button" onClick={onBack} aria-label="Back" tabIndex={past ? 0 : -1} className="cp-round -ml-2">
            <ArrowLeft size={20} />
          </button>
        )}
        <p className="min-w-0 flex-1 truncate text-[18px] font-bold">{title}</p>
        {of ? <span className="text-[14px] font-bold text-muted tnum">{Math.min(of, step ?? 0)} of {of}</span> : null}
      </div>
    </div>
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
    </>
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
