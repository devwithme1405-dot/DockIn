"use client";

import { ImagePlus, Send } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import { Clashes } from "@/components/outpass/Clashes";
import { dayShort } from "@/components/outpass/words";
import { Sheet, cx } from "@/components/ui";
import { fmtTime } from "@/lib/dates";
import type { PassDraft } from "@/lib/outpass";
import type { CamuPass } from "@/lib/v3/camuPass";

interface ReviewSheetProps {
  blockers: CamuPass[] | null;
  checkClashes: (p?: PassDraft) => void;
  d: PassDraft;
  reasonOf: (r: string) => string;
  review: boolean;
  send: () => Promise<void>;
  setReview: Dispatch<SetStateAction<boolean>>;
}

export function ReviewSheet({ blockers, checkClashes, d, reasonOf, review, send, setReview }: ReviewSheetProps) {
  return (
    <Sheet open={review} onClose={() => setReview(false)} title="Send this to MyCamu?">
      <div className="space-y-4 pb-1">
        <div className="pass-ticket overflow-hidden rounded-2xl border-[1.5px] border-card-edge bg-card text-center">
          <p className="pt-4 text-[12px] font-bold tracking-[0.12em] text-muted uppercase">{d.kind === "dayout" ? "Day Out Pass" : "Leave Out Pass"}</p>
          {d.fromDate === d.toDate ? (
            <>
              <p className="font-display mt-1 text-[22px] font-extrabold">{dayShort(d.fromDate)}</p>
              <p className="font-display text-[30px] leading-tight font-extrabold tnum">
                {fmtTime(d.fromTime)} <span className="text-muted">→</span> {fmtTime(d.toTime)}
              </p>
            </>
          ) : (
            <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-4">
              <div>
                <p className="font-display text-[19px] font-extrabold">{dayShort(d.fromDate)}</p>
                <p className="text-[15px] font-bold text-muted">{fmtTime(d.fromTime)}</p>
              </div>
              <span className="text-[22px] text-muted">→</span>
              <div>
                <p className="font-display text-[19px] font-extrabold">{dayShort(d.toDate)}</p>
                <p className="text-[15px] font-bold text-muted">{fmtTime(d.toTime)}</p>
              </div>
            </div>
          )}
          <div className="mx-4 my-3 border-t-2 border-dashed border-line" />
          <p className={cx("px-4 text-[15px] font-bold", d.kind === "dayout" ? "pb-4" : "pb-1")}>“{reasonOf(d.reason)}”</p>
          {d.kind === "leave" && (
            <p className="inline-flex items-center gap-1 pb-4 text-[12.5px] font-bold text-safe">
              <ImagePlus size={14} /> Mail screenshot goes with it
            </p>
          )}
        </div>
        <Clashes blockers={blockers} onChange={() => checkClashes()} />
        <p className="text-center text-[12.5px] text-muted">DockIn sends it, then reads it back from MyCamu to check every field.</p>
        <div className="grid grid-cols-[1fr_1.6fr] gap-2">
          <button type="button" onClick={() => setReview(false)} className="btn-paper h-12 rounded-2xl text-[14.5px] font-bold">
            Change
          </button>
          <button
            type="button"
            disabled={!!blockers?.length}
            onClick={() => void send()}
            className="btn-leather inline-flex h-12 items-center justify-center gap-2 rounded-2xl text-[15px] disabled:opacity-50"
          >
            <Send size={17} /> {blockers?.length ? "Cancel the clash first" : "Yes, send it"}
          </button>
        </div>
      </div>
    </Sheet>
  );
}
