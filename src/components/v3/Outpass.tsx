"use client";

import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { ChevronLeft, DoorOpen, History as History_, PenLine, ShieldCheck } from "lucide-react";
import { createPortal } from "react-dom";
import { ConnectApprover } from "@/components/College";
import { PassHead } from "@/components/campus/PassHead";
import { History } from "@/components/outpass/History";
import { NewPass } from "@/components/outpass/NewPass";
import { Saved } from "@/components/outpass/Saved";
import { cx, Sheet } from "@/components/ui";
import { ApproverTour } from "@/components/v3/ApproverTour";
import { CamuPassSheet, CamuTicket } from "@/components/v3/CamuPasses";
import { useApproverState } from "@/lib/approver";
import { useBackClose } from "@/lib/backClose";
import { useCampus } from "@/lib/campus/flag";
import { toDateStr } from "@/lib/dates";
import { goTab, TAB_SHOWN } from "@/lib/tabs";
import { useFlags } from "@/lib/telemetry";
import type { CamuPass } from "@/lib/v3/camuPass";
import { fetchHistory, liveCamu, useCamuHistory } from "@/lib/v3/passHistory";
import { v3db } from "@/lib/v3/store";
import { closeOutpass, useV3Screens } from "@/lib/v3/ui";

/**
 * Outpass: one screen for a day out or a leave out pass. Type it (or say it)
 * the way you'd tell a friend, tap what DockIn could not be sure of, and it
 * opens MyCamu signed in with everything pinned on top — and, for a leave, the
 * mail screenshot ready for MyCamu's upload button. Approval happens in MyCamu,
 * by whoever approves; DockIn only makes asking for it one tap.
 */
export function Outpass() {
  const { pass } = useV3Screens();
  // The new look has a section for it: opening a pass from anywhere goes there.
  const campus = useCampus();
  const open = !!pass && !campus;
  useBackClose(open, closeOutpass);
  useEffect(() => {
    if (campus && pass && window.location.pathname !== "/outpass") goTab("/outpass");
  }, [campus, pass]);
  if (!pass || campus || typeof document === "undefined") return null;
  return createPortal(
    <OutpassScreen key={`${pass.tab}-${pass.kind ?? ""}-${pass.draft?.fromDate ?? ""}-${pass.focus ?? ""}`} start={pass} />,
    document.body,
  );
}

type Start = NonNullable<ReturnType<typeof useV3Screens>["pass"]>;
const FRESH: Start = { tab: "new" };

/** Outpass as a page, for the new look's tab bar. Coming to it always starts on a new pass. */
export function OutpassHome() {
  const { pass } = useV3Screens();
  const start = pass ?? FRESH;
  return <OutpassScreen key={`${start.tab}-${start.kind ?? ""}-${start.draft?.fromDate ?? ""}-${start.draft?.reason ?? ""}-${start.focus ?? ""}`} start={start} page />;
}

function OutpassScreen({ start, page }: { start: Start; page?: boolean }) {
  const [tab, setTab] = useState<"new" | "history">(start.tab);
  const [saved, setSaved] = useState<string | null>(null);
  const [focus, setFocus] = useState<string | null>(start.focus ?? null);
  const local = useLiveQuery(() => v3db.passes.count(), []) ?? 0;
  const camuList = useCamuHistory();
  const count = camuList ? camuList.items.length : local;
  const liveCount = camuList ? liveCamu(camuList.items, toDateStr()).length : 0;
  const [showApprover, setShowApprover] = useState(false);
  const approver = useApproverState();
  const approverOn = approver.saved;
  const flags = useFlags();
  const [openLive, setOpenLive] = useState<CamuPass | null>(null);
  // Back on the tab from somewhere else: a new pass, not wherever it was left.
  const [away, setAway] = useState(false);
  useEffect(() => {
    if (!page) return;
    const onShown = (e: Event) => {
      const here = (e as CustomEvent<string>).detail === "/outpass";
      setAway(!here);
      if (!here) {
        if (start.tab === "history") closeOutpass();
      } else if (start.tab === "new") {
        setTab("new");
        setSaved(null);
      }
    };
    window.addEventListener(TAB_SHOWN, onShown);
    return () => window.removeEventListener(TAB_SHOWN, onShown);
  }, [page, start]);
  // The numbers on top come from MyCamu's list: read it when the page opens.
  useEffect(() => {
    if (page && flags.outpass) void fetchHistory().catch(() => {});
  }, [page, flags.outpass]);

  const body = saved ? (
    <Saved
      id={saved}
      onHistory={() => {
        setFocus(saved);
        setSaved(null);
        setTab("history");
      }}
      onAnother={() => setSaved(null)}
    />
  ) : tab === "new" ? (
    <NewPass initial={start.draft} kind={start.kind} onSaved={setSaved} />
  ) : (
    <History focus={focus} onFocusDone={() => setFocus(null)} onNew={() => setTab("new")} />
  );

  if (page) {
    if (!flags.outpass)
      return (
        <div className="px-6 pt-[calc(var(--sat)+30vh)] text-center">
          <p className="text-[20px] font-bold">Outpass is paused for a bit</p>
          <p className="mt-1 text-[15px] text-muted">We&apos;re fixing something. Make your pass in MyCamu for now.</p>
        </div>
      );
    const active = camuList ? liveCamu(camuList.items, toDateStr()) : [];
    return (
      <div className="cd-page cd-pass">
        <Sheet open={showApprover} onClose={() => setShowApprover(false)} title="Parents approval login">
          <div className="pb-2">
            <ConnectApprover onDone={() => setShowApprover(false)} />
          </div>
        </Sheet>
        <ApproverTour enabled={flags.self_approval && !showApprover && !away} />
        <PassHead
          items={camuList?.items ?? null}
          today={toDateStr()}
          tab={tab}
          count={count}
          onTab={(k) => {
            setTab(k);
            setSaved(null);
          }}
          approver={flags.self_approval}
          approverOn={approverOn}
          onApprover={() => setShowApprover(true)}
        />
        {tab === "new" && !saved && active.length > 0 && (
          <section aria-label="Active pass" className="space-y-2 px-5 pt-4">
            {active.slice(0, 2).map((c) => (
              <CamuTicket key={c.id} c={c} onClick={() => setOpenLive(c)} />
            ))}
          </section>
        )}
        <div className="cd-body">{body}</div>
        <CamuPassSheet c={openLive} onClose={() => setOpenLive(null)} />
      </div>
    );
  }

  // Switched off from DockIn Admin (a kill-switch while something is being fixed).
  if (!flags.outpass) {
    return (
      <div className="ask-screen paper-page fixed inset-0 z-[56] mx-auto flex w-full max-w-md flex-col items-center justify-center px-8 text-center" role="dialog" aria-label="Outpass">
        <DoorOpen size={40} className="text-muted" />
        <p className="font-display mt-3 text-[20px] font-extrabold">Outpass is paused for a bit</p>
        <p className="mt-1 text-[13.5px] text-muted">We&apos;re fixing something. Make your pass in MyCamu for now — it&apos;ll be back here soon.</p>
        <button type="button" onClick={closeOutpass} className="btn-leather mt-5 h-11 rounded-2xl px-6 text-[14px] font-bold">
          Go back
        </button>
      </div>
    );
  }

  return (
    <div className="ask-screen paper-page fixed inset-0 z-[56] mx-auto flex w-full max-w-md flex-col" role="dialog" aria-label="Outpass">
      <Sheet open={showApprover} onClose={() => setShowApprover(false)} title="Parents approval login">
        <div className="pb-2">
          <ConnectApprover onDone={() => setShowApprover(false)} />
        </div>
      </Sheet>
      <ApproverTour enabled={flags.self_approval && !showApprover} />
      <header className="op-head relative z-10 overflow-hidden px-3 pt-[calc(var(--sat,0px)+0.5rem)] pb-3 text-white">
        <div className="relative flex items-center gap-2">
          <button type="button" onClick={closeOutpass} aria-label="Back" className="grid size-10 place-items-center rounded-full bg-white/15 text-white active:scale-95">
            <ChevronLeft size={24} />
          </button>
          <div className="min-w-0 flex-1">
            <p className="font-display text-[21px] leading-tight font-extrabold">Outpass</p>
            <p className="truncate text-[12px] text-white/80">
              {liveCount ? `${liveCount} active · ` : ""}Day out & leave, straight to MyCamu
            </p>
          </div>
          {flags.self_approval && (
            <div className="flex flex-col items-center gap-1 self-start">
              <button
                type="button"
                data-coach="approver"
                onClick={() => setShowApprover(true)}
                aria-label={approverOn ? "Parents approval login on" : "Set up parents approval login"}
                className={cx(
                  "relative grid size-11 place-items-center rounded-2xl text-white shadow-[0_3px_0_rgb(0_0_0/0.22)] transition active:translate-y-[2px]",
                  approverOn ? "bg-[#1f9d57]" : "bg-[#f0872b]",
                )}
              >
                <ShieldCheck size={21} strokeWidth={2.3} />
                {approverOn && <span className="absolute -top-0.5 -right-0.5 size-3 rounded-full bg-[#2bd778] shadow-[0_0_0_2px_rgba(60,20,5,0.5)]" />}
              </button>
              <span className="text-[9px] leading-none font-bold tracking-tight text-white/85">Parents login</span>
            </div>
          )}
          <span className="op-door grid size-11 shrink-0 place-items-center self-start rounded-2xl bg-white/15" aria-hidden>
            <DoorOpen size={22} />
          </span>
        </div>
        <div role="tablist" aria-label="Outpass" className="relative mt-3 grid grid-cols-2 gap-1 rounded-2xl bg-black/20 p-1">
          {(
            [
              ["new", "New pass", PenLine],
              ["history", "History", History_],
            ] as const
          ).map(([k, label, Icon]) => {
            const on = tab === k;
            return (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => {
                  setTab(k);
                  setSaved(null);
                }}
                className={cx(
                  "inline-flex h-10 items-center justify-center gap-1.5 rounded-xl text-[14px] font-extrabold transition",
                  on ? "bg-[#fff4e6] text-[#7c3d1b] shadow-[0_2px_0_rgb(60_20_5/0.35)]" : "text-white/85",
                )}
              >
                <Icon size={16} /> {label}
                {k === "history" && count > 0 && (
                  <span className={cx("rounded-full px-1.5 text-[11px] tabular-nums", on ? "bg-[#7c3d1b] text-white" : "bg-white/20")}>{count}</span>
                )}
              </button>
            );
          })}
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {body}
      </div>
    </div>
  );
}
