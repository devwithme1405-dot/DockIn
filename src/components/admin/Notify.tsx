"use client";

import { useEffect, useMemo, useState } from "react";
import { BellRing, CheckCircle2, CircleX, Megaphone, Send, UserRound } from "lucide-react";
import { ago, announcement, audienceLabel, broadcasts2, notify, pctOf, segments, setAnnouncement, type Audience, type Broadcast2 } from "@/lib/adminApi";
import { Mark } from "../campus/Mark";
import { cx, useToast } from "../ui";
import { useAuto, useData } from "./data";
import { Fresh, Nothing, Panel, Seg, Tag, Waiting, fmt, many, useConfirm } from "./parts";
import { goTab } from "./route";

const TABS = ["write", "sent", "banner"] as const;
type Tab = (typeof TABS)[number];

export function Notify({ tab: asked, target, owner }: { tab: string; target: { id: string; name: string } | null; owner: boolean }) {
  const tab: Tab = TABS.find((t) => t === asked) ?? "write";
  return (
    <div className="ad-stack">
      <div>
        <Seg label="Notifications" value={tab} onChange={goTab} options={[["write", "Write"], ["sent", "Sent"], ["banner", "Banner on Today"]]} />
      </div>
      {tab === "write" ? <Write key={target?.id ?? ""} target={target} owner={owner} /> : tab === "sent" ? <Sent /> : <Banner owner={owner} />}
    </div>
  );
}

// ------------------------------------------------------------------ write

const SCREENS = [
  ["/", "Today"],
  ["/attendance", "Attendance"],
  ["/timetable", "Classes"],
  ["/cafeteria", "Mess"],
  ["/tasks", "Tasks"],
  ["/circle", "Friends"],
  ["/outpass", "Outpass"],
  ["/settings", "Profile"],
  ["/?update=1", "The update popup"],
] as const;

const IDEAS: { name: string; t: string; b: string; path?: string; to?: Kind }[] = [
  { name: "New version", t: "A new DockIn is ready", b: "Tap to update. It takes a minute and everything of yours stays.", path: "/?update=1", to: "outdated" },
  { name: "Connect MyCamu", t: "Connect MyCamu in 10 seconds", b: "Your attendance, timetable and mess menu fill in by themselves.", path: "/settings", to: "no_camu" },
  { name: "Exams", t: "Exams are close", b: "See what is due and how many classes you can still miss.", path: "/tasks", to: "all" },
  { name: "Come back", t: "Your attendance moved", b: "Open DockIn to see where you stand this week.", path: "/attendance", to: "inactive" },
];

type Kind = Audience["kind"];
const WHO: { kind: Kind; label: string; sub: string }[] = [
  { kind: "all", label: "Everyone", sub: "Every phone with notifications on" },
  { kind: "active", label: "Active students", sub: "Opened DockIn lately" },
  { kind: "inactive", label: "Gone quiet", sub: "Have not opened it for a while" },
  { kind: "year", label: "One year", sub: "1st, 2nd, 3rd or 4th" },
  { kind: "branch", label: "One branch", sub: "As on their profile" },
  { kind: "no_camu", label: "No MyCamu yet", sub: "Have not connected it" },
  { kind: "unverified", label: "Not confirmed", sub: "Never confirmed with MyCamu" },
  { kind: "outdated", label: "Old app", sub: "Behind the newest version" },
  { kind: "preview", label: "Preview testers", sub: "On the preview app" },
];

function Write({ target, owner }: { target: { id: string; name: string } | null; owner: boolean }) {
  const { confirm, node } = useConfirm();
  const seg = useData("segments", segments);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [path, setPath] = useState("/");
  const [kind, setKind] = useState<Kind | null>(target ? "user" : null);
  const [days, setDays] = useState(7);
  const [year, setYear] = useState(1);
  const [branch, setBranch] = useState("");
  const [busy, setBusy] = useState<"test" | "all" | null>(null);
  const [end, setEnd] = useState<{ ok: boolean; title: string; sub: string } | null>(null);
  const branches = seg.data?.branches ?? [];
  const at = branch || branches[0]?.v || "";

  const audience = useMemo<Audience | null>(() => {
    if (!kind) return null;
    if (kind === "user") return target && { kind, userId: target.id };
    if (kind === "active" || kind === "inactive") return { kind, days };
    if (kind === "year") return { kind, value: year };
    if (kind === "branch") return at ? { kind, value: at } : null;
    return { kind } as Audience;
  }, [kind, target, days, year, at]);

  // How many it would reach, counted by the server the moment the choice changes.
  const key = JSON.stringify(audience);
  const [reach, setReach] = useState<{ key: string; people: number; phones: number; error?: string } | null>(null);
  useEffect(() => {
    if (key === "null") return;
    let here = true;
    const id = window.setTimeout(() => {
      notify({ title: "x", body: "x", path: "/", audience: JSON.parse(key) as Audience, dryRun: true })
        .then((r) => here && setReach({ key, people: r.people, phones: r.phones }))
        .catch((e: Error) => here && setReach({ key, people: 0, phones: 0, error: e.message }));
    }, 250);
    return () => {
      here = false;
      window.clearTimeout(id);
    };
  }, [key]);
  const now = reach?.key === key ? reach : null;
  const written = !!title.trim() && !!body.trim();

  async function send(to: Audience, what: "test" | "all") {
    setBusy(what);
    setEnd(null);
    try {
      const r = await notify({ title, body, path, audience: to });
      const sent = r.sent ?? 0;
      const why = Object.keys(r.errors ?? {});
      setEnd(
        sent
          ? { ok: true, title: what === "test" ? "The test is on its way to your phone" : `On its way to ${many(r.people, "student")}`, sub: what === "test" ? "Check how it looks, then send it." : "Under Sent you see how many got it and opened it." }
          : { ok: false, title: "It reached nobody", sub: r.phones ? `Google refused it: ${why.join(", ") || "no reason given"}. Health shows what is missing.` : what === "test" ? "Your own phone has no DockIn with notifications on." : "None of them has a phone with notifications on." },
      );
      if (sent && what === "all") {
        setTitle("");
        setBody("");
      }
    } catch (e) {
      setEnd({ ok: false, title: "Not sent", sub: (e as Error).message });
    }
    setBusy(null);
  }

  return (
    <div className="ad-two wide-left">
      {node}
      <div className="ad-stack">
        <Panel title="What it says">
          <div className="grid gap-4">
            <div className="-mx-[18px] flex gap-2 overflow-x-auto px-[18px] pb-0.5" style={{ scrollbarWidth: "none" }}>
              {IDEAS.map((x) => (
                <button
                  key={x.name}
                  type="button"
                  className="ad-chip"
                  onClick={() => {
                    setTitle(x.t);
                    setBody(x.b);
                    setPath(x.path ?? "/");
                    if (x.to && !target && (x.to !== "all" || owner)) setKind(x.to);
                  }}
                >
                  {x.name}
                </button>
              ))}
            </div>
            <label>
              <span className="ad-label">
                Title <small>{title.length}/80</small>
              </span>
              <input value={title} onChange={(e) => setTitle(e.target.value.slice(0, 80))} placeholder="Exams are close" className="ad-input" />
            </label>
            <label>
              <span className="ad-label">
                Message <small>{body.length}/240</small>
              </span>
              <textarea value={body} onChange={(e) => setBody(e.target.value.slice(0, 240))} rows={3} placeholder="One or two short lines" className="ad-input" />
            </label>
            <label>
              <span className="ad-label">A tap opens</span>
              <select value={path} onChange={(e) => setPath(e.target.value)} className="ad-input">
                {SCREENS.map(([p, l]) => (
                  <option key={p} value={p}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </Panel>

        <Panel title="Who gets it">
          <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Who gets it">
            {target && (
              <button type="button" role="radio" aria-checked={kind === "user"} className="ad-pick sm:col-span-2" onClick={() => setKind("user")}>
                <UserRound size={19} className="text-accent" />
                <span>
                  <b>{target.name}</b>
                  <small>Only this student</small>
                </span>
              </button>
            )}
            {WHO.map((w) => (
              <button key={w.kind} type="button" role="radio" aria-checked={kind === w.kind} disabled={w.kind === "all" && !owner} className="ad-pick" onClick={() => setKind(w.kind)}>
                <span>
                  <b>{w.label}</b>
                  <small>{w.kind === "all" && !owner ? "Only the owner can" : w.sub}</small>
                </span>
              </button>
            ))}
          </div>
          {(kind === "active" || kind === "inactive") && <Pick label={kind === "active" ? "Opened in the last" : "Away for at least"} value={days} onChange={setDays} options={[1, 3, 7, 14, 30].map((n) => [n, n === 1 ? "1 day" : `${n} days`])} />}
          {kind === "year" && <Pick label="Which year" value={year} onChange={setYear} options={[1, 2, 3, 4].map((n) => [n, `Year ${n}`, seg.data?.years.find((y) => y.v === n)?.n])} />}
          {kind === "branch" && (branches.length ? <Pick label="Which branch" value={at} onChange={setBranch} options={branches.map((b) => [b.v, b.v, b.n])} /> : <p className="mt-4 text-muted">No student has put a branch on their profile yet.</p>)}
        </Panel>
      </div>

      <div className="ad-stack lg:sticky lg:top-24">
        <div className="ad-handset" aria-label="How it looks on a phone">
          <time>{new Date().toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" })}</time>
          <div className="ad-note">
            <p className="flex items-center gap-2 text-[13px] text-[#5b6169]">
              <Mark size={20} /> DockIn, now
            </p>
            <p className="mt-1.5 font-bold">{title || "Your title"}</p>
            <p className="text-[14.5px] leading-snug">{body || "Your message"}</p>
          </div>
        </div>
        <section className="ad-panel p-[18px]">
          <p className="text-[24px] leading-tight font-bold tracking-[-0.03em]" aria-live="polite">
            {!audience ? "Nobody picked yet" : !now ? "Counting" : now.error ? "Could not count" : many(now.people, "student")}
          </p>
          <p className="mt-0.5 text-[14.5px] text-muted">{!audience ? "Choose who gets it." : now?.error ? now.error : now && now.people === 0 ? "None of them has notifications on." : `${audienceLabel(audience)}${now ? `, on ${many(now.phones, "phone")}` : ""}`}</p>
          <div className="mt-4 grid gap-2">
            <button
              type="button"
              className="ad-btn main"
              disabled={!written || !audience || !now?.people || !!busy}
              onClick={async () => {
                if (!audience || !now) return;
                if (kind === "user" || (await confirm(`Send to ${many(now.people, "student")}?`, `"${title.trim()}" goes to ${audienceLabel(audience).toLowerCase()} at once. It cannot be taken back.`, "Send", false))) void send(audience, "all");
              }}
            >
              <Send size={17} /> {busy === "all" ? "Sending" : "Send"}
            </button>
            <button type="button" className="ad-btn" disabled={!written || !!busy} onClick={() => void send({ kind: "me" }, "test")}>
              {busy === "test" ? "Sending" : "Send me a test first"}
            </button>
          </div>
          {end && (
            <div role="status" className="mt-4 flex gap-3 border-t border-line pt-4">
              <span className={cx("ad-chipicon", end.ok ? "good" : "bad")}>{end.ok ? <CheckCircle2 size={19} /> : <CircleX size={19} />}</span>
              <span>
                <b>{end.title}</b>
                <span className="block text-[14px] text-muted">{end.sub}</span>
              </span>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function Pick<T extends string | number>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: [T, string, number?][] }) {
  return (
    <div className="mt-4">
      <p className="ad-label">{label}</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
        {options.map(([v, l, n]) => (
          <button key={v} type="button" className="ad-chip" aria-pressed={value === v} onClick={() => onChange(v)}>
            {l} {!!n && <b>{fmt(n)}</b>}
          </button>
        ))}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ sent

function Sent() {
  const list = useData("sent", () => broadcasts2(60));
  useAuto(list.reload, 30_000);
  if (!list.data) return <Waiting of={list} heights={[170, 170, 170]} />;
  if (!list.data.length)
    return (
      <section className="ad-panel">
        <Nothing icon={<BellRing size={19} />} title="Nothing sent yet" />
      </section>
    );
  return (
    <>
      <div className="ad-sub mb-0!">
        <span>Arrived is what phones confirmed, opened is who tapped it</span>
        <Fresh {...list} />
      </div>
      <div className="grid items-start gap-3.5 lg:grid-cols-2">
        {list.data.map((b) => (
          <One key={b.id} b={b} />
        ))}
      </div>
    </>
  );
}

function One({ b }: { b: Broadcast2 }) {
  const steps: [string, number][] = [
    ["Sent to", b.people],
    ["Arrived", b.reached],
    ["Opened", b.opened],
  ];
  return (
    <article className="ad-panel p-[18px]" aria-label={b.title}>
      <p className="flex items-start justify-between gap-3">
        <b className="text-[16.5px] leading-snug">{b.title}</b>
        <Tag>{audienceLabel(b.audience)}</Tag>
      </p>
      <p className="mt-0.5 text-muted">{b.body}</p>
      <div className="mt-4 grid gap-2">
        {steps.map(([l, n]) => (
          <div key={l} className="grid grid-cols-[76px_1fr_92px] items-center gap-3 text-[14px]">
            <span className="text-muted">{l}</span>
            <div className="ad-bar col-auto!">
              <i style={{ width: `${pctOf(n, b.people)}%` }} />
            </div>
            <span className="ad-num text-right font-semibold">
              {fmt(n)} {l !== "Sent to" && <span className="font-medium text-muted">{pctOf(n, b.people)}%</span>}
            </span>
          </div>
        ))}
      </div>
      <p className="mt-3 text-[13.5px] text-muted">
        {ago(b.sent_at)} by {b.sent_by}
        {b.failed ? `, ${many(b.failed, "old phone")} could not be reached` : ""}
      </p>
    </article>
  );
}

// ------------------------------------------------------------------ the banner on Today

const TONES = [
  ["info", "News"],
  ["warn", "Warning"],
  ["good", "Good news"],
] as const;
type Mood = (typeof TONES)[number][0];

function Banner({ owner }: { owner: boolean }) {
  const toast = useToast();
  const cur = useData("announcement", announcement);
  const [draft, setDraft] = useState<{ text?: string; tone?: Mood; link?: string }>({});
  const [busy, setBusy] = useState(false);
  if (!cur.at && !cur.error) return <Waiting of={cur} heights={[320]} />;
  const live = cur.data;
  const text = draft.text ?? live?.text ?? "";
  const tone = draft.tone ?? (live?.tone as Mood | undefined) ?? "info";
  const link = draft.link ?? live?.link ?? "";
  const badLink = !!link.trim() && !/^https:\/\/\S+\.\S+/.test(link.trim());

  async function save(down = false) {
    setBusy(true);
    try {
      await setAnnouncement(down ? {} : { id: `a${Date.now()}`, text: text.trim(), tone, ...(link.trim() ? { link: link.trim() } : {}) });
      toast.show(down ? "The banner is gone" : "The banner is showing");
      setDraft(down ? { text: "", link: "" } : {});
      await cur.reload();
    } catch (e) {
      toast.show((e as Error).message);
    }
    setBusy(false);
  }

  return (
    <div className="ad-two wide-left">
      <Panel title="A line at the top of Today" sub="Every student sees it until they close it" action={live?.text ? <Tag tone="good">Showing</Tag> : <Tag>Not showing</Tag>}>
        <div className="grid gap-4">
          <label>
            <span className="ad-label">
              What it says <small>{text.length}/200</small>
            </span>
            <textarea value={text} disabled={!owner} onChange={(e) => setDraft((d) => ({ ...d, text: e.target.value.slice(0, 200) }))} rows={3} placeholder="MyCamu is down since morning. Your last figures stay here." className="ad-input" />
          </label>
          <div>
            <p className="ad-label">Kind</p>
            <Seg label="Kind" value={tone} onChange={(t) => owner && setDraft((d) => ({ ...d, tone: t }))} options={TONES} />
          </div>
          <label>
            <span className="ad-label">
              Link <small>optional</small>
            </span>
            <input value={link} disabled={!owner} onChange={(e) => setDraft((d) => ({ ...d, link: e.target.value }))} placeholder="https://" inputMode="url" className="ad-input" aria-invalid={badLink} />
            {badLink && <span className="mt-1.5 block text-[14px] text-danger">A link starts with https://</span>}
          </label>
          {owner ? (
            <div className="flex gap-2.5">
              {live?.text && (
                <button type="button" className="ad-btn" disabled={busy} onClick={() => void save(true)}>
                  Take it down
                </button>
              )}
              <button type="button" className="ad-btn main flex-1" disabled={busy || !text.trim() || badLink} onClick={() => void save()}>
                {live?.text ? "Show the new one to everyone" : "Show it"}
              </button>
            </div>
          ) : (
            <p className="text-[14px] text-muted">Only the owner can change it.</p>
          )}
        </div>
      </Panel>
      <div className="ad-handset pt-6!" aria-label="How it looks on Today">
        <div className={cx("flex items-start gap-3 rounded-[20px] px-4 py-3", tone === "info" ? "bg-[#ffeadb] text-[#c04a08]" : tone === "warn" ? "bg-[#fcefcc] text-[#8f5600]" : "bg-[#dff0e6] text-[#1f7a54]")}>
          <Megaphone size={19} className="mt-px shrink-0" />
          <p className="min-w-0 flex-1 text-[14.5px] leading-snug break-words text-[#15171c]">
            {text || "What you write shows here"}
            {link.trim() && !badLink && <b className="ml-1 underline">Open</b>}
          </p>
        </div>
      </div>
    </div>
  );
}
