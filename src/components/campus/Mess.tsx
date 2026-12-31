"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Pencil, ScanLine } from "lucide-react";
import { Bone } from "@/components/Skeleton";
import { cx } from "@/components/ui";
import { clock, span } from "@/lib/campus/day";
import { SHOW_PASS, passRequested } from "@/lib/messPass";
import { H_MESS, dishArt, messArt } from "./art";
import { H2 } from "./bits";
import { PassQr, PassSheet } from "./MessPass";
import { Art, SceneBar, useMinute } from "./Scene";

export interface MessMeal {
  name: string;
  /** Minutes since midnight; null when the college gave no timing. */
  window: [number, number] | null;
  time: string;
  dishes: string[];
}

const Dish = ({ name }: { name: string }) => <svg viewBox="0 0 64 64" aria-hidden dangerouslySetInnerHTML={{ __html: dishArt(name) }} />;

/** The counter: your pass first, because that is what you open this for; then the plate. */
export function CampusMess({
  meals,
  facility,
  loading,
  hasQr,
  svg,
  ownQr,
  manual,
  top,
  onQr,
  onMenu,
}: {
  meals: MessMeal[];
  facility?: string;
  loading: boolean;
  hasQr: boolean;
  svg: string;
  /** The pass was pasted in by hand, so it can be changed. */
  ownQr: boolean;
  /** The menu is typed by hand. */
  manual: boolean;
  top: ReactNode;
  onQr: () => void;
  onMenu: () => void;
}) {
  const t = useMinute();
  const [big, setBig] = useState(false);
  // Asked for from somewhere else: up it comes.
  useEffect(() => {
    const go = () => {
      if (hasQr && window.location.pathname === "/cafeteria" && passRequested()) window.setTimeout(() => setBig(true));
    };
    go();
    window.addEventListener(SHOW_PASS, go, true);
    return () => window.removeEventListener(SHOW_PASS, go, true);
  }, [hasQr]);
  const scene = useMemo(() => messArt(), []);
  const timed = meals.filter((m) => m.window);
  const on = timed.find((m) => t >= m.window![0] && t < m.window![1]);
  const next = timed.filter((m) => m.window![0] > t).sort((a, b) => a.window![0] - b.window![0])[0];
  // The tray holds what is served now, else what is next, else today's first.
  const tray = on ?? next ?? meals.find((m) => m.dishes.length) ?? null;
  const rest = meals.filter((m) => m !== tray);
  const head = on ? on.name : next ? next.name : meals.length ? "Mess is shut" : "Mess";
  const sub = on ? `Till ${clock(on.window![1], true)}, ${span(on.window![1] - t)} left` : next ? `At ${clock(next.window![0], true)}, in ${span(next.window![0] - t)}` : meals.length ? "Opens again in the morning" : "Your pass is right below";

  return (
    <div className="cd-page cd-mess">
      <SceneBar path="/cafeteria" title="Mess" after={150} />
      <header className="cp-scene" style={{ background: "var(--sc-mess)", color: "var(--text)" }}>
        <Art html={scene} h={H_MESS} />
        <div className="relative flex items-start gap-3 px-5 pt-[calc(var(--sat)+0.7rem)] pb-[44%]">
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold">{on ? "Serving now" : next ? "Up next" : meals.length ? "Mess" : "Cafeteria"}</p>
            <h1 className="cp-say">{head}</h1>
            <p className="mt-1 text-[16px] font-medium">{sub}</p>
          </div>
          {manual && (
            <button type="button" className="cp-round" onClick={onMenu} aria-label="Edit the mess menu">
              <Pencil size={18} />
            </button>
          )}
        </div>
      </header>

      <div className="cp-sheet space-y-7 pb-4">
        {top}
        <section id="mess-pass" aria-label="Mess pass" className="scroll-mt-[calc(var(--sat)+4.5rem)] px-5">
          {hasQr ? (
            <div className="flex items-center gap-4 rounded-[28px] bg-[#0f4d49] p-4 text-white">
              <button type="button" onClick={() => setBig(true)} aria-label="Show the mess pass bigger" className="shrink-0 active:scale-[0.97]">
                {svg ? <PassQr svg={svg} className="size-[124px] rounded-2xl p-2" /> : <span className="block size-[124px] rounded-2xl bg-white/20" />}
              </button>
              <div className="min-w-0 flex-1">
                <p className="text-[19px] font-bold">Mess pass</p>
                <p className="mt-0.5 text-[14.5px] text-[#c5dedb]">Show it at the counter</p>
                <button type="button" onClick={() => setBig(true)} className="mt-3 h-10 rounded-full bg-white px-5 text-[14.5px] font-bold text-[#0f4d49]">
                  Open
                </button>
                {ownQr && (
                  <button type="button" onClick={onQr} className="ml-1 h-10 rounded-full px-3 text-[14px] font-bold">
                    Change
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-[28px] bg-mess-soft px-5 py-6 text-center">
              <ScanLine size={30} className="mx-auto text-mess" />
              <p className="mt-2 text-[18px] font-bold">No pass yet</p>
              <p className="mt-1 text-[15px] text-muted">Link MyCamu in Profile and your pass shows up here by itself.</p>
              <button type="button" onClick={onQr} className="mt-4 h-11 rounded-full bg-bg px-5 text-[15px] font-bold">
                Paste it yourself
              </button>
            </div>
          )}
        </section>

        {loading ? (
          <section role="status" aria-label="Loading the menu" className="space-y-3 px-5">
            <Bone className="h-7 w-1/2" />
            <Bone className="h-48 w-full rounded-[28px]" />
          </section>
        ) : tray ? (
          <>
            <section aria-label={tray.name} className="cd-panel">
              <H2 right={<span className="shrink-0 text-[14.5px] text-muted tnum">{tray.time}</span>}>{tray === on ? `${tray.name}, on the plate now` : `${tray.name} today`}</H2>
              {facility && <p className="px-5 text-[14px] text-muted">{facility}</p>}
              {tray.dishes.length ? (
                <ul className="cp-tray mx-5 mt-3">
                  {tray.dishes.map((d, i) => (
                    <li key={`${d}${i}`}>
                      <Dish name={d} />
                      <span>{d}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mx-5 mt-3 rounded-3xl bg-card px-5 py-5 text-[15px] text-muted">Not up yet. Look again closer to the meal.</p>
              )}
            </section>
            {rest.length > 0 && (
              <section aria-label="Other meals" className="cd-panel">
                <H2>Rest of the day</H2>
                <ul className="mt-1 px-5">
                  {rest.map((m, i) => (
                    <li key={`${m.name}${i}`} className={cx("ruled-row flex gap-3 py-3.5", m.window && m.window[1] <= t && "text-muted")}>
                      <span className="size-12 shrink-0">
                        <Dish name={m.dishes[0] ?? m.name} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <b className="text-[16.5px]">{m.name}</b>
                          <span className="shrink-0 text-[14px] text-muted tnum">{m.window && m.window[1] <= t ? "over" : m.time}</span>
                        </span>
                        <span className="mt-0.5 block text-[14.5px] leading-snug">{m.dishes.join(", ") || "Not up yet"}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        ) : (
          <div className="px-5">
            <button type="button" onClick={onMenu} className="btn-paper h-12 w-full rounded-full text-[15px]">
              Add the week&rsquo;s menu once
            </button>
          </div>
        )}
      </div>
      <PassSheet open={big} onClose={() => setBig(false)} svg={svg} />
    </div>
  );
}
