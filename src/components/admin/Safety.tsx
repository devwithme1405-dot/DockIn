"use client";

import { useState } from "react";
import { Ban, CheckCircle2, ChevronRight, IdCard, MessageSquareX, ShieldCheck } from "lucide-react";
import { ago, ban, identitySummary, reports, resolveReport, risk, SIGNAL_LABEL, students, type Report, type RiskRow, type SignalId } from "@/lib/adminApi";
import { Avatar, useToast } from "../ui";
import { useAuto, useData } from "./data";
import { Chips, Fresh, Meter, Nothing, Panel, Row, Seg, Tag, Waiting, fmt, many, useConfirm } from "./parts";
import { goTab, openStudent } from "./route";
import { riskTone } from "./studentBits";
import { Suspend } from "./StudentPanel";

const TABS = ["reports", "flagged", "disputes", "suspended"] as const;
type Tab = (typeof TABS)[number];

/** Reports, accounts that stand out, MyCamu disputes, and who is suspended. */
export function Safety({ tab: asked, open, onChanged }: { tab: string; open: number; onChanged: () => void }) {
  const tab: Tab = TABS.find((t) => t === asked) ?? "reports";
  return (
    <div className="ad-stack">
      <div>
        <Seg label="Safety" value={tab} onChange={goTab} options={[["reports", "Reports", open || undefined], ["flagged", "Suspicious"], ["disputes", "MyCamu"], ["suspended", "Suspended"]]} />
      </div>
      {tab === "reports" ? <Reports onChanged={onChanged} /> : tab === "flagged" ? <Flagged /> : tab === "disputes" ? <Disputes /> : <Suspended />}
    </div>
  );
}

// ------------------------------------------------------------------ reports

function Reports({ onChanged }: { onChanged: () => void }) {
  const [which, setWhich] = useState<"open" | "actioned" | "dismissed">("open");
  const list = useData(`reports ${which}`, () => reports(which));
  useAuto(list.reload, 60_000);
  return (
    <>
      <Chips label="Which reports" value={which} onChange={setWhich} options={[["open", "To look at"], ["actioned", "Dealt with"], ["dismissed", "Dismissed"]]} />
      {!list.data ? (
        <Waiting of={list} heights={[210, 210]} />
      ) : list.data.length === 0 ? (
        <section className="ad-panel">
          <Nothing icon={<ShieldCheck size={19} />} title={which === "open" ? "No reports waiting" : "None"} sub={which === "open" ? "When a student reports a message it comes here." : undefined} />
        </section>
      ) : (
        <div className="grid items-start gap-3.5 lg:grid-cols-2">
          {list.data.map((r) => (
            <ReportCard key={r.id} r={r} done={() => (void list.reload(), onChanged())} />
          ))}
        </div>
      )}
    </>
  );
}

function ReportCard({ r, done }: { r: Report; done: () => void }) {
  const toast = useToast();
  const { confirm, node } = useConfirm();
  const [busy, setBusy] = useState(false);
  const [stopping, setStopping] = useState(false);
  const name = r.target_name || r.target_username;
  async function act(what: () => Promise<unknown>, said: string) {
    setBusy(true);
    try {
      await what();
      toast.show(said);
      done();
    } catch (e) {
      toast.show((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <article className="ad-panel" aria-label={`Report about ${name}`}>
      {node}
      <div className="p-[18px]">
        <p className="flex items-start justify-between gap-3">
          <b className="text-[16.5px] leading-snug">{r.reason}</b>
          <time className="flex-none text-[13.5px] text-muted">{ago(r.created_at)}</time>
        </p>
        {r.excerpt && <blockquote className="mt-3 max-h-40 overflow-y-auto rounded-2xl rounded-tl-md bg-surface-2 px-4 py-3 break-words whitespace-pre-wrap">{r.excerpt}</blockquote>}
      </div>
      <div className="border-t border-line">
        <button type="button" className="ad-row" onClick={() => openStudent(r.target)}>
          <Avatar name={name} size={38} />
          <span className="grow">
            <b className="block truncate">{name}</b>
            <small>{r.target_reports > 1 ? `Reported ${r.target_reports} times in all` : "First report"}, this one by {r.reporter_name || "a student"}</small>
          </span>
          {r.target_banned && <Tag tone="bad">Suspended</Tag>}
          <ChevronRight size={18} className="text-muted" />
        </button>
      </div>
      {r.status === "open" && (
        <div className="flex flex-wrap gap-2 border-t border-line p-3">
          <button type="button" className="ad-btn small flex-1" disabled={busy} onClick={() => void act(() => resolveReport(r.id, "dismiss"), "Dismissed")}>
            Dismiss
          </button>
          <button
            type="button"
            className="ad-btn small flex-1"
            disabled={busy || !r.message_id}
            onClick={async () => {
              if (await confirm("Remove this message?", "It disappears for everyone in the chat. This cannot be undone.", "Remove")) void act(() => resolveReport(r.id, "delete_message"), "Removed for everyone");
            }}
          >
            <MessageSquareX size={16} /> Remove
          </button>
          <button type="button" className="ad-btn small danger flex-1" disabled={busy || r.target_banned} onClick={() => setStopping(true)}>
            <Ban size={16} /> Suspend
          </button>
        </div>
      )}
      {stopping && (
        <Suspend
          name={name.split(" ")[0]}
          reason={r.reason}
          onClose={() => setStopping(false)}
          onYes={(reason, days) => {
            setStopping(false);
            void act(async () => {
              await ban(r.target, reason, days);
              await resolveReport(r.id, "actioned");
            }, `${name} is suspended`);
          }}
        />
      )}
    </article>
  );
}

// ------------------------------------------------------------------ accounts that stand out

function Flagged() {
  const d = useData("risk", () => risk(1, 500));
  const [sign, setSign] = useState<"all" | SignalId>("all");
  const [limit, setLimit] = useState(40);
  if (!d.data) return <Waiting of={d} heights={[44, 460]} />;
  const r = d.data;
  const rows = sign === "all" ? r.rows : r.rows.filter((x) => x.signals.some((s) => s.id === sign));
  const signs = (Object.entries(r.by_signal) as [SignalId, number][]).sort((a, b) => b[1] - a[1]);
  return (
    <>
      <div className="ad-sub mb-0!">
        <span>
          <b className="text-text">{fmt(r.high)}</b> high, <b className="text-text">{fmt(r.medium)}</b> worth a look, of {fmt(r.checked)} accounts
        </span>
        <Fresh {...d} />
      </div>
      <Chips label="Which sign" value={sign} onChange={setSign} options={[["all", "All"], ...signs.map(([id, n]) => [id, SIGNAL_LABEL[id], n] as const)]} />
      <section className="ad-panel">
        {rows.length ? (
          <div className="ad-list">
            {rows.slice(0, limit).map((x) => (
              <Account key={x.id} x={x} />
            ))}
          </div>
        ) : (
          <Nothing icon={<ShieldCheck size={19} />} title="Nobody stands out" />
        )}
      </section>
      {rows.length > limit && (
        <button type="button" className="ad-btn justify-self-center" onClick={() => setLimit((l) => l + 40)}>
          Show more
        </button>
      )}
      <p className="text-[14px] text-muted">The score adds up plain facts: 50 and more is high. It is a reason to look, not a proof.</p>
    </>
  );
}

const Account = ({ x }: { x: RiskRow }) => (
  <button type="button" className="ad-row items-start!" onClick={() => openStudent(x.id)}>
    <Avatar name={x.name || x.username} size={40} />
    <span className="grow">
      <b className="block truncate">{x.name || x.username}</b>
      {x.signals.slice(0, 2).map((s) => (
        <small key={s.id} className="whitespace-normal!">
          {s.text}
        </small>
      ))}
      {x.signals.length > 2 && <small>and {many(x.signals.length - 2, "more thing", "more things")}</small>}
    </span>
    <span className="flex flex-col items-end gap-1">
      <Tag tone={riskTone(x.score)}>{x.score}</Tag>
      {x.banned && <Tag tone="bad">Suspended</Tag>}
    </span>
  </button>
);

// ------------------------------------------------------------------ whose MyCamu is it

const KIND: Record<string, [string, "bad" | "warn" | undefined]> = { conflict: ["Dispute", "bad"], renamed_holder: ["Given back", "warn"], already_linked: ["Second account", undefined], reset: ["Undone", undefined] };

function Disputes() {
  const d = useData("identity", identitySummary);
  if (!d.data) return <Waiting of={d} heights={[120, 360]} />;
  const s = d.data;
  return (
    <>
      <Panel title="Confirmed with MyCamu" sub="A username is an enrollment number only once the student's own MyCamu says so">
        <Meter label="Students confirmed" n={s.verified} of={s.users} />
        {s.unverified_named > 0 && <p className="mt-3 text-[14px] text-muted">{many(s.unverified_named, "account")} lost a username that belonged to someone else.</p>}
      </Panel>
      <Panel title="Disputes" flush>
        {s.events.length ? (
          <div className="ad-list">
            {s.events.map((e, i) => {
              const [label, tone] = KIND[e.kind] ?? [e.kind, undefined];
              return (
                <Row
                  key={i}
                  icon={<IdCard size={18} />}
                  tone={tone}
                  title={e.enrollment}
                  sub={
                    e.kind === "renamed_holder"
                      ? `Went to its owner. The other account is now ${String(e.detail?.new_username ?? "renamed")}`
                      : e.kind === "conflict"
                        ? `Confirmed by one MyCamu, claimed by another (${e.username ?? "a new sign-up"})`
                        : e.kind === "reset"
                          ? `${e.username ?? "An account"} was asked to confirm again`
                          : "A second DockIn account tried the same MyCamu"
                  }
                  right={
                    <span className="flex flex-col items-end gap-1 text-[13.5px] text-muted">
                      <Tag tone={tone}>{label}</Tag>
                      {ago(e.at)}
                    </span>
                  }
                />
              );
            })}
          </div>
        ) : (
          <Nothing icon={<CheckCircle2 size={19} />} title="No disputes" />
        )}
      </Panel>
    </>
  );
}

// ------------------------------------------------------------------ suspended

function Suspended() {
  const d = useData("students banned", () => students("", "banned", "recent", 200));
  if (!d.data) return <Waiting of={d} heights={[260]} />;
  return (
    <section className="ad-panel">
      {d.data.rows.length ? (
        <div className="ad-list">
          {d.data.rows.map((u) => (
            <button key={u.id} type="button" className="ad-row" onClick={() => openStudent(u.id)}>
              <Avatar name={u.name || u.username} avatar={u.avatar ?? undefined} size={40} />
              <span className="grow">
                <b className="block truncate">{u.name || u.username}</b>
                <small>{u.ban_reason}</small>
              </span>
              <span className="text-right text-[13.5px] text-muted">{u.ban_until ? `until ${new Date(u.ban_until).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}` : "until lifted"}</span>
            </button>
          ))}
        </div>
      ) : (
        <Nothing icon={<CheckCircle2 size={19} />} title="Nobody is suspended" />
      )}
    </section>
  );
}
