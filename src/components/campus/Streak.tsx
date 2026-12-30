import { Flame } from "lucide-react";
import { cx } from "@/components/ui";

/** Days in a row you both sent one. */
export function Streak({ days, today, words }: { days: number; today: boolean; words?: boolean }) {
  return (
    <span className={cx("inline-flex items-center gap-0.5 font-bold tnum", today ? "text-accent" : "text-muted")} aria-label={`${days} days in a row${today ? "" : ", still to do today"}`}>
      <Flame size={14} strokeWidth={2.6} fill="currentColor" aria-hidden />
      {days}
      {words && (days === 1 ? " day in a row" : " days in a row")}
    </span>
  );
}
