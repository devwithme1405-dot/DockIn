"use client";

import { useMemo } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { ChevronLeft, ShieldCheck } from "lucide-react";
import { getProfile } from "@/lib/repo";
import { cx } from "@/components/ui";
import { H_GATE, gateArt, lookFrom } from "./art";
import { Seg } from "./bits";
import { Art, skyVars, useMinute } from "./Scene";

/** The main gate. The arm is up when there is a pass that lets you out. */
export function GateHead({
  open,
  live,
  tab,
  count,
  onTab,
  onBack,
  approver,
  approverOn,
  onApprover,
}: {
  open: boolean;
  live: number;
  tab: "new" | "history";
  count: number;
  onTab: (t: "new" | "history") => void;
  onBack: () => void;
  /** The parents approval login can be used at all. */
  approver: boolean;
  approverOn: boolean;
  onApprover: () => void;
}) {
  const t = Math.floor(useMinute() / 10) * 10;
  const profile = useLiveQuery(() => getProfile(), []);
  const look = profile?.look;
  const art = useMemo(() => gateArt(t, open, lookFrom(look)), [t, open, look]);
  return (
    <>
      <header className="cp-scene" style={skyVars(t)}>
        <Art html={art} h={H_GATE} />
        {/* A share of the width, like the drawing: the title clears the board on any phone. */}
        <div className="relative flex min-h-[calc(var(--sat)+78px)] items-start gap-3 px-4 pt-[calc(var(--sat)+0.6rem)] pb-[57%]">
          <button type="button" onClick={onBack} aria-label="Back" className="cp-round">
            <ChevronLeft size={24} />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="cp-say pt-1">{open ? "Gate is open" : "Outpass"}</h1>
            <p className="mt-1 text-[15.5px] leading-snug font-medium">{live ? `${live} active ${live === 1 ? "pass" : "passes"}` : "Straight to MyCamu"}</p>
          </div>
          {approver && (
            <button
              type="button"
              data-coach="approver"
              onClick={onApprover}
              aria-label={approverOn ? "Parents approval login on" : "Set up parents approval login"}
              className="flex shrink-0 flex-col items-center gap-1 text-[12px] leading-none font-semibold"
            >
              <span className={cx("relative grid size-11 place-items-center rounded-full", approverOn ? "bg-[#1f7a54] text-white" : "bg-white text-[#15171c]")}>
                <ShieldCheck size={21} strokeWidth={2.3} />
                {!approverOn && <span className="cp-dot" aria-hidden />}
              </span>
              Parents login
            </button>
          )}
        </div>
      </header>
      <div className="cp-sheet px-5 pb-2" style={{ paddingTop: 16 }}>
        <Seg
          label="Outpass"
          value={tab}
          onChange={onTab}
          options={[
            ["new", "New pass"],
            ["history", count ? `History ${count}` : "History"],
          ]}
        />
      </div>
    </>
  );
}
