"use client";

import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { ArrowLeft, BarChart3, Coffee, Eye, ListChecks, Lock, Plane, Send } from "lucide-react";
import { useStatsSnapshot } from "@/components/StatsPublisher";
import { AttendanceTab } from "@/components/compare/AttendanceTab";
import { FreeTab, FreeTabV3 } from "@/components/compare/FreeTab";
import { TasksTab } from "@/components/compare/TasksTab";
import { TripTab } from "@/components/compare/TripTab";
import { type Person, Switch, type Tab, TabIntro } from "@/components/compare/parts";
import { Avatar, cx, useToast } from "@/components/ui";
import { useBackClose } from "@/lib/backClose";
import { directThread, sendMessage, useChatMe } from "@/lib/chat";
import { useFriendStats } from "@/lib/friendStats";
import { getProfile, saveProfile } from "@/lib/repo";
import type { Friend } from "@/lib/types";
import { usePreview } from "@/lib/v3/flags";

/**
 * Compare with friends: attendance side by side (overall and per subject), who
 * has done which shared task and who still has work pending, a trip planner
 * that shows what a few days off does to everyone's numbers, and who is free
 * right now. Everyone only appears with what they chose to share.
 */
export function ComparePanel({
  friends,
  onClose,
  startOnSharing = false,
  onTop = false,
}: {
  friends: Friend[];
  onClose: () => void;
  /** Opened from a friend's invite: start on the sharing switches. */
  startOnSharing?: boolean;
  /** Shown over an open chat (back returns to the chat). */
  onTop?: boolean;
}) {
  useBackClose(true, onClose);
  const toast = useToast();
  const me = useChatMe();
  const profile = useLiveQuery(() => getProfile(), []);
  const mine = useStatsSnapshot(true);
  const stats = useFriendStats();
  const [tab, setTab] = useState<Tab>("attendance");
  const v3 = usePreview();
  const [editing, setEditing] = useState(startOnSharing);
  const share = profile?.shareStats ?? { attendance: false, tasks: false, schedule: false };
  const sharingAny = share.attendance || share.tasks || share.schedule;

  const people: Person[] = useMemo(() => {
    const list: Person[] = [
      { id: me ?? "me", name: "You", avatar: profile?.avatar, me: true, s: mine ?? null },
      ...friends.map((f) => ({ id: f.id, name: f.name, avatar: f.avatar, me: false, s: stats?.get(f.id) ?? null })),
    ];
    return list;
  }, [me, profile?.avatar, mine, friends, stats]);
  const silent = people.filter((p) => !p.me && !p.s);

  async function setShare(patch: Partial<typeof share>) {
    setEditing(true); // keep the card open while choosing
    await saveProfile({ shareStats: { ...share, ...patch } });
  }

  async function nudge(p: Person) {
    if (!me) return;
    try {
      // A card with a button that takes them straight to the sharing switches.
      await sendMessage(directThread(me, p.id), "Compare pe aaja 😄 — turn on sharing, phir dekhte hain kiski attendance zyada hai", { invite: "compare" });
      toast.show(`Asked ${p.name.split(" ")[0]}`);
    } catch {
      toast.show("Could not send that.");
    }
  }

  const TABS: [Tab, string, typeof BarChart3][] = [
    ["attendance", "Attendance", BarChart3],
    ["tasks", "Tasks", ListChecks],
    ["trip", "Trip plan", Plane],
    ["free", "Free now", Coffee],
  ];

  return (
    <div className={cx("paper-page fixed inset-0 flex flex-col", onTop ? "z-[60]" : "z-[46]")} role="dialog" aria-label="Compare">
      <header className="solid-bar rounded-none border-x-0 border-t-0 pt-[max(0.4rem,var(--sat))]">
        <div className="flex items-center gap-1.5 px-1.5 pb-1">
          <button onClick={onClose} aria-label="Back" className="grid size-11 place-items-center rounded-full active:bg-surface-2">
            <ArrowLeft size={23} />
          </button>
          <div className="min-w-0 flex-1">
            <p className="text-[18px] leading-tight font-extrabold">Compare with friends</p>
            <p className="text-[12px] text-muted">You and {friends.length} friend{friends.length === 1 ? "" : "s"} · only what each person shares</p>
          </div>
          <button onClick={() => setEditing((v) => !v)} aria-label="What I share" className="flex h-9 items-center gap-1.5 rounded-full bg-surface-2 px-3 text-[12.5px] font-bold">
            {sharingAny ? <Eye size={15} /> : <Lock size={15} />} {sharingAny ? "Sharing" : "Private"}
          </button>
        </div>
        <nav className="no-scrollbar flex gap-1.5 overflow-x-auto px-3 pb-2.5 [scrollbar-width:none]" aria-label="Compare sections">
          {TABS.map(([id, label, Icon]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              aria-current={tab === id ? "page" : undefined}
              className={cx(
                "flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-bold transition-colors",
                tab === id ? "bg-[#3b2416] text-[#fff6ea] dark:bg-[#f0d2ab] dark:text-[#2a1608]" : "bg-surface-2 text-muted",
              )}
            >
              <Icon size={14} /> {label}
            </button>
          ))}
        </nav>
      </header>

      <div className="flex-1 overflow-y-auto overscroll-contain px-4 pt-3 pb-12">
        {(editing || !sharingAny) && (
          <section id="compare-sharing" className={cx("form-card anim-pop mb-3", startOnSharing && "ring-2 ring-[#d9772b]/60")}>
            <div className="flex items-start gap-2">
              <p className="flex-1 text-[15px] font-extrabold">{sharingAny ? "What your friends can see" : "Turn on sharing to start comparing"}</p>
              {sharingAny && (
                <button onClick={() => setEditing(false)} className="h-8 rounded-full bg-surface-2 px-3 text-[12.5px] font-bold">
                  Done
                </button>
              )}
            </div>
            <p className="mt-0.5 text-[12.5px] text-muted">Only friends you&apos;ve accepted see this — never anyone else. Turn something off and it disappears for them instantly.</p>
            <div className="mt-3 space-y-2">
              {(
                [
                  ["attendance", "Attendance", "Your overall % and each subject's"],
                  ["tasks", "Tasks & deadlines", "How much is pending, and which shared tasks you've finished"],
                  ["schedule", "Timetable", "Lets friends plan trips with you and see when you're free"],
                ] as const
              ).map(([k, title, sub]) => (
                <label key={k} className="field flex items-center gap-3 px-3.5 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14.5px] font-bold">{title}</span>
                    <span className="block text-[12px] text-muted">{sub}</span>
                  </span>
                  <Switch on={share[k]} onChange={(v) => void setShare({ [k]: v })} label={title} />
                </label>
              ))}
            </div>
          </section>
        )}

        <TabIntro tab={tab} />
        {tab === "attendance" && <AttendanceTab people={people} target={profile?.target ?? 75} />}
        {tab === "tasks" && <TasksTab people={people} />}
        {tab === "trip" && <TripTab people={people} />}
        {tab === "free" && (v3 ? <FreeTabV3 people={people} /> : <FreeTab people={people} />)}

        {silent.length > 0 && (
          <section className="mt-5">
            <h2 className="mb-1 text-[12.5px] font-extrabold tracking-wide text-muted uppercase">Not sharing yet</h2>
            <p className="mb-2 text-[12.5px] text-muted">Send them a nudge — they show up here once they turn sharing on.</p>
            <ul className="space-y-1.5">
              {silent.map((p) => (
                <li key={p.id} className="account-card flex items-center gap-3 rounded-2xl px-3 py-2">
                  <Avatar name={p.name} avatar={p.avatar} size={36} />
                  <span className="min-w-0 flex-1 truncate text-[14.5px] font-semibold">{p.name}</span>
                  <button onClick={() => void nudge(p)} className="btn-connect flex h-8 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-bold">
                    <Send size={13} /> Ask
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
