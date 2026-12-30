"use client";

import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Check, CheckCircle2, Copy, ExternalLink, RefreshCw, Trash2, X, XCircle } from "lucide-react";
import { Ticket } from "@/components/outpass/Ticket";
import { cx, Sheet, useToast } from "@/components/ui";
import { STATUS_LABEL } from "@/components/v3/passParts";
import { addDays, toDateStr } from "@/lib/dates";
import { useBlobUrl } from "@/lib/useBlobUrl";
import { refreshFromCamu } from "@/lib/v3/passHistory";
import { sendToCamu } from "@/lib/v3/passSend";
import { type PassRecord, type PassStatus, v3db } from "@/lib/v3/store";
import { openOutpass } from "@/lib/v3/ui";

const NEXT: { status: PassStatus; label: string; icon: typeof Check }[] = [
  { status: "applied", label: "I've applied in MyCamu", icon: Check },
  { status: "approved", label: "Approved", icon: CheckCircle2 },
  { status: "rejected", label: "Rejected", icon: XCircle },
  { status: "cancelled", label: "Cancelled", icon: X },
];

export function PassSheet({ p: initial, onClose }: { p: PassRecord | null; onClose: () => void }) {
  const toast = useToast();
  // A live copy, so an auto status update from MyCamu shows without reopening.
  const live = useLiveQuery(() => (initial ? v3db.passes.get(initial.id) : undefined), [initial?.id]);
  const p = live ?? initial;
  const proofUrl = useBlobUrl(p?.proof);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Sent through DockIn (has a MyCamu id): pull its real status instead of asking.
  useEffect(() => {
    if (p?.camuId) void refreshFromCamu([{ id: p.id, camuId: p.camuId, status: p.status }]).catch(() => 0);
  }, [p?.id, p?.camuId, p?.status]);

  return (
    <Sheet open={!!p} onClose={onClose} title="Outpass">
      {p && (
        <div className="space-y-4 pb-2">
          <Ticket p={p} />
          {proofUrl && (
            <div>
              <p className="mb-1.5 text-[13px] font-medium text-muted">Mail screenshot</p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={proofUrl} alt="Parent-approval mail" className="max-h-64 w-full rounded-2xl border border-line object-contain" />
            </div>
          )}
          <div>
            <p className="mb-1.5 text-[13px] font-medium text-muted">Status · {STATUS_LABEL[p.status]}</p>
            {p.camuId ? (
              <div className="flex items-center gap-2 rounded-xl bg-surface px-3 py-2.5 text-[12.5px] text-muted">
                <RefreshCw size={14} className="text-accent" /> Kept up to date from MyCamu automatically.
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {NEXT.map((n) => (
                  <button
                    key={n.status}
                    type="button"
                    onClick={() => void v3db.passes.update(p.id, { status: n.status, updatedAt: Date.now() })}
                    className={cx(
                      "lip-sm inline-flex h-11 items-center justify-center gap-1.5 rounded-xl px-2 text-[13px]",
                      p.status === n.status ? "btn-leather" : "btn-paper",
                      n.status === "applied" && "col-span-2",
                    )}
                  >
                    <n.icon size={15} /> {n.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="grid grid-cols-1 gap-2">
            <button
              type="button"
              onClick={() => void sendToCamu(p, p.proof).then((how) => how === "copied" && toast.show("Details copied — paste them in MyCamu"))}
              className="btn-leather inline-flex h-11 items-center justify-center gap-1.5 rounded-xl text-[13.5px]"
            >
              <ExternalLink size={15} /> Open MyCamu
            </button>
            <button
              type="button"
              onClick={() => {
                const shift = Math.max(0, Math.round((Date.parse(toDateStr()) - Date.parse(p.fromDate)) / 864e5));
                onClose();
                // Same pass again, moved up to today if its dates have gone.
                const { kind, leaveType, fromTime, toTime, reason } = p;
                openOutpass("new", { kind, leaveType, fromTime, toTime, reason, fromDate: addDays(p.fromDate, shift), toDate: addDays(p.toDate, shift) });
              }}
              className="btn-paper inline-flex h-11 items-center justify-center gap-1.5 rounded-xl text-[13.5px]"
            >
              <Copy size={15} /> Use again
            </button>
          </div>
          {confirmDelete ? (
            <div className="flex gap-2">
              <button type="button" onClick={() => setConfirmDelete(false)} className="btn-paper h-11 flex-1 rounded-xl text-[13.5px]">
                Keep
              </button>
              <button
                type="button"
                onClick={() => {
                  void v3db.passes.delete(p.id);
                  setConfirmDelete(false);
                  onClose();
                }}
                className="h-11 flex-1 rounded-xl bg-danger text-[13.5px] font-bold text-white"
              >
                Delete for good
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirmDelete(true)} className="inline-flex w-full items-center justify-center gap-1.5 py-2 text-[13.5px] font-bold text-danger">
              <Trash2 size={15} /> Delete from history
            </button>
          )}
        </div>
      )}
    </Sheet>
  );
}
