"use client";

import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { RefreshCw } from "lucide-react";
import { PassSheet } from "@/components/outpass/PassSheet";
import { TeachCamu } from "@/components/outpass/TeachCamu";
import { Ticket } from "@/components/outpass/Ticket";
import { cx, useToast } from "@/components/ui";
import { CamuPassSheet, CamuTicket, inCamu } from "@/components/v3/CamuPasses";
import { DockBot } from "@/components/v3/DockBot";
import { useCampus } from "@/lib/campus/flag";
import { toDateStr } from "@/lib/dates";
import type { PassKind } from "@/lib/outpass";
import type { CamuPass } from "@/lib/v3/camuPass";
import { cachedHistory, fetchHistory, onHistoryChange, refreshFromCamu } from "@/lib/v3/passHistory";
import { type PassRecord, v3db } from "@/lib/v3/store";

// ------------------------------------------------------------------ history

export function History({ focus, onFocusDone, onNew }: { focus: string | null; onFocusDone: () => void; onNew: () => void }) {
  const campus = useCampus();
  const passes = useLiveQuery(() => v3db.passes.orderBy("createdAt").reverse().toArray(), []);
  const [openId, setOpenId] = useState<string | null>(focus);
  const [openCamu, setOpenCamu] = useState<CamuPass | null>(null);
  const [filter, setFilter] = useState<"all" | PassKind>("all");
  const [status, setStatus] = useState<StatusGroup | "all">("all");
  /** MyCamu's own list: shown from the last read at once, then refreshed. */
  const [camu, setCamu] = useState<{ at: number; items: CamuPass[] } | null>(() => cachedHistory());
  // MyCamu's list loads on both the app (native plugin) and the web/iPhone
  // (server bridge) — pass.ts routes each. A browser that isn't linked yet just
  // falls back to the offline/cached view.
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const toast = useToast();

  // An optimistic cancel (or any cached-list change) updates this list at once.
  useEffect(() => onHistoryChange(() => setCamu(cachedHistory())), []);

  async function load(loud: boolean) {
    setLoading(true);
    try {
      const items = await fetchHistory();
      setCamu({ at: Date.now(), items });
      setOffline(false);
      // DockIn's own copies follow MyCamu.
      await refreshFromCamu(await v3db.passes.toArray()).catch(() => 0);
      if (loud) toast.show("Up to date with MyCamu");
    } catch {
      setOffline(true);
      if (loud) toast.show("Couldn't reach MyCamu");
    } finally {
      setLoading(false);
    }
  }

  // Read MyCamu as History opens (the cached list shows meanwhile).
  useEffect(() => {
    let gone = false;
    fetchHistory()
      .then(async (items) => {
        if (gone) return;
        setCamu({ at: Date.now(), items });
        setOffline(false);
        await refreshFromCamu(await v3db.passes.toArray()).catch(() => 0);
      })
      .catch(() => {
        if (!gone) setOffline(true);
      })
      .finally(() => {
        if (!gone) setLoading(false);
      });
    return () => {
      gone = true;
    };
  }, []);

  const today = toDateStr();
  if (!passes) return null;
  const fromCamu = camu?.items ?? null;
  const pick = <T extends { kind: string }>(xs: T[]) => (filter === "all" ? xs : xs.filter((x) => x.kind === filter));
  const byStatus = <T,>(xs: T[], group: (x: T) => StatusGroup) => (status === "all" ? xs : xs.filter((x) => group(x) === status));

  // Passes only DockIn knows about (saved, or not found in MyCamu).
  const onlyHereAll = pick(fromCamu ? passes.filter((p) => !inCamu(p, fromCamu)) : passes);
  const onlyHere = byStatus(onlyHereAll, localGroup);
  const current = passes.find((p) => p.id === openId) ?? null;

  if (!passes.length && !fromCamu?.length) {
    return (
      <div className="flex flex-col items-center px-6 pt-12 pb-10 text-center">
        <div className="anim-float">
          <DockBot size={110} />
        </div>
        <h2 className="font-display mt-3 text-[20px] font-extrabold">{loading ? "Reading MyCamu…" : "No outpasses yet"}</h2>
        <p className="mt-1 text-[13.5px] text-muted">Make one in a few seconds — just type “kal 4 baje market”.</p>
        <button type="button" onClick={onNew} className="btn-leather mt-5 h-11 rounded-2xl px-5">
          Make a pass
        </button>
        <TeachCamu />
      </div>
    );
  }

  const month = today.slice(0, 7);
  const counted = fromCamu
    ? fromCamu.filter((c) => c.fromDate.slice(0, 7) === month && c.state !== "cancelled" && c.kind !== "other")
    : passes.filter((p) => p.fromDate.slice(0, 7) === month && p.status !== "cancelled");
  const camuKind = fromCamu ? pick(fromCamu) : [];
  const camuShown = byStatus(camuKind, camuGroup);
  // How many of each, for the status chips (only the ones that exist).
  const groupCount = new Map<StatusGroup, number>();
  for (const c of camuKind) groupCount.set(camuGroup(c), (groupCount.get(camuGroup(c)) ?? 0) + 1);
  for (const p of onlyHereAll) groupCount.set(localGroup(p), (groupCount.get(localGroup(p)) ?? 0) + 1);
  const camuLive = camuShown.filter((c) => c.toDate >= today && c.state !== "cancelled" && c.state !== "rejected" && c.state !== "back");
  const camuPast = camuShown.filter((c) => !camuLive.includes(c));
  const localLive = onlyHere.filter((p) => p.toDate >= today && p.status !== "cancelled" && p.status !== "rejected");
  const localPast = onlyHere.filter((p) => !localLive.includes(p));

  return (
    <div className={cx("space-y-5 pt-3 pb-10", campus ? "px-5" : "px-4")}>
      {!campus && <div className="grid grid-cols-3 gap-2">
        <Count label="This month" value={counted.length} />
        <Count label="Day outs" value={counted.filter((p) => p.kind === "dayout").length} tone="amber" />
        <Count label="Leaves" value={counted.filter((p) => p.kind === "leave").length} tone="teal" />
      </div>}
      <div className="flex items-center gap-1.5">
        {(
          [
            ["all", "All"],
            ["dayout", "Day out"],
            ["leave", "Leave"],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setFilter(k)}
            className={cx("lip-sm h-8 rounded-full px-3.5 text-[12.5px]", filter === k ? "btn-leather" : "btn-paper")}
          >
            {label}
          </button>
        ))}
        {(
          <button
            type="button"
            onClick={() => void load(true)}
            disabled={loading}
            aria-label="Refresh from MyCamu"
            className="ml-auto inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-[12.5px] font-bold text-accent"
          >
            <RefreshCw size={14} className={cx(loading && "animate-spin")} /> MyCamu
          </button>
        )}
      </div>

      {groupCount.size > 1 && (
        <div className="-mt-2 flex gap-1.5 overflow-x-auto pb-0.5" role="group" aria-label="Status">
          {(["all", ...GROUPS.filter((g) => groupCount.has(g))] as const).map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setStatus(g)}
              aria-pressed={status === g}
              className={cx(
                "lip-sm inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-[12.5px] transition",
                status === g ? "btn-leather" : "btn-paper",
              )}
            >
              {g === "all" ? "Any status" : GROUP_LABEL[g]}
              {g !== "all" && <span className="tnum opacity-70">{groupCount.get(g)}</span>}
            </button>
          ))}
        </div>
      )}

      {fromCamu && (
        <p className="-mt-2 px-1 text-[11.5px] text-muted">
          From MyCamu · {offline ? "offline, showing " : ""}updated {new Date(camu!.at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}
        </p>
      )}

      {camuLive.length + localLive.length > 0 && (
        <section>
          <h3 className={campus ? "mb-2 flex items-center gap-2 px-1 text-[18px] font-bold" : "mb-2 flex items-center gap-2 px-1 text-[12px] font-bold tracking-[0.08em] text-muted uppercase"}>
            <span className="live-dot size-2 rounded-full bg-safe" /> Upcoming & active
            <span className="rounded-full bg-surface-2 px-1.5 text-[11px] tabular-nums">{camuLive.length + localLive.length}</span>
          </h3>
          <div className="space-y-3">
            {camuLive.map((c, i) => (
              <div key={c.id} className="ask-in" style={{ animationDelay: `${i * 50}ms` }}>
                <div className={campus ? "" : "live-ring rounded-[18px]"}>
                  <CamuTicket c={c} onClick={() => setOpenCamu(c)} />
                </div>
              </div>
            ))}
            {localLive.map((p, i) => (
              <div key={p.id} className="ask-in" style={{ animationDelay: `${(camuLive.length + i) * 50}ms` }}>
                <Ticket p={p} onClick={() => setOpenId(p.id)} />
              </div>
            ))}
          </div>
        </section>
      )}
      {campus &&
        byMonth(camuPast.slice(0, 60)).map(([m, list]) => (
          <section key={m} aria-label={m}>
            <h3 className="mb-2 flex items-baseline justify-between px-1">
              <span className="text-[18px] font-bold">{m}</span>
              <span className="text-[13.5px] text-muted">
                {list.length} {list.length === 1 ? "pass" : "passes"}
              </span>
            </h3>
            <div className="space-y-2.5">
              {list.map((c) => (
                <CamuTicket key={c.id} c={c} onClick={() => setOpenCamu(c)} />
              ))}
            </div>
          </section>
        ))}
      {!campus && camuPast.length > 0 && (
        <section>
          <h3 className="mb-2 px-1 text-[12px] font-bold tracking-[0.08em] text-muted uppercase">Past · from MyCamu</h3>
          <div className="space-y-3">
            {camuPast.slice(0, 60).map((c) => (
              <div key={c.id} className="opacity-85">
                <CamuTicket c={c} onClick={() => setOpenCamu(c)} />
              </div>
            ))}
          </div>
        </section>
      )}
      {localPast.length > 0 && (
        <section>
          <h3 className="mb-2 px-1 text-[12px] font-bold tracking-[0.08em] text-muted uppercase">{fromCamu ? "Only in DockIn" : "Past"}</h3>
          <div className="space-y-3 opacity-80">
            {localPast.map((p) => (
              <Ticket key={p.id} p={p} onClick={() => setOpenId(p.id)} />
            ))}
          </div>
        </section>
      )}
      {!camuShown.length && !onlyHere.length && <p className="py-6 text-center text-[13.5px] text-muted">None of these yet.</p>}
      <TeachCamu />
      <PassSheet
        p={current}
        onClose={() => {
          setOpenId(null);
          onFocusDone();
        }}
      />
      <CamuPassSheet c={openCamu} onClose={() => setOpenCamu(null)} />
    </div>
  );
}

/** Newest first, under the month they were for. */
function byMonth(list: CamuPass[]): [string, CamuPass[]][] {
  const out: [string, CamuPass[]][] = [];
  for (const c of list) {
    const m = new Date(`${c.fromDate}T12:00:00`).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
    const last = out[out.length - 1];
    if (last && last[0] === m) last[1].push(c);
    else out.push([m, [c]]);
  }
  return out;
}

/** History's status groups, in the order the chips show. */
type StatusGroup = "submitted" | "approved" | "running" | "completed" | "cancelled" | "rejected" | "notsent";
const GROUPS: StatusGroup[] = ["submitted", "approved", "running", "completed", "cancelled", "rejected", "notsent"];
const GROUP_LABEL: Record<StatusGroup, string> = {
  submitted: "Submitted",
  approved: "Approved",
  running: "Running",
  completed: "Completed",
  cancelled: "Cancelled",
  rejected: "Rejected",
  notsent: "Not sent",
};
const camuGroup = (c: CamuPass): StatusGroup =>
  c.state === "applied" ? "submitted" : c.state === "out" ? "running" : c.state === "back" ? "completed" : c.state;
const localGroup = (p: PassRecord): StatusGroup =>
  p.status === "saved" ? "notsent" : p.status === "applied" ? "submitted" : p.status;

function Count({ label, value, tone = "accent" }: { label: string; value: number; tone?: "accent" | "amber" | "teal" }) {
  const t = { accent: "#9a4d1f", amber: "#e8772e", teal: "#227a8a" }[tone];
  return (
    <div className="tile-tint rounded-2xl px-3 py-2.5" style={{ "--tint": t } as React.CSSProperties}>
      <p className="font-display text-[24px] leading-none font-extrabold tnum" style={{ color: t }}>
        {value}
      </p>
      <p className="mt-1 text-[11.5px] font-bold text-muted">{label}</p>
    </div>
  );
}
