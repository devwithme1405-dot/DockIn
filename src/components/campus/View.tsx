"use client";

import { memo, useState, type ReactNode } from "react";
import type { Pic } from "@/lib/campus/dayoff";
import { moodAt } from "@/lib/campus/season";
import { skyAt } from "@/lib/campus/sky";
import { cx } from "@/components/ui";
import { useSeason } from "./Season";

/** Sun by day, moon and stars by night: where they stand at this minute, in a 390 wide sky. */
function Sky({ t }: { t: number }) {
  const s = skyAt(t);
  const night = moodAt(t) === "night";
  if (night) {
    const p = ((t < 720 ? t + 1440 : t) - 1175) / 620;
    return (
      <svg aria-hidden viewBox="0 0 390 190" className="cp-sun">
        <g fill="#fff">
          {[[38, 92, 1.2], [92, 40, 1], [150, 104, 1.3], [206, 30, 1.1], [250, 88, 1], [322, 118, 1.3], [366, 66, 1], [286, 24, 1.2], [118, 128, 1], [18, 132, 0.9]].map(([x, y, r], i) => (
            <circle key={i} cx={x} cy={y} r={r} opacity={0.55 + (i % 3) * 0.2} />
          ))}
        </g>
        <g transform={`translate(${352 - p * 12} ${150 - Math.sin(p * 3.1) * 10})`}>
          <circle r="17" fill="#fdf3d2" />
          <circle cx="7" cy="-5" r="15" fill={s.top} />
        </g>
      </svg>
    );
  }
  const p = Math.max(0, Math.min(1, (t - 370) / 760));
  return (
    <svg aria-hidden viewBox="0 0 390 190" className="cp-sun">
      <g transform={`translate(${334 + p * 16} ${152 - Math.sin(p * Math.PI) * 14})`}>
        <circle r="34" fill="#fff" opacity=".16" />
        <circle r="26" fill="#fff" opacity=".2" />
        <circle r="18" fill="#fff3c4" />
      </g>
    </svg>
  );
}

/**
 * The campus itself, as a picture: Zero Point and A Block from our own 3D map,
 * in the light of the hour, with snow and strings of lights at New Year. One small
 * file for the minute it is; the sky behind it is the page's.
 */
export const CampusView = memo(function CampusView({ t }: { t: number }) {
  const season = useSeason();
  const m = moodAt(t);
  const src = `/cp-home-${m}${season === "newyear" ? "-snow" : ""}.webp`;
  const [up, setUp] = useState("");
  return (
    <>
      <Sky t={t} />
      {/* eslint-disable-next-line @next/next/no-img-element -- already the right size, and it must come from the copy inside the APK */}
      <img key={src} src={src} alt="" width={1080} height={648} decoding="async" fetchPriority="high" className={cx("cp-view", up === src && "cp-view-in")} onLoad={() => setUp(src)} ref={(el) => void (el?.complete && el.naturalWidth && up !== src && setUp(src))} />
    </>
  );
});

/** One of the small 3D things. */
export function Pic3D({ pic, size = 72, className }: { pic: Pic; size?: number; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- see above
  return <img src={`/cp-i-${pic}.webp`} alt="" width={size} height={size} loading="lazy" decoding="async" className={cx("shrink-0 select-none", className)} draggable={false} />;
}

/** A lecture hall with two screens. What the page has to say is written on them. Full while a class is on, empty otherwise. */
export function Classroom({ full, left, right }: { full: boolean; left: ReactNode; right: ReactNode }) {
  return (
    <div className="cp-hall">
      {/* eslint-disable-next-line @next/next/no-img-element -- see above */}
      <img src={`/cp-room-${full ? "full" : "empty"}.webp`} alt="" width={1080} height={783} decoding="async" fetchPriority="high" />
      <div className="cp-screen cp-screen-l">{left}</div>
      <div className="cp-screen cp-screen-r">{right}</div>
    </div>
  );
}
