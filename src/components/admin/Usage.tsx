"use client";

import { useState } from "react";
import { Sparkles } from "lucide-react";
import { ago, dayOf, eventLabel, features, pctOf, social } from "@/lib/adminApi";
import { BarList, Bars, Spark } from "./charts";
import { useData } from "./data";
import { Failed, Fresh, Meter, Metric, Metrics, Nothing, Panel, Seg, Waiting, fmt, many } from "./parts";

const WHY: Record<string, string> = {
  refused: "MyCamu said no",
  "not-sendable": "Something was missing",
  "not-ready": "MyCamu was not connected",
  web: "On the website",
  web_only: "On the website",
  "old-app": "Old app",
  old_app: "Old app",
  "signed-out": "Signed out of MyCamu",
  signed_out: "Signed out of the LMS",
  network: "No network, or too slow",
  draft_only: "Kept as a draft",
  closed: "Already closed",
  locked: "Locked by the teacher",
  too_big: "File too big",
  paused: "Switched off here",
  other: "Something else",
  "?": "Not known",
};
const why = (m: Record<string, number>) =>
  Object.entries(m)
    .sort((a, b) => b[1] - a[1])
    .map(([k, n]) => ({ label: WHY[k] ?? k, value: n }));

export function Usage() {
  const [days, setDays] = useState<"7" | "30" | "90">("30");
  const f = useData(`usage ${days}`, () => features(Number(days)));
  const s = useData(`social ${days}`, () => social(Number(days)));
  const d = f.data;
  return (
    <div className="ad-stack">
      <div className="ad-sub mb-0! justify-between">
        <Seg label="Days" value={days} onChange={setDays} options={[["7", "7 days"], ["30", "30 days"], ["90", "90 days"]]} />
        <Fresh at={f.at} loading={f.loading} error={f.error} reload={() => Promise.all([f.reload(), s.reload()])} />
      </div>
      {!d ? (
        <Waiting of={f} heights={[120, 260, 260]} />
      ) : (
        <>
          <Metrics>
            <Metric label="Passes made" value={fmt(d.outpass.made)} note={`${fmt(d.outpass.dayout)} day out, ${fmt(d.outpass.leave)} leave`} />
            <Metric label="LMS hand-ins" value={fmt(d.lms.ok)} note={`by ${many(d.lms.users, "student")}`} />
            <Metric label="Messages" value={fmt(s.data?.messages)} note={s.data ? `by ${many(s.data.writers, "student")}` : undefined} />
            <Metric label="Notifications opened" value={`${pctOf(d.notifications.opened, d.notifications.delivered)}%`} note={`of ${fmt(d.notifications.delivered)} that arrived`} />
          </Metrics>

          <div className="ad-two">
            <Panel title="Outpass" sub={`${many(d.outpass.users, "student")} used it`}>
              <div className="grid gap-4">
                <Meter label="Reached MyCamu" n={d.outpass.sent_ok} of={d.outpass.sent_ok + d.outpass.sent_fail} />
                <Meter label="Approved with the parents' login" n={d.outpass.approved_ok} of={d.outpass.approved_ok + d.outpass.approved_fail} />
                <p className="text-[14px] text-muted">
                  {fmt(d.outpass.voice)} by voice, {fmt(d.outpass.mail)} warden mails, {fmt(d.outpass.cancelled)} cancelled
                </p>
                {d.outpass.sent_fail > 0 && <Reasons of={why(d.outpass.fail_codes)} title="Why some did not get through" />}
              </div>
            </Panel>
            <Panel title="LMS hand-in" sub="Assignments handed in from DockIn">
              <div className="grid gap-4">
                <Meter label="Went through" n={d.lms.ok} of={d.lms.ok + d.lms.fail} />
                {d.lms.fail > 0 ? <Reasons of={why(d.lms.reasons)} title="Why some did not" /> : <p className="text-[14px] text-muted">None failed.</p>}
              </div>
            </Panel>
          </div>

          <Panel title="Chat, snaps and the map" sub="Only how many. Never what was written, shown, or where anybody is">
            {!s.data ? (
              s.error ? <Failed error={s.error} retry={() => void s.reload()} /> : <div className="ad-bone h-[200px]" />
            ) : (
              <>
                <Bars what="Messages" height={170} values={s.data.series.map((p) => p.n)} labels={s.data.series.map((p) => dayOf(p.d))} />
                <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
                  {(
                    [
                      ["Friendships", s.data.friendships],
                      ["Groups", s.data.groups],
                      ["Can get snaps", s.data.snappers],
                      ["Snaps, last 2 days", s.data.snaps_2d],
                      ["Stories up now", s.data.stories],
                      ["Pairs on a streak", s.data.streak_pairs],
                      ["Have the map on", s.data.map_on],
                      ["On the map now", s.data.map_now],
                    ] as const
                  ).map(([k, n]) => (
                    <div key={k}>
                      <dt className="text-[14px] text-muted">{k}</dt>
                      <dd className="ad-num text-[22px] font-bold tracking-[-0.03em]">{fmt(n)}</dd>
                    </div>
                  ))}
                </dl>
              </>
            )}
          </Panel>

          <Panel title="Everything students do" sub="The line is the last 14 days" flush>
            {d.names.length ? (
              <div className="ad-list">
                {d.names.map((n) => {
                  const line = d.series.find((x) => x.name === n.name)?.points;
                  return (
                    <div key={n.name} className="ad-row">
                      <span className="grow">
                        <b className="block truncate">{eventLabel(n.name)}</b>
                        <small>
                          {many(n.users, "student")}, last {ago(n.last_at)}
                        </small>
                      </span>
                      <span className="w-24 max-sm:hidden">{line && <Spark values={line} />}</span>
                      <b className="ad-num w-16 text-right text-[17px]">{fmt(n.n)}</b>
                    </div>
                  );
                })}
              </div>
            ) : (
              <Nothing icon={<Sparkles size={19} />} title="Nothing counted yet" sub="It fills in as students use DockIn." />
            )}
          </Panel>
        </>
      )}
    </div>
  );
}

const Reasons = ({ of, title }: { of: { label: string; value: number }[]; title: string }) => (
  <div>
    <p className="mb-3 font-semibold">{title}</p>
    <BarList bad items={of} />
  </div>
);
