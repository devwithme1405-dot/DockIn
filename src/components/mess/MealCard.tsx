"use client";

import { Coffee, Cookie, type LucideIcon, Moon, Soup } from "lucide-react";
import { cx } from "@/components/ui";
import { dishName, foodLines, mealWindow, tidyTime, TOMORROW } from "@/lib/meals";
import type { CamuMeal } from "@/lib/native";

/** Each meal has its own colour and mark. */
const MEAL_LOOK: Record<string, { icon: LucideIcon; tint: string; tint2: string }> = {
  breakfast: { icon: Coffee, tint: "#f0a23a", tint2: "#d9741f" },
  lunch: { icon: Soup, tint: "#e0662b", tint2: "#b8441a" },
  snack: { icon: Cookie, tint: "#2f9c8c", tint2: "#1e7266" },
  dinner: { icon: Moon, tint: "#4b7fc4", tint2: "#2f5c9a" },
};
function lookOf(title: string) {
  const k = title.toLowerCase();
  if (k.startsWith("break")) return MEAL_LOOK.breakfast;
  if (k.startsWith("lunch")) return MEAL_LOOK.lunch;
  if (k.startsWith("snack") || k.startsWith("hi-tea") || k.startsWith("evening")) return MEAL_LOOK.snack;
  return MEAL_LOOK.dinner;
}

/**
 * One meal card: a tinted header with the meal's own colour and time, then each
 * dish as a chip with its little picture. The meal being served now glows.
 */
export function MealCard({ title, time, status, lines, index = 0 }: { title: string; time: string; status: MealStatus; lines: string[]; index?: number }) {
  const now = !!status && "now" in status;
  const look = lookOf(title);
  const dishes = lines.flatMap((l) => l.split(/\s*,\s*/)).map(dishName).filter(Boolean);
  return (
    <li
      className={cx("tile-tint anim-pop overflow-hidden rounded-2xl", now && "ring-2 ring-orange/70")}
      style={{ "--tint": look.tint, "--tint-2": look.tint2, "--d": `${index * 70}ms` } as React.CSSProperties}
    >
      <div className="flex items-center gap-2.5 px-3.5 pt-3 pb-2">
        <span className="tile-icon grid size-9 shrink-0 place-items-center rounded-xl">
          <look.icon size={18} />
        </span>
        <span className="min-w-0">
          <span className="block text-[15.5px] leading-tight font-extrabold">{title}</span>
          {time && <span className="block text-[12px] font-semibold text-muted tnum">{tidyTime(time)}</span>}
        </span>
        {now && (
          <span className="ml-auto flex items-center gap-1.5 rounded-full bg-[#d9772b] px-2.5 py-1 text-[11px] font-bold text-white shadow-sm">
            <span className="anim-pulse size-1.5 rounded-full bg-white" /> Serving now
          </span>
        )}
        {status && "soon" in status && (
          <span className="ml-auto rounded-full border border-card-edge bg-surface px-2.5 py-1 text-[11px] font-bold text-muted">{status.soon}</span>
        )}
      </div>
      {dishes.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5 px-3.5 pb-3.5">
          {dishes.map((d, i) => (
            <li
              key={i}
              className="rounded-full border border-card-edge/70 bg-surface/85 px-3 py-1.5 text-[13.5px] font-semibold text-text shadow-[0_2px_6px_-4px_rgb(var(--shadow-ink)/0.5)]"
            >
              {d}
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-3.5 pb-3.5 text-[13.5px] text-muted">Not up yet — check back closer to the meal.</p>
      )}
    </li>
  );
}

/** One meal straight from Camu: splits its label into the meal and the timing. */
export function CamuMealRow({ meal, index, status }: { meal: CamuMeal; index: number; status: MealStatus }) {
  const time = (meal.label || "").replace(meal.meal, "").trim();
  return <MealCard title={meal.meal || meal.label} time={time} status={status} lines={foodLines(meal.items)} index={index} />;
}

type MealStatus = { now: true } | { soon: string } | null;

/** Serving right now only inside its own timing; "in 25 min" when it is next and close. */
export function camuStatus(meals: CamuMeal[], i: number, nowMin: number): MealStatus {
  const w = mealWindow(meals[i].label || "");
  if (!w) return null;
  if (nowMin >= w[0] && nowMin < w[1]) return { now: true };
  if (meals.some((x) => {
    const v = mealWindow(x.label || "");
    return v && nowMin >= v[0] && nowMin < v[1];
  })) return null;
  const next = meals
    .map((x, j) => ({ j, w: mealWindow(x.label || "") }))
    .filter((x) => x.w && x.w[0] > nowMin)
    .sort((a, b) => a.w![0] - b.w![0])[0];
  if (next?.j !== i) return null;
  const mins = w[0] - nowMin;
  if (mins > 120) return null;
  return { soon: mins < 60 ? `In ${mins} min` : `In ${Math.floor(mins / 60)}h ${mins % 60 ? `${mins % 60}m` : ""}`.trim() };
}

/** The hero's line from Camu's real timings. */
export function camuLine(meals: CamuMeal[], nowMin: number): string {
  const timed = meals.map((m) => ({ m, w: mealWindow(m.label || "") })).filter((x) => x.w) as { m: CamuMeal; w: [number, number] }[];
  const on = timed.find((x) => nowMin >= x.w[0] && nowMin < x.w[1]);
  if (on) return `${on.m.meal || "Food"} is being served`;
  const next = timed.filter((x) => x.w[0] > nowMin).sort((a, b) => a.w[0] - b.w[0])[0];
  if (next) {
    const h = Math.floor(next.w[0] / 60);
    const mm = String(next.w[0] % 60).padStart(2, "0");
    return `${next.m.meal || "Next meal"} at ${h % 12 || 12}:${mm} ${h < 12 ? "AM" : "PM"}`;
  }
  return `Time over. ${TOMORROW}`;
}

/** The hero's one line: what the mess is doing right now. */
export function mealLine(hm: string): string {
  if (hm < "07:30") return "Up early? Breakfast is next";
  if (hm < "11:00") return "Breakfast time";
  if (hm < "12:30") return "Lunch is next";
  if (hm < "15:30") return "Lunch time";
  if (hm < "17:00") return "Snacks are next";
  if (hm < "18:30") return "Snack break";
  if (hm < "19:30") return "Dinner is next";
  if (hm < "22:30") return "Dinner time";
  return `Time over. ${TOMORROW}`;
}
