"use client";

import { useState } from "react";
import { dayOf, growth, pctOf } from "@/lib/adminApi";
import { Cohorts, Funnel } from "./charts";
import { useData } from "./data";
import { Fresh, Metric, Metrics, Panel, Seg, Waiting, fmt, many } from "./parts";

export function Growth() {
  const [days, setDays] = useState<"30" | "90" | "0">("30");
  const g = useData(`growth ${days}`, () => growth(Number(days)));
  const d = g.data;
  const back = (n: number, of: number) => (of ? `${pctOf(n, of)}%` : "–");
  const note = (n: number, of: number) => (of ? `${fmt(n)} of ${fmt(of)}` : "Nobody joined long enough ago");
  return (
    <div className="ad-stack">
      <div className="ad-sub mb-0! justify-between">
        <Seg label="Joined in" value={days} onChange={setDays} options={[["30", "Last 30 days"], ["90", "90 days"], ["0", "Ever"]]} />
        <Fresh {...g} />
      </div>
      {!d ? (
        <Waiting of={g} heights={[120, 380, 320]} />
      ) : (
        <>
          <Metrics>
            <Metric label="Came back the next day" value={back(d.returns.d1, d.returns.d1_n)} note={note(d.returns.d1, d.returns.d1_n)} />
            <Metric label="Came back that week" value={back(d.returns.w1, d.returns.w1_n)} note={note(d.returns.w1, d.returns.w1_n)} />
            <Metric label="Still here after a month" value={back(d.returns.m1, d.returns.m1_n)} note={note(d.returns.m1, d.returns.m1_n)} />
            <Metric label="Stayed since last week" value={back(d.churn.retained, d.churn.retained + d.churn.churned)} note={`${many(d.churn.churned, "student")} went quiet`} />
          </Metrics>
          <div className="ad-two">
            <Panel title="How far new students get" sub={days === "0" ? "Everyone who ever joined" : `Who joined in the last ${days} days`}>
              <Funnel
                steps={[
                  { label: "Made an account", value: d.funnel.signed_up },
                  { label: "Gave a name", value: d.funnel.named },
                  { label: "Confirmed with MyCamu", value: d.funnel.verified },
                  { label: "See their attendance", value: d.funnel.camu },
                  { label: "Get notifications", value: d.funnel.notif },
                  { label: "Made an outpass", value: d.funnel.outpass },
                  { label: "Active this week", value: d.funnel.active7 },
                ]}
              />
            </Panel>
            <Panel title={`${many(d.churn.active, "student")} active this week`} sub="Where they came from">
              <Funnel
                steps={[
                  { label: "Active this week", value: d.churn.active },
                  { label: "Here last week too", value: d.churn.retained },
                  { label: "New this week", value: d.churn.new_users },
                  { label: "Came back after a break", value: d.churn.resurrected },
                ]}
              />
            </Panel>
          </div>
          <Panel title="Do they stay?" sub="Of the students who joined in a week, how many still opened DockIn in the weeks after">
            {d.cohorts.length ? <Cohorts rows={d.cohorts} labelOf={dayOf} /> : <p className="text-muted">There is not enough history yet.</p>}
          </Panel>
        </>
      )}
    </div>
  );
}
