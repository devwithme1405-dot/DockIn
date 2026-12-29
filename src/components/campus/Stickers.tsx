"use client";

import { useMemo } from "react";
import type { ViewSession } from "@/lib/college";
import { weekdayOf } from "@/lib/dates";
import { stickerFor } from "@/lib/campus/day";
import { STICKER_NAME, stickerArt } from "./art";

function byDay(sessions: ViewSession[]): Map<string, string[]> {
  const m = new Map<string, string[]>();
  for (const s of sessions) {
    const l = m.get(s.date);
    if (l) l.push(s.status);
    else m.set(s.date, [s.status]);
  }
  return m;
}

const Sticker = ({ i }: { i: number }) => <svg viewBox="-4 -4 72 72" aria-hidden dangerouslySetInnerHTML={{ __html: stickerArt(i) }} />;

/** Every sticker won this semester, counted by kind. */
export function StickerBook({ sessions, today, since }: { sessions: ViewSession[]; today: string; since: string }) {
  const won = useMemo(() => {
    const n = [0, 0, 0, 0, 0, 0];
    for (const [date, list] of byDay(sessions)) {
      if (date < since) continue;
      const wd = weekdayOf(date);
      if (wd > 0 && stickerFor(date, today, list) === "won") n[wd - 1]++;
    }
    return n;
  }, [sessions, today, since]);
  const total = won.reduce((a, b) => a + b, 0);
  return (
    <section aria-label="Sticker book">
      <p className="text-[17px] font-bold">{total ? `${total} ${total === 1 ? "sticker" : "stickers"} this semester` : "No stickers yet"}</p>
      <p className="text-[14px] text-muted">One for every day you are at all your classes.</p>
      <ul className="mt-2 grid grid-cols-6 gap-1">
        {won.map((n, i) => (
          <li key={i} className="cp-stick text-center text-[13px] font-semibold text-muted" data-s={n ? "won" : "later"} aria-label={`${STICKER_NAME[i]}: ${n}`}>
            <Sticker i={i} />
            {n}
          </li>
        ))}
      </ul>
    </section>
  );
}
