"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Pause, Play, X } from "lucide-react";
import { cx } from "@/components/ui";
import { useBackClose } from "@/lib/backClose";
import type { CampusMap as Engine } from "@/lib/campus/map/engine";
import { mx, mz, placeById } from "@/lib/campus/map/places";
import { TOUR, walk, wayLength } from "@/lib/campus/map/tour";
import { lookFrom, personArt } from "./art";

/** The one who shows the campus: orange hoodie, school bag. */
export const GUIDE = lookFrom({ hair: 1, skin: 1, shirt: 0 });
/** Time to read what is said, before walking on. */
const READ = 6500;

/**
 * A walk round the campus with a guide: they go on foot from stop to stop, the
 * camera goes with them, and at each stop they say what is there. Touching the
 * map stops the walk, so one can look around; Play goes on.
 */
export function MapTour({ engine, world, onPick, onClose }: { engine: Engine; world: HTMLElement; onPick: (id: string | null) => void; onClose: () => void }) {
  useBackClose(true, onClose);
  const [n, setN] = useState(0);
  const [there, setThere] = useState(false);
  const [play, setPlay] = useState(true);
  const still = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const stop = TOUR[n];
  const last = n === TOUR.length - 1;
  // Walked so far on this leg, in seconds, so a pause goes on from where it was.
  const gone = useRef(0);

  const to = useCallback((i: number) => {
    gone.current = 0;
    setThere(false);
    setN(i);
    setPlay(true);
  }, []);

  useEffect(() => {
    onPick(there ? stop.look : null);
  }, [there, stop, onPick]);

  // ---------- on foot ----------
  useEffect(() => {
    const before = n ? TOUR[n - 1].way : null;
    const way = before ? [before[before.length - 1], ...stop.way] : stop.way;
    const look = placeById.get(stop.look)!;
    const arrive = () => {
      const [x, y] = way[way.length - 1];
      const [dx, dy] = [look.at[0] - x, look.at[1] - y];
      const l = Math.hypot(dx, dy) || 1;
      engine.setGuide({ x: mx(x), z: mz(y), c: dx / l, s: dy / l });
      // Behind the guide's shoulder, the place filling the rest of the picture.
      const k = Math.min(0.62, 60 / l);
      engine.go(x + dx * k, y + dy * k, stop.from ?? 240, stop.yaw ?? Math.atan2(dy, dx), 0.6);
    };
    if (there) {
      if (play) arrive();
      return;
    }
    if (still) {
      const id = window.setTimeout(() => setThere(true));
      return () => window.clearTimeout(id);
    }
    if (!play) return;
    const secs = Math.min(8, Math.max(2.2, wayLength(way) / 46));
    const speed = wayLength(way) / secs;
    let was = performance.now();
    let raf = 0;
    let yaw = engine.guideFaces;
    const step = (now: number) => {
      const dt = Math.min(0.1, (now - was) / 1000);
      was = now;
      gone.current += dt;
      const g = walk(way, gone.current, speed);
      // A little sway, step by step.
      const sway = Math.sin(gone.current * 11) * 0.13;
      const face = Math.atan2(g.s, g.c);
      engine.setGuide({ x: g.x, z: g.z, c: Math.cos(face + sway), s: Math.sin(face + sway) });
      // The camera turns more slowly than the feet do.
      const turn = ((face - yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      yaw += turn * (1 - Math.exp(-dt * 1.7));
      engine.follow(g.x + Math.cos(yaw) * 26, g.z + Math.sin(yaw) * 26, 205, yaw, 0.62);
      if (g.there) return setThere(true);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [n, there, play, stop, engine, still]);

  // ---------- and on to the next, unless told to wait ----------
  useEffect(() => {
    if (!there || !play || last) return;
    const id = window.setTimeout(() => to(n + 1), READ);
    return () => window.clearTimeout(id);
  }, [there, play, last, n, to]);

  useEffect(() => {
    const hold = () => setPlay(false);
    world.addEventListener("pointerdown", hold);
    world.addEventListener("wheel", hold, { passive: true });
    return () => {
      world.removeEventListener("pointerdown", hold);
      world.removeEventListener("wheel", hold);
    };
  }, [world]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" && !last) to(n + 1);
      else if (e.key === "ArrowLeft" && n) to(n - 1);
      else if (e.key === "Escape") onClose();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [n, last, to, onClose]);
  useEffect(
    () => () => {
      engine.setGuide(null);
      onPick(null);
    },
    [engine, onPick],
  );

  const walking = !there && play && !still;
  const art = useMemo(() => personArt(GUIDE, walking ? "walk" : "wave"), [walking]);
  return (
    <section className={cx("cm-tour", walking && "cm-walking")} aria-label="Campus tour">
      <svg className="cm-kid" viewBox="-34 -104 68 108" aria-hidden dangerouslySetInnerHTML={{ __html: art }} />
      <div className="cm-says">
        <div aria-live="polite">
          <h2>{stop.title}</h2>
          <p>{stop.say}</p>
        </div>
        <div className="cm-steps" aria-hidden>
          {TOUR.map((s, i) => (
            <i key={s.title} className={cx(i <= n && "on")} />
          ))}
        </div>
        <div className="cm-tourkeys">
          <button type="button" className="cm-x" onClick={onClose} aria-label="End the tour">
            <X size={20} strokeWidth={2.4} />
          </button>
          <button type="button" className="cm-x" onClick={() => to(n - 1)} disabled={!n} aria-label="The stop before">
            <ArrowLeft size={20} strokeWidth={2.4} />
          </button>
          <button type="button" className="cm-x" onClick={() => setPlay((p) => !p)} aria-label={play ? "Pause" : "Play"}>
            {play ? <Pause size={19} fill="currentColor" /> : <Play size={19} fill="currentColor" />}
          </button>
          <button type="button" className="cm-act cm-main inline-flex items-center justify-center gap-2" onClick={() => (last ? onClose() : to(n + 1))}>
            {last ? "Look around" : "Next"} <ArrowRight size={19} strokeWidth={2.4} />
          </button>
        </div>
      </div>
    </section>
  );
}
