"use client";

import type { Reading } from "@/components/outpass/reading";
import { CalendarClock, Check, CheckCircle2, House, ImagePlus, PenLine, Sparkles, Sun, X } from "lucide-react";
import type { Dispatch, RefObject, SetStateAction } from "react";
import { When } from "@/components/campus/When";
import { WardenMail } from "@/components/outpass/WardenMail";
import { DEFAULT_REASON, LEAVE_TYPES } from "@/components/outpass/draft";
import { cx, inputCls } from "@/components/ui";
import { passDay } from "@/components/v3/passParts";
import { DAYOUT_END, needsProof, type PassDraft, type TimeAsk } from "@/lib/outpass";
import { DIRECT_WHY, type DirectState } from "@/lib/v3/passSend";

interface PassFieldsProps {
  askTime: number;
  campus: boolean;
  custom: boolean;
  d: PassDraft;
  direct: DirectState | null;
  fromTimeBox: RefObject<HTMLInputElement | null>;
  patch: (p: Partial<PassDraft>) => void;
  pick: RefObject<HTMLInputElement | null>;
  problem: string | null;
  proof: Blob | null;
  proofUrl: string | null;
  reading: Reading | null;
  reasonBox: RefObject<HTMLInputElement | null>;
  reasonMissing: boolean;
  reasons: string[];
  setProof: Dispatch<SetStateAction<Blob | null>>;
  setWriting: Dispatch<SetStateAction<boolean>>;
  today: string;
  tried: boolean;
  unanswered: TimeAsk[];
}

export function PassFields({ askTime, campus, custom, d, direct, fromTimeBox, patch, pick, problem, proof, proofUrl, reading, reasonBox, reasonMissing, reasons, setProof, setWriting, today, tried, unanswered }: PassFieldsProps) {
  return (
    <div key={reading?.n ?? 0} className={cx("mt-4 space-y-4", reading && "op-filled")}>
      {campus ? (
        <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Kind of pass">
          {(
            [
              ["dayout", Sun, "Day out", "Back by 7 PM"],
              ["leave", House, "Leave", "Away for a day or more"],
            ] as const
          ).map(([k, Icon, title, sub]) => (
            <button key={k} type="button" role="radio" aria-checked={d.kind === k} onClick={() => patch({ kind: k })} className={cx("cp-kind", k === "dayout" ? "cp-pass-day" : "cp-pass-leave", d.kind === k && "cp-kind-on")}>
              <Icon size={22} strokeWidth={2.2} className="text-[var(--pass)]" />
              <span className="mt-2 block text-[17px] font-bold">{title}</span>
              <span className="block text-[13px] leading-tight text-muted">{sub}</span>
              <span className="cp-kind-dot" aria-hidden>
                {d.kind === k && <Check size={13} strokeWidth={3.5} />}
              </span>
            </button>
          ))}
        </div>
      ) : (
      <div className="grid grid-cols-2 gap-2.5">
        {(
          [
            ["dayout", Sun, "Day Out", "Same day · back by 7 PM"],
            ["leave", House, "Leave", "Out for a day or more"],
          ] as const
        ).map(([k, Icon, title, sub]) => {
          const on = d.kind === k;
          return (
            <button
              key={k}
              type="button"
              onClick={() => patch({ kind: k })}
              aria-pressed={on}
              className={cx("relative flex flex-col items-start gap-1.5 rounded-2xl p-3.5 text-left transition active:scale-[0.98]", on ? "btn-leather" : "btn-paper")}
            >
              <span
                className={cx(
                  "grid size-10 place-items-center rounded-xl text-white shadow-[0_3px_8px_-3px_rgb(60_20_5/0.5)]",
                  k === "dayout" ? "bg-[linear-gradient(135deg,#ffb347,#e8772e)]" : "bg-[linear-gradient(135deg,#3fb6a8,#227a8a)]",
                )}
              >
                <Icon size={20} />
              </span>
              <span className="text-[15.5px] font-extrabold">{title}</span>
              <span className={cx("text-[12px] leading-tight", on ? "text-[#f6dcbc]" : "text-muted")}>{sub}</span>
              {on && <CheckCircle2 size={18} className="anim-check absolute top-3 right-3 text-[#ffd59e]" />}
            </button>
          );
        })}
      </div>
      )}

      {d.kind === "leave" && (
        <div className="ask-in">
          <p className="mb-1.5 text-[13px] font-medium text-muted">Leave type</p>
          <div className="flex gap-2">
            {LEAVE_TYPES.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => patch({ leaveType: t })}
                className={cx("lip-sm h-9 flex-1 rounded-full text-[13.5px]", d.leaveType === t ? "btn-leather" : "btn-paper")}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      )}

      {campus ? <When d={d} today={today} patch={patch} ask={askTime} /> : (
      <div className="rounded-2xl border border-line bg-surface p-3">
        <p className="mb-2 flex items-center gap-1.5 text-[13px] font-bold">
          <CalendarClock size={15} className="text-accent" /> When
        </p>
        <div className="grid grid-cols-2 gap-2">
          <label className="contents">
            <span className="sr-only">From date</span>
            <input type="date" min={today} value={d.fromDate} onChange={(e) => e.target.value && patch({ fromDate: e.target.value })} className={cx(inputCls, "h-11 min-w-0 text-[15px]")} />
          </label>
          <label className="contents">
            <span className="sr-only">From time</span>
            <input
              ref={fromTimeBox}
              type="time"
              value={d.fromTime}
              onChange={(e) => e.target.value && patch({ fromTime: e.target.value })}
              className={cx(inputCls, "h-11 min-w-0 px-1.5 text-[13px] tabular-nums")}
            />
          </label>
        </div>
        <p className="my-1.5 text-center text-[12px] font-bold tracking-[0.1em] text-muted uppercase">to</p>
        <div className="grid grid-cols-2 gap-2">
          <label className="contents">
            <span className="sr-only">To date</span>
            <input
              type="date"
              min={d.fromDate}
              disabled={d.kind === "dayout"}
              value={d.toDate}
              onChange={(e) => e.target.value && patch({ toDate: e.target.value })}
              className={cx(inputCls, "h-11 min-w-0 text-[15px] disabled:opacity-60")}
            />
          </label>
          <label className="contents">
            <span className="sr-only">To time</span>
            <input
              type="time"
              max={d.kind === "dayout" ? DAYOUT_END : undefined}
              value={d.toTime}
              onChange={(e) => e.target.value && patch({ toTime: e.target.value })}
              className={cx(inputCls, "h-11 min-w-0 px-1.5 text-[13px] tabular-nums")}
            />
          </label>
        </div>
        <p className="mt-2 text-[12.5px] text-muted">{passDay(d)}</p>
      </div>
      )}

      {/* reason */}
      <div>
        <p className="mb-1.5 flex items-baseline justify-between text-[13px] font-medium text-muted">
          Reason {!d.reason.trim() && <span className="text-[11.5px]">none picked → “{DEFAULT_REASON}”</span>}
        </p>
        <div className={cx("flex flex-wrap gap-1.5 rounded-2xl", tried && reasonMissing && "ring-2 ring-danger/60 ring-offset-2 ring-offset-[var(--bg)]")}>
          {reasons.map((r) => {
            const on = !custom && d.reason === r;
            return (
              <button
                key={r}
                type="button"
                onClick={() => {
                  setWriting(false);
                  patch({ reason: on ? "" : r });
                }}
                aria-pressed={on}
                className={cx("lip-sm inline-flex h-9 items-center gap-1 rounded-full px-3.5 text-[13.5px] transition", on ? "btn-leather" : "btn-paper")}
              >
                {on && <Check size={14} className="anim-check" />}
                {r}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => {
              setWriting(true);
              if (!custom) patch({ reason: "" });
              setTimeout(() => reasonBox.current?.focus(), 30);
            }}
            aria-pressed={custom}
            className={cx("lip-sm inline-flex h-9 items-center gap-1 rounded-full px-3.5 text-[13.5px]", custom ? "btn-leather" : "btn-paper")}
          >
            <PenLine size={14} /> Write my own
          </button>
        </div>
        {custom && (
          <input
            ref={reasonBox}
            value={d.reason}
            onChange={(e) => patch({ reason: e.target.value })}
            placeholder={d.kind === "dayout" ? "e.g. Meeting a friend in Noida" : "e.g. Cousin's wedding"}
            maxLength={120}
            className={cx(inputCls, "ask-in mt-2 h-11 w-full text-[15px]")}
          />
        )}
      </div>

      {/* proof */}
      {needsProof(d) && (
        <div className="ask-in">
          <p className="mb-1.5 text-[13px] font-medium text-muted">Parent-approval mail (screenshot)</p>
          {!proof && <WardenMail d={d} />}
          {proof ? (
            <div className="anim-pop flex items-center gap-3 rounded-2xl border border-line bg-surface p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {proofUrl && <img src={proofUrl} alt="" className="size-16 rounded-xl object-cover" />}
              <div className="min-w-0 flex-1">
                <p className="text-[13.5px] font-semibold text-safe">Attached ✓</p>
                <p className="text-[12px] text-muted">MyCamu&apos;s upload button will offer this one</p>
              </div>
              <button type="button" onClick={() => setProof(null)} className="grid size-9 place-items-center rounded-full text-muted" aria-label="Remove">
                <X size={17} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => pick.current?.click()}
              className={cx("flex w-full items-center gap-3 rounded-2xl border-2 border-dashed bg-surface p-4 text-left", tried ? "border-danger/60" : "border-line")}
            >
              <span className="grid size-11 place-items-center rounded-xl bg-warn-soft text-warn">
                <ImagePlus size={20} />
              </span>
              <span className="flex-1">
                <span className="block text-[14px] font-bold">Attach the screenshot</span>
                <span className="block text-[12.5px] text-muted">MyCamu asks for it with a leave</span>
              </span>
            </button>
          )}
          <input
            ref={pick}
            type="file"
            accept="image/*,application/pdf"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) setProof(f);
            }}
          />
        </div>
      )}

      {d.kind === "dayout" && direct && direct !== "ready" && direct !== "web" && (
        <p className="flex items-start gap-2 rounded-xl bg-surface px-3 py-2 text-[12.5px] text-muted">
          <Sparkles size={14} className="mt-0.5 shrink-0 text-accent" /> {DIRECT_WHY[direct]}
        </p>
      )}

      {tried && !problem && (reasonMissing || unanswered.length > 0) && (
        <p className="anim-pop text-[13px] font-semibold text-danger">
          {unanswered.length ? `Tap morning or evening for ${unanswered[0].said} above.` : "Pick or write a reason."}
        </p>
      )}

    </div>
  );
}
