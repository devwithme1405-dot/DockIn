"use client";

import { useState } from "react";
import { Camera, DoorOpen, FileUp, History, type LucideIcon, MapIcon, Mic, Stamp, UserPlus, X } from "lucide-react";
import { ago, auditLog, flags, setFlags, setMember, team, type FlagName } from "@/lib/adminApi";
import { useToast } from "../ui";
import { useData } from "./data";
import { FLAG_NAME } from "./Home";
import { Chips, Fresh, Nothing, Panel, Row, Seg, Switch, Tag, Waiting, useConfirm } from "./parts";
import { goTab, openStudent } from "./route";

const TABS = ["switches", "team", "log"] as const;
type Tab = (typeof TABS)[number];

export function Control({ tab: asked, owner }: { tab: string; owner: boolean }) {
  const tab: Tab = TABS.find((t) => t === asked) ?? "switches";
  return (
    <div className="ad-stack">
      <div>
        <Seg label="Control" value={tab} onChange={goTab} options={[["switches", "Switches"], ["team", "Team"], ["log", "Log"]]} />
      </div>
      {tab === "switches" ? <Switches owner={owner} /> : tab === "team" ? <Team owner={owner} /> : <Log />}
    </div>
  );
}

// ------------------------------------------------------------------ switches

const SWITCHES: [FlagName, string, LucideIcon][] = [
  ["outpass", "Passes are made and sent from DockIn. Off: students use MyCamu for it", DoorOpen],
  ["self_approval", "A pass can be approved with the parents' login. Off: the button hides", Stamp],
  ["voice", "A pass can be spoken. Off: the microphone hides", Mic],
  ["lms_submit", "Assignments are handed in from DockIn. Off: they are kept as a file to upload", FileUp],
  ["map", "The campus map, with friends on it. Off: it hides everywhere", MapIcon],
  ["snaps", "Photos that open once, and stories. Off: the camera hides", Camera],
];

function Switches({ owner }: { owner: boolean }) {
  const toast = useToast();
  const { confirm, node } = useConfirm();
  const cur = useData("flags", flags);
  const [busy, setBusy] = useState(false);
  if (!cur.data) return <Waiting of={cur} heights={[420]} />;
  const now = cur.data;

  async function flip(f: FlagName, to: boolean) {
    if (!to && !(await confirm(`Switch off ${FLAG_NAME[f]}?`, "It goes away for every student within a few minutes, without an update. Switch it on again whenever you like.", "Switch off"))) return;
    setBusy(true);
    cur.set({ ...now, [f]: to });
    try {
      const kept = await setFlags({ ...now, [f]: to });
      if (kept[f] !== to) throw new Error("The database does not know this switch yet. Run 0040_admin_plus.sql in Supabase once.");
      toast.show(`${FLAG_NAME[f]} is ${to ? "on" : "off"}`);
    } catch (e) {
      cur.set(now);
      toast.show((e as Error).message);
    }
    await cur.reload();
    setBusy(false);
  }

  return (
    <Panel title="Switch a part of DockIn off" sub="For when something breaks: it reaches every phone in a few minutes, no update needed" flush>
      {node}
      <div className="ad-list">
        {SWITCHES.map(([k, says, Icon]) => (
          <div key={k} className="ad-row">
            <span className={`ad-chipicon ${now[k] ? "accent" : ""}`}>
              <Icon size={18} />
            </span>
            <span className="grow">
              <b>{FLAG_NAME[k]}</b>
              <small className="whitespace-normal!">{says}</small>
            </span>
            <Switch on={now[k]} label={FLAG_NAME[k]} disabled={!owner || busy} onChange={(v) => void flip(k, v)} />
          </div>
        ))}
      </div>
      {!owner && <p className="px-[18px] pb-4 text-[14px] text-muted">Only the owner can switch these.</p>}
    </Panel>
  );
}

// ------------------------------------------------------------------ team

function Team({ owner }: { owner: boolean }) {
  const toast = useToast();
  const { confirm, node } = useConfirm();
  const list = useData("team", team);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  async function put(who: string, role: "moderator" | "none") {
    setBusy(true);
    try {
      await setMember(who, role);
      toast.show(role === "none" ? `${who} is out of the team` : `${who} is a moderator now`);
      setName("");
      await list.reload();
    } catch (e) {
      toast.show((e as Error).message);
    }
    setBusy(false);
  }
  if (!list.data) return <Waiting of={list} heights={[240]} />;
  return (
    <div className="ad-two">
      {node}
      <Panel title="Who can open this" flush>
        <div className="ad-list">
          {list.data.map((m) => (
            <Row
              key={m.user_id}
              title={m.name || m.username}
              sub={`${m.username}, since ${ago(m.added_at)}`}
              right={
                <>
                  <Tag tone={m.role === "owner" ? "accent" : undefined}>{m.role === "owner" ? "Owner" : "Moderator"}</Tag>
                  {owner && m.role !== "owner" && (
                    <button type="button" className="ad-icon" disabled={busy} aria-label={`Remove ${m.username}`} onClick={async () => (await confirm(`Remove ${m.name || m.username}?`, "They can no longer open DockIn Admin. Their student account stays.", "Remove")) && void put(m.username, "none")}>
                      <X size={18} />
                    </button>
                  )}
                </>
              }
            />
          ))}
        </div>
      </Panel>
      {owner && (
        <Panel title="Add a moderator" sub="They can look at students and reports, suspend, and notify a group. Not everyone at once, and no switches">
          <form
            className="flex gap-2.5"
            onSubmit={(e) => {
              e.preventDefault();
              void put(name, "moderator");
            }}
          >
            <input value={name} onChange={(e) => setName(e.target.value.trim())} placeholder="Their DockIn username" aria-label="Their DockIn username" autoCapitalize="none" className="ad-input" />
            <button type="submit" className="ad-btn main" disabled={busy || !name}>
              <UserPlus size={17} /> Add
            </button>
          </form>
        </Panel>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ log

const DID: Record<string, [string, "students" | "sent" | "settings"]> = {
  notify: ["sent a notification", "sent"],
  ban: ["suspended a student", "students"],
  unban: ["lifted a suspension", "students"],
  "announcement.set": ["changed the banner", "sent"],
  "flags.set": ["changed the switches", "settings"],
  "report.dismiss": ["dismissed a report", "students"],
  "report.delete_message": ["removed a reported message", "students"],
  "report.actioned": ["dealt with a report", "students"],
  "team.moderator": ["added a moderator", "settings"],
  "team.owner": ["made someone an owner", "settings"],
  "team.none": ["removed someone from the team", "settings"],
  "user.signout": ["signed a student out", "students"],
  "identity.reset": ["undid a MyCamu confirmation", "students"],
  "export.users": ["exported the student list", "settings"],
};

function Log() {
  const log = useData("log", auditLog);
  const [which, setWhich] = useState<"all" | "students" | "sent" | "settings">("all");
  if (!log.data) return <Waiting of={log} heights={[44, 480]} />;
  const rows = log.data.filter((a) => which === "all" || DID[a.action]?.[1] === which);
  const note = (a: (typeof rows)[number]) => {
    const d = (typeof a.detail === "object" && a.detail ? a.detail : {}) as Record<string, unknown>;
    if (a.action === "notify") return `"${String(d.title ?? "")}" to ${Number(d.people) || 0} students`;
    if (a.action === "ban") return `${String(d.reason ?? "")}${d.days ? `, for ${Number(d.days)} days` : ", until lifted"}`;
    if (a.action === "announcement.set") return d.text ? `"${String(d.text)}"` : "took it down";
    if (a.action === "flags.set") {
      const off = (Object.keys(FLAG_NAME) as FlagName[]).filter((k) => d[k] === false);
      return off.length ? `Off: ${off.map((k) => FLAG_NAME[k]).join(", ")}` : "Everything on";
    }
    return d.username ? String(d.username) : d.enrollment ? String(d.enrollment) : undefined;
  };
  return (
    <>
      <div className="ad-sub mb-0!">
        <span>Everything anyone in the team did here</span>
        <Fresh {...log} />
      </div>
      <Chips label="What kind" value={which} onChange={setWhich} options={[["all", "All"], ["students", "Students"], ["sent", "Sent"], ["settings", "Settings"]]} />
      <section className="ad-panel">
        {rows.length ? (
          <div className="ad-list">
            {rows.map((a, i) => {
              const who = a.target && /^[0-9a-f-]{36}$/.test(a.target) && ["ban", "unban", "user.signout", "identity.reset"].includes(a.action) ? a.target : null;
              return <Row key={i} title={`${a.admin_name} ${DID[a.action]?.[0] ?? a.action}`} sub={note(a)} right={<time className="text-[13.5px] text-muted">{ago(a.at)}</time>} onClick={who ? () => openStudent(who) : undefined} />;
            })}
          </div>
        ) : (
          <Nothing icon={<History size={19} />} title="Nothing yet" />
        )}
      </section>
    </>
  );
}
