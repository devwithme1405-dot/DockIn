"use client";

import type { CSSProperties } from "react";
import { BarChart3, Coffee, ListChecks, Plane } from "lucide-react";
import { Avatar, cx } from "@/components/ui";
import { type FriendStatsData, pct } from "@/lib/friendStats";

export type Person = { id: string; name: string; avatar?: string; me: boolean; s: FriendStatsData | null };
export type Tab = "attendance" | "tasks" | "trip" | "free";

export const fmtPct = (p: number | null) => (p === null ? "–" : `${Math.round(p * 10) / 10}%`.replace(".0%", "%"));
export function tone(p: number | null, target: number): "safe" | "warn" | "danger" | "none" {
  if (p === null) return "none";
  if (p < target) return "danger";
  if (p < target + 3) return "warn";
  return "safe";
}
export const TONE_TEXT = { safe: "text-safe", warn: "text-warn", danger: "text-danger", none: "text-muted" };
export const TONE_BAR = { safe: "bg-safe", warn: "bg-warn", danger: "bg-danger", none: "bg-muted/40" };

const INTRO: Record<Tab, { title: string; line: string; tint: string; Icon: typeof BarChart3 }> = {
  attendance: { title: "Who's ahead?", line: "Everyone's attendance side by side — overall and in every subject.", tint: "#2f74d8", Icon: BarChart3 },
  tasks: { title: "Who's done the work?", line: "Shared assignments ticked off, and how much each of you still has left.", tint: "#de5137", Icon: ListChecks },
  trip: { title: "Planning a trip?", line: "Pick the days — see what missing those classes does to everyone's attendance.", tint: "#1f9a5f", Icon: Plane },
  free: { title: "Who's free right now?", line: "Who's in class, who isn't, and when you're all free together today.", tint: "#e5951a", Icon: Coffee },
};

export function TabIntro({ tab }: { tab: Tab }) {
  const { title, line, tint, Icon } = INTRO[tab];
  return (
    <div key={tab} className="anim-pop mb-3 flex items-center gap-3 px-1">
      <span className="grid size-11 shrink-0 place-items-center rounded-2xl text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.35),0_3px_0_rgb(0_0_0/0.12)]" style={{ background: tint }}>
        <Icon size={21} />
      </span>
      <span className="min-w-0">
        <span className="block text-[17px] leading-tight font-extrabold">{title}</span>
        <span className="block text-[12.5px] leading-snug text-muted">{line}</span>
      </span>
    </div>
  );
}

/** The top three on a podium: gold in the middle, silver left, bronze right. */
export function Podium({ people, target }: { people: Person[]; target: number }) {
  const top = people.slice(0, 3);
  const order = top.length === 3 ? [top[1], top[0], top[2]] : top.length === 2 ? [top[1], top[0]] : top;
  const place = (p: Person) => top.indexOf(p);
  const H = [96, 72, 56];
  const C = ["linear-gradient(180deg,#f8d36b,#e0a623)", "linear-gradient(180deg,#e4e8ee,#b9c0ca)", "linear-gradient(180deg,#eebf91,#c98552)"];
  return (
    <div className="account-card mb-4 flex items-end justify-center gap-3 rounded-3xl px-3 pt-4">
      {order.map((p) => {
        const n = place(p);
        const a = p.s!.attendance!;
        const v = pct(a.present, a.total);
        return (
          <div key={p.id} className="anim-pop flex w-[30%] max-w-[7.5rem] flex-col items-center" style={{ "--d": `${(2 - n) * 90}ms` } as CSSProperties}>
            <div className="relative">
              <Avatar name={p.name} avatar={p.avatar} size={n === 0 ? 54 : 44} />
              {n === 0 && <span className="absolute -top-3 left-1/2 -translate-x-1/2 text-[18px]">👑</span>}
            </div>
            <p className="mt-1 w-full truncate text-center text-[13px] font-extrabold">{p.me ? "You" : p.name.split(" ")[0]}</p>
            <p className={cx("text-[15px] font-extrabold tabular-nums", TONE_TEXT[tone(v, p.s!.target ?? target)])}>{fmtPct(v)}</p>
            <div className="podium-rise mt-1.5 grid w-full place-items-center rounded-t-2xl text-[22px] font-extrabold text-white/90 [text-shadow:0_1px_2px_rgb(0_0_0/0.25)]" style={{ height: H[n], background: C[n] }}>
              {n + 1}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={cx("relative h-7 w-12 shrink-0 rounded-full transition-colors", on ? "bg-[#d9772b]" : "bg-surface-2 ring-1 ring-card-edge")}
    >
      <span className={cx("absolute top-1 size-5 rounded-full bg-white shadow transition-[left]", on ? "left-6" : "left-1")} />
    </button>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="account-card rounded-3xl px-5 py-7 text-center text-[13.5px] leading-snug text-muted">{children}</p>;
}
