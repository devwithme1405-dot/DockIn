"use client";

import { useMemo } from "react";
import type { ViewSession } from "@/lib/college";
import { addDays, WEEKDAYS_SHORT, weekdayOf } from "@/lib/dates";
import { stickerFor, type StickerState } from "@/lib/campus/day";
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

/** This week's shelf: be at every class of a day and that day's sticker is yours. */
export function WeekStickers({ sessions, today }: { sessions: ViewSession[]; today: string }) {
  const week = useMemo(() => {
    const wd = weekdayOf(today);
    const mon = addDays(today, wd === 0 ? -6 : 1 - wd);
    const days = byDay(sessions);
    const out = Array.from({ length: 6 }, (_, i) => {
      const date = addDays(mon, i);
      const list = days.get(date) ?? [];
      return { i, date, n: list.filter((s) => s !== "cancelled" && s !== "holiday").length, marked: list.filter((s) => s === "present").length, state: stickerFor(date, today, list) as StickerState };
    });
    // Saturday only when there are classes on it.
    return out[5].n ? out : out.slice(0, 5);
  }, [sessions, today]);

  if (week.every((d) => d.state === "none" || (d.state === "later" && !d.n))) return null;
  const now = week.find((d) => d.date === today);
  const name = now ? STICKER_NAME[now.i] : "";
  const left = now ? now.n - now.marked : 0;
  const line = !now || now.state === "none"
    ? `${week.filter((d) => d.state === "won").length} stickers this week`
    : now.state === "won"
      ? `You won the ${name}`
      : now.state === "missed"
        ? "Missed one today. Tomorrow is a new sticker"
        : `Attend ${now.marked ? `${left} more` : now.n === 1 ? "today's class" : `all ${now.n}`} ${now.n === 1 && !now.marked ? "" : "today "}to win the ${name}`.replace("  ", " ");

  return (
    <section aria-label="Stickers" className="px-5">
      <h2 className="text-[20px] leading-tight font-bold tracking-[-0.02em]">{line}</h2>
      <ul className="mt-3 grid gap-1" style={{ gridTemplateColumns: `repeat(${week.length}, minmax(0, 1fr))` }}>
        {week.map((d) => (
          <li key={d.date} className="cp-stick text-center text-[13px] font-semibold text-muted" data-s={d.state} data-new={d.date === today || undefined}>
            <Sticker i={d.i} />
            {WEEKDAYS_SHORT[weekdayOf(d.date)]}
          </li>
        ))}
      </ul>
    </section>
  );
}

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
