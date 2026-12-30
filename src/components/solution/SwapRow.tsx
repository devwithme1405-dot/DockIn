"use client";

import type { ReactNode } from "react";
import { ArrowRight, Check } from "lucide-react";
import { cx } from "@/components/ui";

export function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 px-1 text-[12px] font-extrabold tracking-wide text-muted uppercase">{label}</p>
      {children}
    </div>
  );
}

export function SwapRow({
  label,
  theirs,
  onTheirs,
  ideas,
  found,
  value,
  onChange,
  placeholder,
  need,
  mono,
}: {
  label: string;
  theirs: string;
  onTheirs: (v: string) => void;
  ideas: string[];
  found: number;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  need: boolean;
  mono?: boolean;
}) {
  return (
    <div>
      <div className="flex items-center justify-between gap-2 text-[12px]">
        <span className="font-bold text-muted">{label} in the file now</span>
        <span className={cx("flex items-center gap-1 font-bold", found ? "text-safe" : "text-warn")}>
          {found ? (
            <>
              <Check size={12} strokeWidth={3} /> found {found}×
            </>
          ) : (
            "not in the file"
          )}
        </span>
      </div>
      <input
        value={theirs}
        onChange={(e) => onTheirs(e.target.value.slice(0, 80))}
        placeholder="As written in the file"
        aria-label={`${label} in the file now`}
        className={cx(
          "mt-1 h-10 w-full rounded-xl border-[1.5px] bg-surface-2 px-3 text-[14px] font-semibold outline-none focus:border-orange",
          found ? "border-transparent text-muted line-through decoration-[#e07a2c]/70 decoration-2" : "border-[#e9a865]",
          mono && "font-mono tracking-wide",
        )}
      />
      {!found && ideas.length > 0 && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <span className="text-[11.5px] text-muted">The file has:</span>
          {ideas.map((x) => (
            <button key={x} onClick={() => onTheirs(x)} className={cx("rounded-full bg-mess-soft px-2.5 py-1 text-[12px] font-bold", mono && "font-mono")}>
              {x}
            </button>
          ))}
        </div>
      )}
      <div className="mt-1.5 flex items-center gap-2">
        <ArrowRight size={15} className="shrink-0 text-mess" />
        <input
          value={value}
          onChange={(e) => onChange(e.target.value.slice(0, 80))}
          placeholder={placeholder}
          aria-label={`Your ${label.toLowerCase()}`}
          autoFocus={need}
          className={cx(
            "h-11 min-w-0 flex-1 rounded-xl border-[1.5px] bg-bg px-3 text-[15.5px] font-bold outline-none focus:border-orange",
            need ? "border-[#e07a2c]" : "border-card-edge",
            mono && "font-mono tracking-wide",
          )}
        />
      </div>
    </div>
  );
}

export function FormatTile({ on, onClick, badge, tint, title, sub, dim }: { on: boolean; onClick: () => void; badge: string; tint: string; title: string; sub: string; dim?: boolean }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      className={cx(
        "relative flex items-center gap-2.5 rounded-2xl border-[1.5px] p-3 text-left transition active:scale-[0.98]",
        on ? "border-[#e07a2c] bg-mess-soft" : "border-card-edge bg-card",
        dim && "opacity-60",
      )}
    >
      <span className={cx("grid h-10 w-9 shrink-0 place-items-center rounded-lg text-[9.5px] font-extrabold text-white", tint)}>{badge}</span>
      <span className="min-w-0">
        <span className="block text-[14px] font-extrabold">{title}</span>
        <span className="block text-[11.5px] leading-tight text-muted">{sub}</span>
      </span>
      {on && (
        <span className="absolute top-1.5 right-1.5 grid size-5 place-items-center rounded-full bg-[#e07a2c] text-white">
          <Check size={12} strokeWidth={3} />
        </span>
      )}
    </button>
  );
}
