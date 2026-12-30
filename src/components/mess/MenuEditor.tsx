"use client";

import { CalendarDays, Sparkles } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import { Bone } from "@/components/Skeleton";
import { CamuMealRow, MealCard, camuStatus } from "@/components/mess/MealCard";
import { fmtDayLong } from "@/lib/dates";
import { MEALS, type Meal } from "@/lib/mess";
import type { CamuCafeteria, CamuMeal } from "@/lib/native";
import type { MessDay } from "@/lib/types";

interface MenuEditorProps {
  active: Meal;
  caf: CamuCafeteria | undefined;
  camuMeals: CamuMeal[];
  fromCamu: boolean;
  hasManual: boolean;
  nowHm: string;
  nowMin: number;
  pulling: boolean;
  setMenuSheet: Dispatch<SetStateAction<boolean>>;
  today: string;
  todayManual: MessDay;
}

export function MenuEditor({ active, caf, camuMeals, fromCamu, hasManual, nowHm, nowMin, pulling, setMenuSheet, today, todayManual }: MenuEditorProps) {
  return (
    <section className="lift mx-5 mt-4 rounded-3xl bg-surface p-4">
      <div className="flex items-center gap-2.5">
        <span className="grid size-10 place-items-center rounded-2xl bg-mess-soft text-mess">
          <CalendarDays size={19} />
        </span>
        <h2 className="text-[18px] font-extrabold tracking-tight">On the plate today</h2>
        <span className="ml-auto text-[13px] font-semibold text-muted">{fmtDayLong(today)}</span>
      </div>
      {caf?.facility && <p className="mt-1.5 pl-[3.1rem] text-[12.5px] font-semibold text-muted">{caf.facility}</p>}

      {!fromCamu && pulling ? (
        <ul className="mt-3.5 space-y-3" role="status" aria-label="Loading the menu">
          {[0, 1, 2].map((i) => (
            <li key={i} className="rounded-2xl border border-card-edge/60 p-3.5">
              <div className="flex items-center gap-2.5">
                <Bone className="size-9 rounded-xl" />
                <span className="flex-1 space-y-1.5">
                  <Bone className="h-4 w-1/3" />
                  <Bone className="h-3 w-1/4" />
                </span>
              </div>
              <div className="mt-3 flex gap-1.5">
                <Bone className="h-8 w-24 rounded-full" />
                <Bone className="h-8 w-20 rounded-full" />
                <Bone className="h-8 w-16 rounded-full" />
              </div>
            </li>
          ))}
        </ul>
      ) : fromCamu ? (
        <ul className="mt-3.5 space-y-3">
          {camuMeals.map((m, i) => (
            <CamuMealRow key={i} meal={m} index={i} status={camuStatus(camuMeals, i, nowMin)} />
          ))}
        </ul>
      ) : hasManual ? (
        <ul className="mt-3.5 space-y-3">
          {MEALS.map(({ key, label, from }, i) => (
            <MealCard
              key={key}
              index={i}
              title={label}
              time={from}
              status={key === active && nowHm >= from ? { now: true } : null}
              lines={todayManual[key] ? [todayManual[key] as string] : []}
            />
          ))}
        </ul>
      ) : (
        <button
          onClick={() => setMenuSheet(true)}
          className="btn-paper mt-4 flex w-full items-center justify-center gap-2 rounded-2xl py-4 text-[14px] font-bold"
        >
          <Sparkles size={17} className="text-mess" /> Add the week&rsquo;s menu once
        </button>
      )}
    </section>
  );
}
