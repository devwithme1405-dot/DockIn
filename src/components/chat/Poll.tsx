"use client";

import { useState } from "react";
import { BarChart3, Check, Plus, X } from "lucide-react";
import { Avatar, cx, Sheet } from "@/components/ui";
import { chatMe, type ChatMessage, type ChatPerson, usePollVotes, votePoll } from "@/lib/chat";

export function PollCard({ m, people }: { m: ChatMessage; people: Map<string, ChatPerson> }) {
  const votes = usePollVotes(m.id);
  const me = chatMe();
  const [who, setWho] = useState(false);
  const opts = m.data?.options ?? [];
  const total = votes.length;
  const myChoice = votes.find((v) => v.userId === me)?.choice;
  return (
    <div className="py-0.5">
      <p className="flex items-center gap-2 text-[15.5px] font-extrabold">
        <BarChart3 size={18} className="shrink-0 text-mess" /> {m.data?.question}
      </p>
      <div className="mt-2.5 space-y-2.5 border-t border-card-edge/70 pt-2.5">
        {opts.map((o, i) => {
          const n = votes.filter((v) => v.choice === i).length;
          const pct = total ? Math.round((n / total) * 100) : 0;
          const picked = myChoice === i;
          return (
            <button
              key={i}
              onClick={(e) => {
                e.stopPropagation();
                void votePoll(m.id, i);
              }}
              className="flex w-full items-center gap-2.5 text-left"
            >
              <span
                className={cx(
                  "grid size-5 shrink-0 place-items-center rounded-full border-2",
                  picked ? "border-orange bg-orange text-white" : "border-card-edge",
                )}
              >
                {picked && <Check size={12} strokeWidth={3.5} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2 text-[14px] font-semibold">
                  <span className="truncate">{o}</span>
                  <span className="tnum text-[12.5px] text-muted">{n}</span>
                </span>
                <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-surface-2">
                  <span className="block h-full rounded-full bg-orange transition-[width] duration-300" style={{ width: `${pct}%` }} />
                </span>
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-2.5 flex items-center justify-between text-[12px] text-muted">
        <span>
          {total} {total === 1 ? "vote" : "votes"}
        </span>
        {total > 0 && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              setWho(true);
            }}
            className="font-bold text-mess"
          >
            View votes
          </button>
        )}
      </p>
      <Sheet open={who} onClose={() => setWho(false)} title={m.data?.question ?? "Votes"}>
        <div className="space-y-4 pb-2">
          {opts.map((o, i) => {
            const voters = votes.filter((v) => v.choice === i);
            return (
              <div key={i}>
                <p className="mb-1.5 text-[13px] font-bold text-muted">
                  {o} · {voters.length}
                </p>
                {voters.length === 0 ? (
                  <p className="text-[13px] text-muted">Nobody yet</p>
                ) : (
                  <ul className="space-y-1.5">
                    {voters.map((v) => {
                      const p = people.get(v.userId);
                      return (
                        <li key={v.userId} className="flex items-center gap-2.5 text-[14.5px]">
                          <Avatar name={p?.name ?? "Someone"} avatar={p?.avatar} size={28} />
                          {v.userId === me ? "You" : (p?.name ?? "Someone")}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      </Sheet>
    </div>
  );
}

export function PollForm({ onSend }: { onSend: (p: { question: string; options: string[] }) => void }) {
  const [q, setQ] = useState("");
  const [opts, setOpts] = useState(["", ""]);
  const ready = q.trim() && opts.filter((o) => o.trim()).length >= 2;
  const input =
    "h-12 w-full rounded-2xl border-[1.5px] border-card-edge bg-card px-4 text-[15px] outline-none focus:border-orange";
  return (
    <div className="space-y-2.5 pb-1">
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask something — e.g. Kal class chal rahe?" className={input} autoFocus />
      {opts.map((o, i) => (
        <div key={i} className="flex gap-2">
          <input
            value={o}
            onChange={(e) => setOpts(opts.map((x, j) => (j === i ? e.target.value : x)))}
            placeholder={`Option ${i + 1}`}
            className={input}
          />
          {opts.length > 2 && (
            <button onClick={() => setOpts(opts.filter((_, j) => j !== i))} aria-label="Remove option" className="grid size-12 shrink-0 place-items-center rounded-2xl bg-surface-2">
              <X size={16} />
            </button>
          )}
        </div>
      ))}
      {opts.length < 6 && (
        <button onClick={() => setOpts([...opts, ""])} className="flex items-center gap-1.5 px-1 text-[14px] font-bold text-mess">
          <Plus size={16} /> Add option
        </button>
      )}
      <button
        disabled={!ready}
        onClick={() => onSend({ question: q.trim(), options: opts.map((o) => o.trim()).filter(Boolean) })}
        className="btn-leather mt-1 h-12 w-full rounded-2xl text-[15.5px] disabled:opacity-50"
      >
        Send poll
      </button>
    </div>
  );
}
