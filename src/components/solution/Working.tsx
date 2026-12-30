"use client";

import { type CSSProperties, type ReactNode, useEffect, useState } from "react";
import { Check, FileText, GraduationCap, Loader2, Sparkles } from "lucide-react";
import { first, useTyped } from "@/components/solution/shared";
import { cx } from "@/components/ui";

export type Step = "read" | "swap" | "convert" | "shrink" | "check";

// ---------------------------------------------------------------------------
// The animations

const STEP_LABEL: Record<Step, string> = {
  read: "Reading the file",
  swap: "Swapping name & enrollment",
  convert: "Turning it into a PDF",
  shrink: "Squeezing it under 5 MB",
  check: "Final check",
};

export function Working({
  from,
  to,
  fromRoll,
  toRoll,
  steps,
  convert,
  big,
  own,
}: {
  from: string;
  to: string;
  fromRoll: string;
  toRoll: string;
  steps: Step[];
  convert: boolean;
  big: boolean;
  own: boolean;
}) {
  const name = useTyped(to, 1100);
  const roll = useTyped(toRoll, 1100 + to.length * 55 + 250, 60);
  const typedAll = name >= to.length && roll >= toRoll.length;
  const [line, setLine] = useState(0);
  const lines = own
    ? ["Opening it up…", "Checking every page…", "Lining things up…", "Almost there…"]
    : [`Finding ${first(from)}'s name…`, "Rubbing it out, neatly…", "Writing yours in…", "Matching the font…", "Checking every page…", "Almost there…"];
  useEffect(() => {
    const t = window.setInterval(() => setLine((x) => x + 1), 1100);
    return () => window.clearInterval(t);
  }, []);
  const plan: Step[] = ["read", ...(own ? [] : (["swap"] as Step[])), ...(convert ? (["convert"] as Step[]) : []), ...(big ? (["shrink"] as Step[]) : []), "check"];
  const reached = (s: Step) => steps.includes(s);
  const current = plan.find((s) => !reached(s)) ?? "check";

  return (
    <div className="anim-pop flex flex-col items-center pt-2">
      {/* the page being edited */}
      <div className="studio-doc relative w-[min(16rem,78vw)] overflow-hidden rounded-[14px] bg-white px-4 pt-4 pb-5 text-[#2a2420] shadow-[0_24px_48px_-24px_rgb(60_30_10/0.55)] ring-1 ring-black/5">
        <div className="mb-3 h-2.5 w-3/5 rounded-full bg-[#2a2420]/80" />
        <Row label="Name:">
          {own ? (
            <span className="h-2 w-24 rounded-full bg-[#2a2420]/20" />
          ) : (
            <Swap old={from} typed={to.slice(0, name)} showCaret={name < to.length && name > 0} gone={name > 0} />
          )}
        </Row>
        <Row label="Enroll:">
          {own ? (
            <span className="h-2 w-20 rounded-full bg-[#2a2420]/20" />
          ) : (
            <Swap old={fromRoll} typed={toRoll.slice(0, roll)} showCaret={roll < toRoll.length && roll > 0} gone={roll > 0} mono />
          )}
        </Row>
        <div className="mt-3 space-y-1.5">
          {[92, 100, 84, 96, 70, 88, 60].map((w, i) => (
            <div key={i} className="h-1.5 rounded-full bg-[#2a2420]/12" style={{ width: `${w}%` }} />
          ))}
        </div>
        <div className="studio-beam pointer-events-none absolute inset-x-0 top-0 h-14" />
        {typedAll && !own && (
          <>
            {[
              ["12%", "22%", "0ms"],
              ["84%", "18%", "120ms"],
              ["70%", "44%", "240ms"],
              ["20%", "48%", "360ms"],
            ].map(([x, y, d], i) => (
              <Sparkles key={i} size={16} className="studio-spark absolute text-[#e07a2c]" style={{ left: x, top: y, animationDelay: d }} />
            ))}
          </>
        )}
      </div>

      <p key={line} className="mt-6 h-5 text-[15px] font-extrabold [animation:rise-quick_300ms_ease-out_both]">
        {lines[line % lines.length]}
      </p>

      <ul className="mt-5 w-full max-w-[18rem] space-y-2">
        {plan.map((s) => {
          const ok = reached(s) && s !== current;
          const now = s === current;
          return (
            <li key={s} className={cx("flex items-center gap-2.5 text-[13.5px] transition-opacity", !ok && !now && "opacity-45")}>
              <span className={cx("grid size-6 shrink-0 place-items-center rounded-full", ok ? "bg-safe text-white" : now ? "bg-[#e07a2c]/15 text-[#e07a2c]" : "bg-surface-2 text-muted")}>
                {ok ? <Check size={13} strokeWidth={3} className="[animation:check-pop_300ms_ease-out_both]" /> : now ? <Loader2 size={13} className="animate-spin" /> : <span className="size-1.5 rounded-full bg-current" />}
              </span>
              <span className={cx(now && "font-bold")}>{STEP_LABEL[s]}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="mb-1.5 flex h-6 items-center gap-2 text-[12.5px]">
      <span className="w-12 shrink-0 font-bold">{label}</span>
      <span className="relative flex min-w-0 flex-1 items-center">{children}</span>
    </div>
  );
}

function Swap({ old, typed, showCaret, gone, mono }: { old: string; typed: string; showCaret: boolean; gone: boolean; mono?: boolean }) {
  return (
    <span className={cx("relative block min-w-0 flex-1 truncate", mono && "font-mono text-[11.5px]")}>
      {!gone ? (
        <span className="studio-old rounded bg-[#ffd8a8]/70 px-0.5">{old || "—"}</span>
      ) : (
        <span className="rounded bg-[#ffe9cf] px-0.5 font-bold text-[#b45f1e]">
          {typed}
          {showCaret && <span className="studio-caret ml-px inline-block h-3.5 w-[2px] translate-y-0.5 bg-[#e07a2c]" />}
        </span>
      )}
    </span>
  );
}

export function Sending({ title }: { title: string }) {
  const [i, setI] = useState(0);
  const lines = ["Uploading to your LMS…", "Handing it in…", "Asking the LMS to confirm…"];
  useEffect(() => {
    const t = window.setInterval(() => setI((x) => Math.min(x + 1, 2)), 1300);
    return () => window.clearInterval(t);
  }, []);
  return (
    <div className="anim-pop flex flex-col items-center pt-16">
      <div className="relative h-40 w-44">
        <div className="studio-fly absolute left-1/2 top-0 grid h-16 w-12 -translate-x-1/2 place-items-center rounded-lg bg-white shadow-lg ring-1 ring-black/5">
          <FileText size={22} className="text-[#e07a2c]" />
        </div>
        <div className="absolute inset-x-4 bottom-0 grid h-16 place-items-center rounded-2xl bg-gradient-to-b from-[#e07a2c] to-[#b45f1e] text-white shadow-[0_16px_30px_-16px_rgb(180_95_30/0.9)]">
          <span className="flex items-center gap-1.5 text-[14px] font-extrabold">
            <GraduationCap size={18} /> LMS
          </span>
        </div>
      </div>
      <p key={i} className="mt-8 text-[16px] font-extrabold [animation:rise-quick_300ms_ease-out_both]">
        {lines[i]}
      </p>
      <p className="mt-1.5 max-w-[17rem] truncate text-center text-[12.5px] text-muted">{title}</p>
      <p className="mt-6 text-[11.5px] text-muted">With your own LMS login, to your own submission.</p>
    </div>
  );
}

export function Done({ title, checked }: { title: string; checked: boolean }) {
  return (
    <div className="flex flex-col items-center pt-14 text-center">
      <div className="relative">
        <span className="studio-halo absolute inset-0 rounded-full bg-safe/25" />
        <div className="relative grid size-28 place-items-center rounded-full bg-safe text-white shadow-[0_18px_40px_-16px_rgb(30_140_80/0.8)] [animation:check-pop_520ms_cubic-bezier(.2,1.5,.4,1)_both]">
          <Check size={56} strokeWidth={3} />
        </div>
        {[0, 1, 2, 3, 4, 5].map((k) => (
          <span key={k} className="studio-burst absolute top-1/2 left-1/2 size-2 rounded-full" style={{ "--a": `${k * 60}deg`, background: k % 2 ? "#e07a2c" : "#2fa36b" } as CSSProperties} />
        ))}
      </div>
      <p className="mt-7 text-[24px] font-extrabold [animation:rise-quick_400ms_200ms_ease-out_both]">Submitted to LMS</p>
      <p className="mt-1.5 max-w-[19rem] text-[14px] text-muted [animation:rise-quick_400ms_300ms_ease-out_both]">{title}</p>
      <p className="mt-4 rounded-full bg-safe/12 px-3 py-1 text-[12px] font-bold text-safe [animation:rise-quick_400ms_420ms_ease-out_both]">
        {checked ? "The LMS confirmed it's handed in" : "Uploaded and handed in"}
      </p>
    </div>
  );
}
