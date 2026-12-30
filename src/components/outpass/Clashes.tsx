"use client";

import { RefreshCw } from "lucide-react";
import { CamuTicket, CancelPass } from "@/components/v3/CamuPasses";
import type { CamuPass } from "@/lib/v3/camuPass";
import { cancellable } from "@/lib/v3/passHistory";

/** "This one is in the way" — the overlapping MyCamu passes, each cancellable right here. */
export function Clashes({ blockers, onChange }: { blockers: CamuPass[] | null; onChange: () => void }) {
  if (blockers === null) {
    return (
      <p className="flex items-center justify-center gap-1.5 text-[12.5px] text-muted">
        <RefreshCw size={13} className="animate-spin" /> Checking MyCamu for clashes…
      </p>
    );
  }
  if (!blockers.length) return null;
  return (
    <div className="anim-pop space-y-2 rounded-2xl border-[1.5px] border-warn/60 bg-warn-soft/50 p-3 text-left" role="alert" aria-label="Clashes in MyCamu">
      <p className="text-[13.5px] font-extrabold">
        {blockers.length === 1 ? "This pass in MyCamu overlaps it:" : `These ${blockers.length} passes in MyCamu overlap it:`}
      </p>
      <p className="-mt-1 text-[12px] text-muted">MyCamu won&apos;t take a new one over it. Cancel it here, or pick another time.</p>
      {blockers.map((c) => (
        <div key={c.id} className="space-y-1.5">
          <CamuTicket c={c} />
          {cancellable(c) ? (
            <CancelPass c={c} onDone={onChange} />
          ) : (
            <p className="text-[12px] font-semibold text-muted">This one can&apos;t be cancelled from DockIn (already in use).</p>
          )}
        </div>
      ))}
    </div>
  );
}
