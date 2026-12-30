"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { Check, ExternalLink } from "lucide-react";
import { Ticket } from "@/components/outpass/Ticket";
import { cx, useToast } from "@/components/ui";
import { ApproveNow, VerifyCard } from "@/components/v3/CamuPasses";
import { DockBot } from "@/components/v3/DockBot";
import { STATUS_LABEL } from "@/components/v3/passParts";
import { useApproverState } from "@/lib/approver";
import { needsProof } from "@/lib/outpass";
import { sendToCamu } from "@/lib/v3/passSend";
import { v3db } from "@/lib/v3/store";

// ------------------------------------------------------------------ saved

export function Saved({ id, onHistory, onAnother }: { id: string; onHistory: () => void; onAnother: () => void }) {
  const toast = useToast();
  const approver = useApproverState();
  const p = useLiveQuery(() => v3db.passes.get(id), [id]);
  if (!p) return null;
  const applied = p.status !== "saved";
  const leave = needsProof(p);
  const sent = !!p.sentByDockIn;
  return (
    <div className="flex flex-col items-center px-5 pt-5 pb-10 text-center">
      <div className="anim-pop">
        <DockBot mood="happy" size={96} />
      </div>
      <h2 className="font-display mt-1 text-[22px] font-extrabold">{sent ? "Sent to MyCamu" : "Your pass is ready"}</h2>
      <p className="mt-1 max-w-[19rem] text-[13.5px] text-muted">
        {sent ? "It's in MyCamu's list. Now it just needs approval." : "Two quick steps left — both in MyCamu."}
      </p>

      <div className="relative mt-4 w-full">
        <div className="pass-print">
          <Ticket p={p} />
        </div>
        <span className="pass-stamp pointer-events-none absolute top-3 right-4 rounded-md border-[2.5px] border-safe px-2 py-0.5 text-[13px] font-black tracking-[0.14em] text-safe uppercase">
          {sent && p.status === "applied" ? "Sent" : applied ? STATUS_LABEL[p.status].split(" ")[0] : "Ready"}
        </span>
      </div>

      {sent && (
        <div className="mt-4 w-full">
          <VerifyCard p={p} />
        </div>
      )}

      <ol className="mt-5 w-full space-y-2.5 text-left">
        {sent ? (
          <Step n={1} done title="Submitted in MyCamu" delay={380}>
            <p className="text-[12.5px] text-muted">DockIn sent it and found it in MyCamu&apos;s list.</p>
          </Step>
        ) : (
        <Step n={1} done={applied} title="Submit it in MyCamu" delay={380}>
            <p className="text-[12.5px] text-muted">
              Everything is pinned on top of MyCamu{leave ? ". Tap upload and pick “The mail screenshot from DockIn”." : "."}
            </p>
            <div className="mt-2 grid grid-cols-[1.4fr_1fr] gap-2">
              <button
                type="button"
                onClick={() => void sendToCamu(p, p.proof).then((how) => how === "copied" && toast.show("Details copied — paste them in MyCamu"))}
                className="btn-leather inline-flex h-10 items-center justify-center gap-1.5 rounded-xl text-[13.5px]"
              >
                <ExternalLink size={15} /> Open MyCamu
              </button>
              <button
                type="button"
                onClick={() => void v3db.passes.update(p.id, { status: applied ? "saved" : "applied", updatedAt: Date.now() })}
                className={cx("lip-sm inline-flex h-10 items-center justify-center gap-1 rounded-xl text-[13px]", applied ? "btn-leather" : "btn-paper")}
              >
                <Check size={15} /> {applied ? "Submitted" : "I submitted"}
              </button>
            </div>
          </Step>
        )}
        <Step n={2} done={p.status === "approved"} title="Get it approved" delay={520}>
          {p.status === "approved" ? (
            <p className="text-[12.5px] font-semibold text-safe">Approved — you&apos;re all set ✓</p>
          ) : approver.saved ? (
            <>
              <p className="text-[12.5px] text-muted">Approve it yourself, right here.</p>
              <div className="mt-2">
                <ApproveNow camuId={p.camuId} />
              </div>
            </>
          ) : (
            <p className="text-[12.5px] text-muted">
              Waiting for approval — your parent or warden approves it in MyCamu. Set up the parents approval login to do it yourself in one tap.
            </p>
          )}
        </Step>
      </ol>

      <div className="mt-4 grid w-full grid-cols-2 gap-2">
        <button type="button" onClick={onHistory} className="btn-paper h-11 rounded-2xl text-[14px] font-bold">
          See history
        </button>
        <button type="button" onClick={onAnother} className="btn-paper h-11 rounded-2xl text-[14px] font-bold">
          New pass
        </button>
      </div>
    </div>
  );
}

function Step({ n, title, done, delay, children }: { n: number; title: string; done?: boolean; delay: number; children: React.ReactNode }) {
  return (
    <li className="ask-in flex gap-3 rounded-2xl border border-line bg-surface p-3" style={{ animationDelay: `${delay}ms` }}>
      <span
        className={cx(
          "grid size-7 shrink-0 place-items-center rounded-full text-[13px] font-black transition",
          done ? "bg-safe text-white" : "bg-accent-soft text-accent",
        )}
      >
        {done ? <Check size={15} className="anim-check" /> : n}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[14.5px] font-extrabold">{title}</p>
        {children}
      </div>
    </li>
  );
}
