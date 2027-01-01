"use client";

import { useEffect, useState } from "react";
import { Download, Search, UserRound, X } from "lucide-react";
import { downloadCsv, exportStudents, students } from "@/lib/adminApi";
import { useToast } from "../ui";
import { useAuto, useData } from "./data";
import { Chips, Failed, Fresh, Nothing, Waiting, many } from "./parts";
import { goTab, openStudent } from "./route";
import { Risk, Seen, SetUp, Who } from "./studentBits";

const FILTERS = [
  ["all", "Everyone"],
  ["online", "Here now"],
  ["active", "Active this week"],
  ["new", "New this week"],
  ["inactive", "Away 7 days or more"],
  ["unverified", "Not confirmed"],
  ["no_camu", "No MyCamu"],
  ["no_push", "No notifications"],
  ["outdated", "Old app"],
  ["android", "Android app"],
  ["web", "Website"],
  ["risky", "Risky"],
  ["reported", "Reported"],
  ["banned", "Suspended"],
] as const;
type Filter = (typeof FILTERS)[number][0];
const SORTS = [
  ["recent", "Last seen"],
  ["joined", "Newest"],
  ["name", "Name"],
  ["opens", "Most opens"],
] as const;
const PAGE = 50;

export function Students({ filter: asked, owner }: { filter: string; owner: boolean }) {
  const toast = useToast();
  const filter: Filter = FILTERS.find(([k]) => k === asked)?.[0] ?? "all";
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<string>("recent");
  const [limit, setLimit] = useState(PAGE);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => {
      setQ(typed.trim());
      setLimit(PAGE);
    }, 250);
    return () => window.clearTimeout(id);
  }, [typed]);
  const list = useData(`students ${filter} ${sort} ${limit} ${q}`, () => students(q, filter, sort, limit));
  useAuto(list.reload, 60_000);
  // While the next answer is on its way the last one stays, a little faded, instead of a jump.
  const [last, setLast] = useState(list.data);
  if (list.data && list.data !== last) setLast(list.data);
  const shown = list.data ?? last;

  async function save() {
    setSaving(true);
    try {
      const rows = await exportStudents();
      downloadCsv(`dockin-students-${new Date().toISOString().slice(0, 10)}.csv`, rows);
      toast.show(`${many(rows.length, "student")} saved as a file`);
    } catch (e) {
      toast.show((e as Error).message);
    }
    setSaving(false);
  }

  return (
    <div className="ad-stack">
      <div className="flex gap-2.5">
        <label className="relative flex-1">
          <Search size={18} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted" />
          <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Name, username, enrollment or friend code" aria-label="Search students" className="ad-input pr-11! pl-11!" autoComplete="off" />
          {typed && (
            <button type="button" onClick={() => setTyped("")} aria-label="Clear the search" className="ad-icon absolute! top-0.5 right-0.5">
              <X size={17} />
            </button>
          )}
        </label>
        {owner && (
          <button type="button" onClick={() => void save()} disabled={saving} className="ad-btn" aria-label="Save all students as a CSV file">
            <Download size={17} /> <span className="max-sm:hidden">{saving ? "Saving" : "Export"}</span>
          </button>
        )}
      </div>
      <Chips label="Which students" value={filter} onChange={(f) => (setLimit(PAGE), goTab(f === "all" ? "" : f))} options={FILTERS} />
      {!shown ? (
        <Waiting of={list} heights={[520]} />
      ) : (
        <>
          <div className="ad-sub mb-0! flex-nowrap! justify-between">
            <span>
              {many(shown.total, "student")}
              {q && ` for "${q}"`}
            </span>
            <span className="flex items-center gap-4">
              <span className="max-sm:hidden">
                <Fresh {...list} />
              </span>
              <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Order" className="ad-select">
                {SORTS.map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </span>
          </div>
          <section className="ad-panel" style={{ opacity: list.data ? 1 : 0.55 }} aria-busy={!list.data}>
            {list.error && !list.data ? (
              <Failed error={list.error} retry={() => void list.reload()} />
            ) : shown.rows.length === 0 ? (
              <Nothing icon={<UserRound size={19} />} title="Nobody matches" sub="Try another filter, or fewer letters." />
            ) : (
              <>
                <table className="ad-table">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Last seen</th>
                      <th>App</th>
                      <th>Set up</th>
                      <th>Opens</th>
                      <th aria-label="Risk" />
                    </tr>
                  </thead>
                  <tbody>
                    {shown.rows.map((u) => (
                      <tr key={u.id} className="ad-tr" onClick={() => openStudent(u.id)}>
                        <td className="max-w-[380px]">
                          <button type="button" className="block w-full text-left" aria-label={`Open ${u.name || u.username}`}>
                            <Who u={u} />
                          </button>
                        </td>
                        <td>
                          <Seen iso={u.last_seen} />
                        </td>
                        <td className="text-muted">
                          {u.platform === "android" ? `Android ${u.app_version ?? ""}` : u.platform ? "Website" : "–"}
                          {u.outdated && <span className="ml-1.5 text-warn">old</span>}
                        </td>
                        <td>
                          <SetUp u={u} />
                        </td>
                        <td className="ad-num text-muted">{u.opens ?? 0}</td>
                        <td className="text-right">
                          <Risk score={u.risk} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="ad-cards ad-list">
                  {shown.rows.map((u) => (
                    <button key={u.id} type="button" className="ad-row px-4!" onClick={() => openStudent(u.id)} aria-label={`Open ${u.name || u.username}`}>
                      <span className="grow">
                        <Who u={u} />
                      </span>
                      <span className="flex flex-col items-end gap-1 text-[13.5px]">
                        <Seen iso={u.last_seen} />
                        <Risk score={u.risk} />
                      </span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </section>
          {shown.rows.length < shown.total && limit < 200 && (
            <button type="button" onClick={() => setLimit((l) => l + PAGE)} className="ad-btn justify-self-center">
              Show more
            </button>
          )}
          {shown.total > 200 && limit >= 200 && <p className="text-center text-[14px] text-muted">The first 200 are here. Search or filter to find the rest.</p>}
        </>
      )}
    </div>
  );
}
