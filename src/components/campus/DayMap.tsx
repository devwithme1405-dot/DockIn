"use client";

import { memo, useMemo } from "react";
import { Check, X } from "lucide-react";
import { mapHeight, pathFor, pointAt, stopAt, walk, type Stop } from "@/lib/campus/day";
import { skyAt } from "@/lib/campus/sky";
import { cx } from "@/components/ui";
import { mapArt, personArt, type Look } from "./art";
import { Art } from "./Scene";

/**
 * Today as a walk across campus. The ground is one drawing; the stops are real
 * buttons on top of it; you are a third layer, so moving you redraws only you.
 */
export const DayMap = memo(function DayMap({ stops, t, look, onStop }: { stops: Stop[]; t: number; look: Look; onStop: (s: Stop) => void }) {
  const h = mapHeight(stops.length) + 34;
  const at = walk(stops, t);
  const [x, y] = pointAt(at.d);
  // The ground changes with the light, not the minute: a step of ten is unseen.
  const light = Math.floor(t / 10) * 10;
  const walked = Math.round(at.d / 3) * 3;
  const ground = useMemo(
    () =>
      mapArt({
        sky: skyAt(light),
        height: h,
        path: pathFor(stops.length),
        walked,
        start: at.d > 10,
        stops: stops.map((s, i) => {
          const [px, py] = pointAt(stopAt(i));
          return { kind: s.kind, x: px, y: py };
        }),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `at.d > 10` follows `walked`
    [light, h, stops, walked],
  );
  const me = useMemo(() => personArt(look, "walk"), [look]);
  return (
    <section aria-label="Your day" className="relative">
      <Art html={ground} h={h} fit />
      {stops.map((s, i) => {
        const [px, py] = pointAt(stopAt(i));
        return (
          <button
            key={s.id}
            type="button"
            onClick={() => onStop(s)}
            className={cx("cp-stop", i === at.next && "cp-stop-on")}
            style={{ left: `${(px / 390) * 100}%`, top: `${((py + 8) / h) * 100}%` }}
            aria-label={`${s.label}, ${s.sub}${s.status === "present" ? ", present" : s.status === "absent" ? ", absent" : ""}`}
          >
            <span>
              <b>{s.label}</b>
              <small>{s.sub}</small>
            </span>
            {s.status === "present" && (
              <i className="cp-mark bg-[#1f7a54]" aria-hidden>
                <Check size={12} strokeWidth={3.5} />
              </i>
            )}
            {s.status === "absent" && (
              <i className="cp-mark bg-[#c93a2c]" aria-hidden>
                <X size={12} strokeWidth={3.5} />
              </i>
            )}
          </button>
        );
      })}
      <div className="cp-walker" style={{ left: `${(x / 390) * 100}%`, top: `${((y + 7) / h) * 100}%` }} aria-hidden>
        <svg viewBox="-28 -98 56 102" dangerouslySetInnerHTML={{ __html: me }} />
      </div>
    </section>
  );
});
