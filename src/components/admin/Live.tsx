"use client";

import { useState } from "react";
import { Moon, Sparkles } from "lucide-react";
import { ago, clock, dayOf, live, type FeedItem, type FeedKind } from "@/lib/adminApi";
import { Avatar } from "../ui";
import { useAuto, useData, useTick } from "./data";
import { feedLook } from "./feed";
import { Chips, Fresh, LiveDot, Nothing, Panel, Row, Waiting, fmt } from "./parts";
import { openStudent } from "./route";

const KINDS = { all: null, people: ["signup", "identity"], used: ["event", "broadcast"], trouble: ["error", "report"], opens: ["open"] } satisfies Record<string, FeedKind[] | null>;
type Kind = keyof typeof KINDS;

export function Live() {
  const l = useData("live", () => live(120));
  useAuto(l.reload, 15_000);
  useTick(15_000);
  const [kind, setKind] = useState<Kind>("all");
  if (!l.data) return <Waiting of={l} heights={[130, 420]} />;
  const { online, feed } = l.data;
  const of = (k: Kind) => (KINDS[k] ? feed.filter((f) => (KINDS[k] as FeedKind[]).includes(f.kind)) : feed);
  const days: [string, FeedItem[]][] = [];
  for (const f of of(kind)) {
    const d = dayOf(f.at);
    if (days.at(-1)?.[0] === d) days.at(-1)![1].push(f);
    else days.push([d, [f]]);
  }
  const today = dayOf(l.data.at);
  return (
    <div className="ad-stack">
      <div className="ad-sub mb-0!">
        <span>As it happens</span>
        <Fresh {...l} />
      </div>
      <Panel title={<span className="flex items-center gap-2.5"><LiveDot on={online.length > 0} /> {online.length ? `${fmt(online.length)} here now` : "Nobody here now"}</span>} sub="Opened DockIn in the last 5 minutes" flush>
        {online.length ? (
          <ul className="flex gap-1 overflow-x-auto px-3 pt-1 pb-4">
            {online.map((u) => (
              <li key={u.user_id}>
                <button type="button" onClick={() => openStudent(u.user_id)} className="flex w-[78px] flex-col items-center gap-1.5 rounded-2xl px-1 py-2 hover:bg-surface-2" aria-label={u.name || u.username}>
                  <Avatar name={u.name || u.username} size={46} />
                  <span className="w-full truncate text-center text-[13.5px] font-semibold">{(u.name || u.username).split(" ")[0]}</span>
                  <span className="-mt-1.5 text-[12.5px] text-muted">{u.platform === "android" ? "App" : "Web"}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <Nothing icon={<Moon size={19} />} title="All quiet" sub="They show up here the moment they open it." />
        )}
      </Panel>
      <Chips label="What to show" value={kind} onChange={setKind} options={[["all", "Everything"], ["people", "New and confirmed", of("people").length], ["used", "Things done", of("used").length], ["trouble", "Trouble", of("trouble").length], ["opens", "Opens", of("opens").length]]} />
      {days.length === 0 ? (
        <section className="ad-panel">
          <Nothing icon={<Sparkles size={19} />} title="Nothing of this lately" />
        </section>
      ) : (
        days.map(([d, items]) => (
          <Panel key={d} title={d === today ? "Today" : d} flush>
            <div className="ad-list">
              {items.map((f, i) => {
                const k = feedLook(f);
                return (
                  <Row
                    key={`${f.at}${i}`}
                    icon={<k.icon size={18} />}
                    tone={k.tone}
                    title={f.name || f.username || "Someone"}
                    sub={k.says}
                    right={
                      <time className="text-right text-[13.5px] text-muted" title={ago(f.at)}>
                        {clock(f.at)}
                      </time>
                    }
                    onClick={f.user_id ? () => openStudent(f.user_id!) : undefined}
                  />
                );
              })}
            </div>
          </Panel>
        ))
      )}
    </div>
  );
}
