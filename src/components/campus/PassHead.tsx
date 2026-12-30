"use client";

import { ShieldCheck } from "lucide-react";
import { cx } from "@/components/ui";
import { howLong, passTotals } from "@/lib/campus/passStats";
import type { CamuPass } from "@/lib/v3/camuPass";
import { Seg } from "./bits";
import { SceneBar } from "./Scene";

/** The top of Outpass: this month in numbers, then everything so far. */
export function PassHead({
  items,
  today,
  tab,
  count,
  onTab,
  approver,
  approverOn,
  onApprover,
}: {
  /** MyCamu's own list. Null: not read on this phone yet. */
  items: CamuPass[] | null;
  today: string;
  tab: "new" | "history";
  count: number;
  onTab: (t: "new" | "history") => void;
  approver: boolean;
  approverOn: boolean;
  onApprover: () => void;
}) {
  const m = passTotals(items ?? [], today.slice(0, 7));
  const all = passTotals(items ?? []);
  const n = (v: number) => (items ? String(v) : "--");
  const month = new Date(`${today}T12:00:00`).toLocaleDateString("en-GB", { month: "long" });
  return (
    <>
      <SceneBar path="/outpass" title="Outpass" />
      <header className="px-5 pt-[calc(var(--sat)+0.7rem)]">
        <div className="flex min-h-11 items-center gap-3">
          <h1 className="cp-say min-w-0 flex-1">Outpass</h1>
          {approver && (
            <button
              type="button"
              data-coach="approver"
              onClick={onApprover}
              aria-label={approverOn ? "Parents approval login on" : "Set up parents approval login"}
              className={cx("inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-[14px] font-bold", approverOn ? "bg-safe-soft text-safe" : "bg-surface-2")}
            >
              <ShieldCheck size={17} /> Parents login
            </button>
          )}
        </div>
        <section aria-label="Your outpasses in numbers" className="cp-passsum mt-4">
          <p className="text-[14px] font-semibold">{month}</p>
          <dl className="mt-2 grid grid-cols-[1fr_1fr_1.35fr] gap-3">
            <Big v={n(m.dayouts)} k={m.dayouts === 1 ? "Day out" : "Day outs"} />
            <Big v={n(m.leaves)} k={m.leaves === 1 ? "Leave" : "Leaves"} />
            <Big v={howLong(m.avgOut)} k="Avg time out" />
          </dl>
          <dl className="mt-3.5 grid grid-cols-[1fr_1fr_1.35fr] gap-3 border-t border-[var(--passline)] pt-3 text-[14px]">
            <Small v={n(all.dayouts)} k="Total day outs" />
            <Small v={n(all.leaves)} k="Total leaves" />
            <Small v={howLong(all.avgOut)} k="Average, all time" />
          </dl>
          {!items && <p className="mt-3 text-[13.5px]">These fill in once DockIn reads your passes from MyCamu.</p>}
        </section>
        <Seg
          label="Outpass"
          value={tab}
          onChange={onTab}
          options={[
            ["new", "New pass"],
            ["history", count ? `History ${count}` : "History"],
          ]}
          className="mt-4"
        />
      </header>
    </>
  );
}

function Big({ v, k }: { v: string; k: string }) {
  return (
    <div className="flex min-w-0 flex-col-reverse">
      <dt className="truncate text-[13px]">{k}</dt>
      <dd className="cp-num pb-1.5 text-[28px] whitespace-nowrap">{v}</dd>
    </div>
  );
}
function Small({ v, k }: { v: string; k: string }) {
  return (
    <div className="flex min-w-0 flex-col-reverse">
      <dt className="text-[12.5px] leading-tight">{k}</dt>
      <dd className="text-[16px] font-bold tnum whitespace-nowrap">{v}</dd>
    </div>
  );
}
