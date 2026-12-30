"use client";

import type { Reading } from "@/components/outpass/reading";
import { Moon, Sunrise } from "lucide-react";
import type { Dispatch, RefObject, SetStateAction } from "react";
import { cx } from "@/components/ui";
import { fmtTime } from "@/lib/dates";
import { DAYOUT_END, PASS_START, startChoices, type PassDraft, type TimeAsk } from "@/lib/outpass";

interface AsksProps {
  answer: (a: TimeAsk, t: string) => void;
  campus: boolean;
  d: PassDraft;
  fromTimeBox: RefObject<HTMLInputElement | null>;
  patch: (p: Partial<PassDraft>) => void;
  reading: Reading;
  setAskTime: Dispatch<SetStateAction<number>>;
  today: string;
  tried: boolean;
}

export function Asks({ answer, campus, d, fromTimeBox, patch, reading, setAskTime, today, tried }: AsksProps) {
  return (
    <div className="mt-3 space-y-2.5">
      {reading.asks.map((a, i) => {
        const current = a.which === "from" ? d.fromTime : d.toTime;
        const waiting = a.must && tried;
        return (
          <div
            key={`${reading.n}-${a.which}`}
            className={cx(
              "anim-pop rounded-2xl border-2 p-3 shadow-[0_6px_18px_-8px_rgb(47_107_209/0.5)]",
              waiting ? "border-danger bg-danger-soft ring-2 ring-danger/25" : "border-run bg-run-soft ring-2 ring-run/25",
            )}
            style={{ "--d": `${120 + i * 90}ms` } as React.CSSProperties}
          >
            <div className="mb-1.5 flex items-center gap-1.5">
              <span className={cx("grid size-5 place-items-center rounded-full text-[12px] font-black text-white", waiting ? "bg-danger" : "bg-run")}>?</span>
              <span className={cx("text-[11px] font-extrabold tracking-wide uppercase", waiting ? "text-danger" : "text-run")}>
                {waiting ? "Tap one to continue" : "DockIn is asking"}
              </span>
            </div>
            <p className="text-[15px] font-extrabold">
              {a.which === "from" ? "Going out at" : "Back by"} {a.said} — morning or evening?
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {a.options.map((t, j) => {
                const ok = a.valid[j];
                const on = !a.must && ok && current === t;
                return (
                  <button
                    key={t}
                    type="button"
                    disabled={!ok}
                    onClick={() => answer(a, t)}
                    aria-pressed={on}
                    className={cx(
                      "lip-sm inline-flex h-12 flex-col items-center justify-center rounded-xl text-[15px] font-extrabold leading-tight",
                      on ? "btn-leather" : "btn-paper",
                      !ok && "opacity-45",
                    )}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      {j === 0 ? <Sunrise size={16} className={on ? "" : "text-warn"} /> : <Moon size={15} className={on ? "" : "text-accent"} />}
                      {fmtTime(t).toUpperCase()}
                    </span>
                    {!ok && <span className="text-[10.5px] font-bold text-muted">{t > DAYOUT_END ? "after 7 PM" : t < PASS_START ? "before 6 AM" : "not possible"}</span>}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
      {reading.needStart && (
        <div className="anim-pop rounded-2xl border-2 border-run bg-run-soft p-3 shadow-[0_6px_18px_-8px_rgb(47_107_209/0.5)] ring-2 ring-run/25" style={{ "--d": "120ms" } as React.CSSProperties}>
          <div className="mb-1.5 flex items-center gap-1.5">
            <span className="grid size-5 place-items-center rounded-full bg-run text-[12px] font-black text-white">?</span>
            <span className="text-[11px] font-extrabold tracking-wide text-run uppercase">DockIn is asking</span>
          </div>
          <p className="text-[15px] font-extrabold">When are you heading out?</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {startChoices(d.fromDate).map((t, j) => (
              <button
                key={t}
                type="button"
                onClick={() => patch({ fromTime: t })}
                className="btn-paper lip-sm h-10 rounded-full px-3.5 text-[13.5px] font-bold"
              >
                {j === 0 && d.fromDate === today ? `Now · ${fmtTime(t)}` : fmtTime(t)}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                patch({ fromTime: d.fromTime });
                if (campus) return setAskTime((n) => n + 1);
                fromTimeBox.current?.focus();
                fromTimeBox.current?.showPicker?.();
              }}
              className="lip-sm h-10 rounded-full px-3.5 text-[13.5px] font-bold text-accent"
            >
              Other…
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
