"use client";

import { useState, type ReactNode } from "react";
import { Bug, CheckCircle2, ChevronRight, Flag, Megaphone, Power, ShieldAlert } from "lucide-react";
import { ago, announcement, change, dayOf, flags, live, overview2, type FlagName, type Overview2 } from "@/lib/adminApi";
import { useAuto, useData } from "./data";
import { Bars, Spark } from "./charts";
import { feedLook } from "./feed";
import { Bones, Delta, Fresh, LiveDot, Meter, Metric, Metrics, Nothing, Panel, Row, Seg, Waiting, fmt, many } from "./parts";
import { go, openStudent } from "./route";

export const FLAG_NAME: Record<FlagName, string> = { outpass: "Outpass", self_approval: "Parents login", lms_submit: "LMS hand-in", voice: "Voice outpass", map: "Campus map", snaps: "Snaps" };

const COUNTS = [
  ["active", "Active"],
  ["signups", "Sign-ups"],
  ["messages", "Messages"],
  ["outpass", "Outpasses"],
  ["errors", "Errors"],
] as const;
type Count = (typeof COUNTS)[number][0];
const SAYS: Record<Count, (n: string) => string> = {
  active: (n) => `${n} students a day on average`,
  signups: (n) => `${n} new students`,
  messages: (n) => `${n} messages sent`,
  outpass: (n) => `${n} passes made`,
  errors: (n) => `${n} errors on students' phones`,
};

export function Home() {
  const o = useData("overview", overview2);
  useAuto(o.reload, 60_000);
  const [count, setCount] = useState<Count>("active");
  const [span, setSpan] = useState<"7" | "14" | "30">("30");
  if (!o.data) return <Waiting of={o} heights={[120, 190, 330]} />;
  const d = o.data;
  const all = d.series;
  const last = (k: Count, n = 14) => all.slice(-n).map((p) => p[k]);
  // How the number of students grew over the month.
  const joined = all.map((p) => p.signups);
  const grown = joined.map((_, i) => joined.slice(0, i + 1).reduce((x, y) => x + y, 0));
  const days = all.slice(-Number(span));
  const sum = days.reduce((a, p) => a + p[count], 0);
  const before = all.slice(-2 * Number(span), -Number(span)).reduce((a, p) => a + p[count], 0);

  return (
    <div className="ad-stack">
      <div className="ad-sub mb-0!">
        <span className="inline-flex items-center gap-2">
          <LiveDot on={d.online_5m > 0} /> {d.online_5m ? `${fmt(d.online_5m)} in DockIn right now` : "Nobody in DockIn this minute"}
        </span>
        <Fresh {...o} />
      </div>

      <NeedsYou o={d} />

      <Metrics>
        <Metric label="Active today" value={fmt(d.dau)} note={<Delta now={d.dau} was={d.dau_yday} than="from yesterday" />} spark={<Spark values={last("active")} />} onClick={() => go("growth")} />
        <Metric label="Signed up today" value={fmt(d.signups_today)} note={`${fmt(d.signups_yday_sofar)} by now yesterday`} spark={<Spark values={last("signups")} />} onClick={() => go("students", "new")} />
        <Metric label="Students" value={fmt(d.users)} note={`${fmt(d.signups_7d)} joined this week`} spark={<Spark values={grown} />} onClick={() => go("students")} />
        <Metric label="Errors, 24 h" value={fmt(d.errors_24h)} tone={d.errors_24h > 20 ? "bad" : undefined} note={d.errors_24h ? <Delta bad now={d.errors_24h} was={d.errors_prev24h} than="from the day before" /> : "All quiet"} spark={<Spark values={last("errors")} bad />} onClick={() => go("health")} />
      </Metrics>

      <Panel
        title={SAYS[count](fmt(count === "active" ? Math.round(sum / days.length) : sum))}
        sub={Number(span) < 30 ? <Delta now={sum} was={before} bad={count === "errors"} than={`from the ${span} days before`} /> : "Last 30 days"}
        action={
          <span className="max-sm:hidden">
            <Seg label="Days" value={span} onChange={setSpan} options={[["7", "7 days"], ["14", "14 days"], ["30", "30 days"]]} />
          </span>
        }
      >
        <div className="mb-4 flex flex-wrap gap-2">
          <Seg label="What to count" value={count} onChange={setCount} options={COUNTS} />
          <span className="sm:hidden">
            <Seg label="Days" value={span} onChange={setSpan} options={[["7", "7 d"], ["14", "14 d"], ["30", "30 d"]]} />
          </span>
        </div>
        <Bars what={COUNTS.find(([k]) => k === count)![1]} bad={count === "errors"} values={days.map((p) => p[count])} labels={days.map((p) => dayOf(p.d))} />
      </Panel>

      <div className="ad-two">
        <Panel title="Set up and staying" sub={`Of the ${fmt(d.seen)} students who have opened DockIn`}>
          <div className="grid gap-4">
            <Meter label="Opened it this month" n={d.mau} of={d.seen} />
            <Meter label="Opened it this week" n={d.wau} of={d.seen} />
            <Meter label="MyCamu connected" n={d.camu} of={d.seen} />
            <Meter label="Notifications on" n={d.notif_on} of={d.seen} />
            <Meter label="LMS connected" n={d.lms} of={d.seen} />
            <Meter label="On the Android app" n={d.android} of={d.seen} note={`${fmt(d.android)}, ${fmt(d.web)} on the web`} />
          </div>
        </Panel>
        <JustNow />
      </div>
    </div>
  );
}

/** What waits for a person, each leading to where it is dealt with. Empty on a good day. */
function NeedsYou({ o }: { o: Overview2 }) {
  const f = useData("flags", flags);
  const a = useData("announcement", announcement);
  const list: { key: string; icon: ReactNode; tone: "bad" | "warn" | "accent"; title: string; sub: string; to: () => void }[] = [];
  const more = change(o.errors_24h, o.errors_prev24h) ?? 0;
  if (o.errors_24h >= 20 && (more > 40 || o.errors_prev24h === 0))
    list.push({ key: "err", icon: <Bug size={19} />, tone: "bad", title: `Errors jumped to ${fmt(o.errors_24h)}`, sub: `${many(o.error_users_24h, "student")} hit one in the last day`, to: () => go("health") });
  if (o.reports_open) list.push({ key: "rep", icon: <Flag size={19} />, tone: "bad", title: `${many(o.reports_open, "report")} to look at`, sub: "Students flagged these messages", to: () => go("safety", "reports") });
  if (o.identity_issues_7d)
    list.push({ key: "idn", icon: <ShieldAlert size={19} />, tone: "warn", title: `${many(o.identity_issues_7d, "account")} tried someone else's MyCamu`, sub: "In the last 7 days", to: () => go("safety", "disputes") });
  const off = f.data ? (Object.keys(FLAG_NAME) as FlagName[]).filter((k) => !f.data![k]) : [];
  if (off.length) list.push({ key: "off", icon: <Power size={19} />, tone: "warn", title: `${off.map((k) => FLAG_NAME[k]).join(", ")} switched off`, sub: "For every student, until it is switched on", to: () => go("control") });
  if (a.data?.text) list.push({ key: "ann", icon: <Megaphone size={19} />, tone: "accent", title: "A banner is showing on Today", sub: a.data.text, to: () => go("notify", "banner") });
  return (
    <section className="ad-panel" aria-label="Needs you">
      {list.length ? (
        <div className="ad-list">
          {list.map((l) => (
            <Row key={l.key} icon={l.icon} tone={l.tone} title={l.title} sub={l.sub} onClick={l.to} right={<ChevronRight size={18} className="text-muted" />} />
          ))}
        </div>
      ) : (
        <Row icon={<CheckCircle2 size={19} />} tone="good" title="Nothing needs you" sub={`No open reports, no disputes, ${o.errors_24h ? `${fmt(o.errors_24h)} errors a day is normal` : "no errors today"}`} />
      )}
    </section>
  );
}

function JustNow() {
  const l = useData("live", () => live(120));
  const rows = (l.data?.feed ?? []).filter((f) => f.kind !== "open").slice(0, 7);
  return (
    <Panel
      flush
      title="Just now"
      action={
        <button type="button" className="ad-btn small bare" onClick={() => go("live")}>
          See all
        </button>
      }
    >
      {!l.data ? (
        l.error ? <p className="px-5 pb-5 text-muted">{l.error}</p> : <div className="p-4"><Bones heights={[220]} /></div>
      ) : rows.length ? (
        <div className="ad-list">
          {rows.map((f, i) => {
            const k = feedLook(f);
            return <Row key={i} icon={<k.icon size={18} />} tone={k.tone} title={f.name || f.username || "Someone"} sub={k.says} right={<time className="text-[13.5px] text-muted">{ago(f.at)}</time>} onClick={f.user_id ? () => openStudent(f.user_id!) : undefined} />;
          })}
        </div>
      ) : (
        <Nothing icon={<CheckCircle2 size={19} />} title="Quiet for now" sub="Sign-ups, passes and errors show up here." />
      )}
    </Panel>
  );
}
