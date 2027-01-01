"use client";

import { useState } from "react";
import { Check, CheckCircle2, ChevronRight, CircleAlert, Copy, ExternalLink } from "lucide-react";
import { ago, change, copyText, github, health2, overview2, serverHealth, social, type Health2 } from "@/lib/adminApi";
import { getSupabase } from "@/lib/supabase";
import { useToast } from "../ui";
import { BarList, Bars } from "./charts";
import { useAuto, useData } from "./data";
import { Bones, Delta, Drawer, Failed, Fresh, Meter, Nothing, Panel, Row, Tag, fmt, many } from "./parts";

const SITE = "https://dock-in.vercel.app";

/** The database and the assistant, asked from here. */
async function near() {
  const t = performance.now();
  const sb = getSupabase();
  const ok = sb ? !(await sb.from("app_config").select("key").limit(1)).error : false;
  const ms = Math.round(performance.now() - t);
  const ai = await fetch("/api/parse-pass", { method: "POST" }).then((r) => r.status).catch(() => 0);
  return [
    { id: "db", label: "Database", ok, detail: ok ? `Answered in ${ms} ms` : "No answer" },
    { id: "ai", label: "DockBot", ok: ai === 401, detail: ai === 401 ? "Ready to read passes" : ai === 503 ? "No key set. Passes are read without it" : `Answered ${ai || "nothing"}` },
  ];
}

export function Health() {
  const h = useData("health", health2);
  const server = useData("server", serverHealth);
  const mine = useData("near", near);
  useAuto(() => Promise.all([h.reload(), mine.reload()]), 60_000);
  const checks = [...(mine.data ?? []), ...(server.data?.checks ?? [])];
  const wrong = checks.filter((c) => !c.ok);
  const all = () => Promise.all([h.reload(), server.reload(), mine.reload()]);
  return (
    <div className="ad-stack">
      <div className="ad-sub mb-0!">
        <Fresh at={server.at} loading={server.loading || mine.loading} error={server.error} reload={all} />
      </div>
      <Panel
        title={
          <span className="flex items-center gap-2.5 text-[20px]">
            {!server.data ? "Checking everything" : wrong.length ? `${many(wrong.length, "thing needs", "things need")} a look` : "Everything works"}
          </span>
        }
        sub="Asked for real, from DockIn's own server"
        flush
      >
        {server.error && !server.data ? (
          <Failed error={server.error} retry={() => void server.reload()} />
        ) : !checks.length ? (
          <div className="p-4">
            <Bones heights={[240]} />
          </div>
        ) : (
          <div className="ad-list">
            {[...wrong, ...checks.filter((c) => c.ok)].map((c) => (
              <div key={c.id} className="ad-row items-start!">
                <span className={`ad-chipicon ${c.ok ? "good" : "bad"}`}>{c.ok ? <Check size={18} strokeWidth={2.6} /> : <CircleAlert size={18} />}</span>
                <span className="grow">
                  <b>{c.label}</b>
                  <small className="whitespace-normal!">{c.detail}</small>
                </span>
              </div>
            ))}
          </div>
        )}
      </Panel>
      {!h.data ? h.error ? <section className="ad-panel"><Failed error={h.error} retry={() => void h.reload()} /></section> : <Bones heights={[340]} /> : <Errors h={h.data} />}
      <div className="ad-two">
        <Versions h={h.data} />
        <Reach h={h.data} />
      </div>
      <Links />
    </div>
  );
}

function Errors({ h }: { h: Health2 }) {
  const [open, setOpen] = useState<Health2["errors"][number] | null>(null);
  const [all, setAll] = useState(false);
  const sum = h.error_series.reduce((a, p) => a + p.n, 0);
  const hour = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { weekday: "short", hour: "numeric", timeZone: "Asia/Kolkata" });
  return (
    <Panel title={h.errors.length ? `${many(h.errors.length, "kind")} of error this week` : "No errors this week"} sub={`${many(h.error_users_24h, "student")} of ${fmt(h.active_24h)} active today hit one`} flush>
      {h.errors.length ? (
        <>
          <div className="px-[18px] pt-2 pb-4">
            <p className="mb-2 text-[14px] text-muted">{fmt(sum)} in the last 48 hours, hour by hour</p>
            <Bars bad what="Errors" height={120} values={h.error_series.map((p) => p.n)} labels={h.error_series.map((p) => hour(p.h))} />
          </div>
          <div className="ad-list border-t border-line">
            {h.errors.slice(0, all ? 50 : 8).map((e) => (
              <button key={e.message} type="button" className="ad-row" onClick={() => setOpen(e)}>
                <span className="grow">
                  <span className="line-clamp-2 font-semibold break-words">{e.message}</span>
                  <small>
                    {many(e.people, "student")}, last {ago(e.last_at)}
                  </small>
                </span>
                <span className="text-right">
                  <b className="ad-num block text-[17px]">{fmt(e.n24)}</b>
                  <small>today</small>
                </span>
                <ChevronRight size={18} className="text-muted" />
              </button>
            ))}
          </div>
          {!all && h.errors.length > 8 && (
            <div className="border-t border-line p-3 text-center">
              <button type="button" className="ad-btn small bare" onClick={() => setAll(true)}>
                Show all {h.errors.length}
              </button>
            </div>
          )}
        </>
      ) : (
        <Nothing icon={<CheckCircle2 size={19} />} title="Nothing broke" />
      )}
      {open && (
        <Drawer title="An error" onClose={() => setOpen(null)}>
          <OneError e={open} />
        </Drawer>
      )}
    </Panel>
  );
}

function OneError({ e }: { e: Health2["errors"][number] }) {
  const toast = useToast();
  const facts: [string, React.ReactNode][] = [
    ["Today", fmt(e.n24)],
    ["Yesterday", fmt(e.nprev)],
    ["This week", fmt(e.n)],
    ["Students", fmt(e.people)],
    ["First seen", ago(e.first_at)],
    ["Last seen", ago(e.last_at)],
    ["Where", e.source || "app"],
    ["Versions", e.versions.filter(Boolean).join(", ") || e.version || "not known"],
  ];
  return (
    <div className="ad-stack">
      <p className="rounded-2xl bg-danger-soft px-4 py-3.5 font-semibold break-words select-text">{e.message}</p>
      {change(e.n24, e.nprev) !== null && (
        <p className="text-muted">
          <Delta bad now={e.n24} was={e.nprev} than="from yesterday" />
        </p>
      )}
      <section className="ad-panel px-[18px] py-1.5">
        <dl className="divide-y divide-line">
          {facts.map(([k, v]) => (
            <div key={k} className="flex items-baseline justify-between gap-5 py-2.5">
              <dt className="text-muted">{k}</dt>
              <dd className="text-right font-semibold break-words">{v}</dd>
            </div>
          ))}
        </dl>
      </section>
      <button
        type="button"
        className="ad-btn"
        onClick={async () => toast.show((await copyText([e.message, ...facts.map(([k, v]) => `${k}: ${String(v)}`)].join("\n"))) ? "Copied, ready to send on" : "Could not copy")}
      >
        <Copy size={17} /> Copy it all
      </button>
    </div>
  );
}

function Versions({ h }: { h: Health2 | null }) {
  const o = useData("overview", overview2);
  const gh = useData("github", github);
  return (
    <Panel title="Versions" sub="What students who came this month run">
      {!o.data ? (
        <div className="ad-bone h-[200px]" />
      ) : (
        <div className="grid gap-5">
          <Meter label={`On the newest app${o.data.latest_version ? `, ${o.data.latest_version}` : ""}`} n={o.data.on_latest} of={o.data.android_30d} />
          <BarList items={o.data.versions.slice(0, 6).map((v) => ({ label: v.v === "web" ? "Website" : v.v, value: v.n, note: h?.by_version.find((x) => x.version === v.v) ? many(h.by_version.find((x) => x.version === v.v)!.n, "error") : undefined }))} />
          {gh.data && (
            <dl className="divide-y divide-line border-t border-line text-[14.5px]">
              {gh.data.releases.map((r) => (
                <div key={r.tag} className="flex justify-between gap-4 py-2.5">
                  <dt className="min-w-0 truncate">
                    {r.name} <span className="text-muted">{ago(r.published)}</span>
                  </dt>
                  <dd className="ad-num flex-none font-semibold">{many(r.downloads, "download")}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      )}
    </Panel>
  );
}

function Reach({ h }: { h: Health2 | null }) {
  const s = useData("social 30", () => social(30));
  return (
    <Panel title="Connections" sub="What DockIn holds open for students">
      {!h ? (
        <div className="ad-bone h-[200px]" />
      ) : (
        <div className="grid gap-5">
          <Meter label="Phones that get notifications at once" n={h.tokens.instant} of={h.tokens.total} />
          <Meter label="Phones silent for a month" n={h.tokens.stale_30d} of={h.tokens.total} bad />
          {s.data ? (
            <>
              <Meter label="MyCamu on the web, working this week" n={s.data.camu_ok_7d} of={s.data.camu_links} />
              <Meter label="LMS on the web, working this week" n={s.data.lms_ok_7d} of={s.data.lms_links} />
              <p className="text-[14px] text-muted">{many(s.data.web_push, "student")} get notifications in a browser or on an iPhone.</p>
            </>
          ) : (
            s.error && <p className="text-[14px] text-muted">{s.error}</p>
          )}
          {h.presence_failing > 0 && <p className="text-[14px] text-danger">{many(h.presence_failing, "app")} could not report in today.</p>}
        </div>
      )}
    </Panel>
  );
}

function Links() {
  const toast = useToast();
  const o = useData("overview", overview2);
  const list = [
    ["The Android app", `${SITE}/download`],
    ["The preview app, for testers", `${SITE}/download?ch=preview`],
    ["The website", SITE],
  ] as const;
  return (
    <Panel title="Links to share" sub={o.data ? `${many(o.data.downloads_7d, "tap")} on the download links this week` : undefined} flush>
      <div className="ad-list">
        {list.map(([name, url]) => (
          <Row
            key={url}
            title={name}
            sub={url}
            right={
              <span className="flex">
                <button type="button" className="ad-icon" aria-label={`Copy the link: ${name}`} onClick={async () => toast.show((await copyText(url)) ? "Link copied" : "Could not copy")}>
                  <Copy size={18} />
                </button>
                <a href={url} target="_blank" rel="noreferrer" className="ad-icon" aria-label={`Open: ${name}`}>
                  <ExternalLink size={18} />
                </a>
              </span>
            }
          />
        ))}
      </div>
      <div className="px-[18px] pt-1 pb-4">
        <Tag>Taps are counted, not who tapped</Tag>
      </div>
    </Panel>
  );
}
