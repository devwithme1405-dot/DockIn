"use client";

import { useState, type ReactNode } from "react";
import { Ban, Bell, Bug, Check, CheckCircle2, Copy, Flag, LogOut, MoreHorizontal, RotateCcw, ShieldCheck, X } from "lucide-react";
import { ago, ban, clock, copyText, dayOf, eventLabel, forceSignOut, resetIdentity, SIGNAL_LABEL, stillBanned, unban, user360, type User360 } from "@/lib/adminApi";
import { Avatar, cx, useToast } from "../ui";
import { useData } from "./data";
import { identityLine } from "./feed";
import { Bones, Dialog, Drawer, Failed, Metric, Metrics, Nothing, Panel, Row, Seg, Tag, fmt, many, useConfirm } from "./parts";
import { closeStudent } from "./route";
import { riskTone } from "./studentBits";

type Tab = "about" | "activity" | "trouble";

/** One student, over whatever page one is on. */
export function StudentPanel({ id, owner, onNotify, onChanged }: { id: string; owner: boolean; onNotify: (u: { id: string; name: string }) => void; onChanged: () => void }) {
  const d = useData(`student ${id}`, () => user360(id));
  const u = d.data;
  return (
    <Drawer title="Student" onClose={closeStudent} inAddress>
      {!u ? (
        d.error ? <Failed error={d.error} retry={() => void d.reload()} /> : <Bones heights={[90, 46, 160, 240]} />
      ) : !u.user ? (
        <Nothing icon={<X size={19} />} title="This account is gone" sub="It was deleted by the student." />
      ) : (
        <Body u={u} id={id} owner={owner} onNotify={onNotify} changed={() => (void d.reload(), onChanged())} />
      )}
    </Drawer>
  );
}

function Body({ u, id, owner, onNotify, changed }: { u: User360; id: string; owner: boolean; onNotify: (u: { id: string; name: string }) => void; changed: () => void }) {
  const toast = useToast();
  const { confirm, node } = useConfirm();
  const [tab, setTab] = useState<Tab>("about");
  const [busy, setBusy] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [more, setMore] = useState(false);
  const name = u.profile?.name || u.user!.username;
  const first = name.split(" ")[0];
  const banned = !!u.ban && stillBanned(u.ban.until);
  const trouble = u.errors.length + u.reports.length;

  async function run(what: () => Promise<unknown>, said: string) {
    setBusy(true);
    try {
      await what();
      toast.show(said);
      changed();
    } catch (e) {
      toast.show((e as Error).message);
    }
    setBusy(false);
  }

  return (
    <div className="ad-stack">
      {node}
      <div className="flex items-center gap-4">
        <Avatar name={name} avatar={u.profile?.avatar ?? undefined} size={68} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[22px] leading-tight font-bold tracking-[-0.025em]">{name}</p>
          <p className="truncate text-muted">
            {[u.profile?.branch, u.profile?.year ? `Year ${u.profile.year}` : "", u.profile?.section].filter(Boolean).join(", ") || u.user!.username}
          </p>
          <p className="mt-1.5 flex flex-wrap gap-1.5">
            {banned && <Tag tone="bad">Suspended</Tag>}
            {u.admin && <Tag tone="accent">{u.admin === "owner" ? "Owner" : "Moderator"}</Tag>}
            {u.identity ? (
              <Tag tone="good">
                <ShieldCheck size={13} /> Confirmed
              </Tag>
            ) : (
              <Tag tone="warn">Not confirmed</Tag>
            )}
            {u.risk.score >= 25 && <Tag tone={riskTone(u.risk.score)}>Risk {u.risk.score}</Tag>}
          </p>
        </div>
      </div>

      <div className="flex gap-2">
        <button type="button" className="ad-btn flex-1" onClick={() => onNotify({ id, name })}>
          <Bell size={17} /> Notify
        </button>
        {banned ? (
          <button type="button" className="ad-btn main flex-1" disabled={busy} onClick={() => void run(() => unban(id), `${first} can use DockIn again`)}>
            <Check size={17} /> Lift suspension
          </button>
        ) : (
          <button type="button" className="ad-btn flex-1" disabled={u.admin === "owner"} onClick={() => setStopping(true)}>
            <Ban size={17} /> Suspend
          </button>
        )}
        <button type="button" className="ad-btn" aria-label="More" aria-expanded={more} onClick={() => setMore((m) => !m)}>
          <MoreHorizontal size={19} />
        </button>
      </div>
      {more && (
        <section className="ad-panel ad-list">
          <Row
            icon={<Copy size={18} />}
            title="Copy the username"
            sub={u.user!.username}
            onClick={async () => {
              toast.show((await copyText(u.user!.username)) ? "Copied" : "Could not copy");
              setMore(false);
            }}
          />
          {owner && (
            <>
              <Row
                icon={<RotateCcw size={18} />}
                title="Ask to confirm with MyCamu again"
                sub={u.identity ? "For an account confirmed with someone else's MyCamu" : "Not confirmed yet, so there is nothing to undo"}
                onClick={
                  u.identity
                    ? async () => {
                        if (await confirm(`Undo ${first}'s confirmation?`, "They confirm again with their own MyCamu the next time they open DockIn. Nothing of theirs is lost.", "Undo it")) void run(() => resetIdentity(id), "They will be asked to confirm again");
                      }
                    : undefined
                }
              />
              <Row
                icon={<LogOut size={18} />}
                title="Sign out everywhere"
                sub={u.sessions ? `Signed in on ${many(u.sessions, "device")}` : "Not signed in anywhere"}
                onClick={
                  u.sessions
                    ? async () => {
                        if (await confirm(`Sign ${first} out?`, "They sign in again to go on. It can take up to an hour to reach every device.", "Sign out")) void run(() => forceSignOut(id), "Signed out");
                      }
                    : undefined
                }
              />
            </>
          )}
        </section>
      )}

      {banned && u.ban && (
        <section className="ad-panel">
          <Row icon={<Ban size={18} />} tone="bad" title={u.ban.until ? `Suspended until ${dayOf(u.ban.until)}` : "Suspended until someone lifts it"} sub={u.ban.reason} />
        </section>
      )}

      <Seg label="About this student" value={tab} onChange={setTab} options={[["about", "About"], ["activity", "Activity"], ["trouble", "Trouble", trouble || undefined]]} />
      {tab === "about" ? <About u={u} /> : tab === "activity" ? <Activity u={u} /> : <Trouble u={u} />}
      <p className="text-[13.5px] text-muted">Attendance, chats, snaps, files and places are never shown here.</p>

      {stopping && (
        <Suspend
          name={first}
          onClose={() => setStopping(false)}
          onYes={(reason, days) => {
            setStopping(false);
            void run(() => ban(id, reason, days), `${first} is suspended`);
          }}
        />
      )}
    </div>
  );
}

const Fact = ({ k, children }: { k: string; children: ReactNode }) => (
  <div className="flex items-baseline justify-between gap-5 py-2.5">
    <dt className="flex-none text-muted">{k}</dt>
    <dd className="min-w-0 text-right font-semibold break-words">{children}</dd>
  </div>
);

function About({ u }: { u: User360 }) {
  const s = u.seen;
  const yes = (on: boolean | null | undefined) => (on ? <span className="text-safe">Connected</span> : <span className="text-muted">Not connected</span>);
  return (
    <>
      {u.risk.signals.length > 0 && (
        <Panel title="Why this account stands out" flush>
          <div className="ad-list">
            {u.risk.signals.map((x) => (
              <Row key={x.id} title={SIGNAL_LABEL[x.id]} sub={x.text} right={<Tag tone={x.w >= 35 ? "bad" : x.w >= 15 ? "warn" : undefined}>+{x.w}</Tag>} />
            ))}
          </div>
        </Panel>
      )}
      <Metrics n={4}>
        <Metric label="Last seen" value={<span className="text-[19px]">{ago(s?.last_seen)}</span>} />
        <Metric label="Days active" value={<span className="text-[19px]">{u.active_days_30}</span>} note="of the last 30" />
        <Metric label="Friends" value={<span className="text-[19px]">{fmt(u.friends)}</span>} note={many(u.groups, "group")} />
        <Metric label="Messages" value={<span className="text-[19px]">{fmt(u.messages)}</span>} note={`${fmt(u.messages_7d)} this week`} />
      </Metrics>
      <section className="ad-panel px-[18px] py-1.5">
        <dl className="divide-y divide-line">
          <Fact k="Username">{u.user!.username}</Fact>
          <Fact k="Enrollment">{u.identity?.enrollment ?? "Not confirmed"}</Fact>
          {u.identity?.camu_name && <Fact k="Name on MyCamu">{u.identity.camu_name}</Fact>}
          <Fact k="Joined">{dayOf(u.user!.created_at)}, {ago(u.user!.created_at)}</Fact>
          <Fact k="Uses">{s?.platform ? `${s.platform === "android" ? "Android app" : "Website"} ${s.platform === "android" ? (s.app_version ?? "") : ""}${s.channel === "preview" ? ", preview" : ""}` : "Never opened it"}</Fact>
          <Fact k="MyCamu">{yes(s?.camu)}</Fact>
          <Fact k="LMS">{yes(s?.lms)}</Fact>
          <Fact k="Notifications">
            {u.phones.length ? <span className="text-safe">On, {many(u.phones.length, "phone")}</span> : <span className="text-muted">{s?.notifications === "denied" ? "Switched off" : "No phone yet"}</span>}
          </Fact>
          {u.notifications.delivered > 0 && (
            <Fact k="Notifications from you">
              {fmt(u.notifications.delivered)} arrived, {fmt(u.notifications.opened)} opened
            </Fact>
          )}
        </dl>
      </section>
    </>
  );
}

function Activity({ u }: { u: User360 }) {
  return (
    <>
      <Panel title={`Opened DockIn on ${many(u.days.length, "day")}`} sub="Last 12 weeks, newest on the right">
        <Weeks days={u.days} />
      </Panel>
      <Panel title="What they did" flush>
        {u.events.length || u.identity_events.length ? (
          <div className="ad-list">
            {u.events.slice(0, 30).map((e, i) => {
              const failed = e.props?.ok === false || e.props?.ok === "false";
              return <Row key={i} icon={failed ? <X size={18} /> : <Check size={18} />} tone={failed ? "bad" : "accent"} title={eventLabel(e.name)} sub={failed ? "Did not work" : undefined} right={<time className="text-right text-[13.5px] text-muted">{dayOf(e.at)}, {clock(e.at)}</time>} />;
            })}
            {u.identity_events.map((e, i) => (
              <Row key={`i${i}`} icon={<ShieldCheck size={18} />} title={`They ${identityLine(e.kind).replace(/^was /, "were ")}`} sub={e.enrollment ?? undefined} right={<time className="text-[13.5px] text-muted">{dayOf(e.at)}</time>} />
            ))}
          </div>
        ) : (
          <Nothing icon={<Check size={19} />} title="Nothing recorded yet" />
        )}
      </Panel>
    </>
  );
}

function Trouble({ u }: { u: User360 }) {
  if (!u.errors.length && !u.reports.length)
    return (
      <section className="ad-panel">
        <Nothing icon={<CheckCircle2 size={19} />} title="No trouble" sub="No errors on their phone, and nobody has reported them." />
      </section>
    );
  return (
    <>
      {u.reports.length > 0 && (
        <Panel title={`Reported ${many(u.reports.length, "time")}`} flush>
          <div className="ad-list">
            {u.reports.map((r) => (
              <Row key={r.id} icon={<Flag size={18} />} tone={r.status === "open" ? "bad" : undefined} title={r.reason} sub={r.excerpt && `"${r.excerpt}"`} right={<Tag tone={r.status === "open" ? "warn" : undefined}>{r.status === "open" ? "Open" : ago(r.created_at)}</Tag>} />
            ))}
          </div>
        </Panel>
      )}
      {u.errors.length > 0 && (
        <Panel title={`${many(u.errors.length, "error")} on their phone`} flush>
          <div className="ad-list">
            {u.errors.map((e, i) => (
              <Row key={i} icon={<Bug size={18} />} tone="bad" title={<span className="font-medium break-words">{e.message}</span>} sub={`${e.source ?? "app"}, version ${e.version ?? "?"}, ${ago(e.at)}`} />
            ))}
          </div>
        </Panel>
      )}
      {u.reported_others > 0 && <p className="text-[14px] text-muted">They have reported others {many(u.reported_others, "time")}.</p>}
    </>
  );
}

/** Twelve weeks of days; a filled one is a day DockIn was opened. */
function Weeks({ days }: { days: string[] }) {
  const on = new Set(days);
  const now = new Date();
  const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const cells = Array.from({ length: 84 }, (_, i) => key(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 83 + i)));
  return (
    <div className="grid grid-flow-col grid-rows-7 gap-1.5" role="img" aria-label={`Opened on ${days.length} of the last 84 days`}>
      {cells.map((k) => (
        <span key={k} title={`${dayOf(k)}${on.has(k) ? ", opened" : ""}`} className={cx("h-5 rounded-[6px]")} style={{ background: on.has(k) ? "var(--mark)" : "var(--surface-2)" }} />
      ))}
    </div>
  );
}

const FOR: [number | null, string][] = [
  [1, "1 day"],
  [7, "7 days"],
  [30, "30 days"],
  [null, "Until lifted"],
];

export function Suspend({ name, reason: start = "", onClose, onYes }: { name: string; reason?: string; onClose: () => void; onYes: (reason: string, days: number | null) => void }) {
  const [reason, setReason] = useState(start);
  const [days, setDays] = useState<number | null>(7);
  return (
    <Dialog title={`Suspend ${name}?`} onClose={onClose}>
      <p className="mt-1.5 text-muted">They see a screen with the reason, and cannot use DockIn until it ends.</p>
      <label className="mt-4 block">
        <span className="ad-label">
          Reason <small>{reason.length}/300</small>
        </span>
        <textarea autoFocus value={reason} onChange={(e) => setReason(e.target.value.slice(0, 300))} rows={2} placeholder="What they did" className="ad-input" />
      </label>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="For how long">
        {FOR.map(([n, l]) => (
          <button key={l} type="button" className="ad-chip" aria-pressed={days === n} onClick={() => setDays(n)}>
            {l}
          </button>
        ))}
      </div>
      <div className="mt-5 flex gap-2.5">
        <button type="button" className="ad-btn flex-1" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="ad-btn danger flex-1" disabled={!reason.trim()} onClick={() => onYes(reason.trim(), days)}>
          Suspend
        </button>
      </div>
    </Dialog>
  );
}
