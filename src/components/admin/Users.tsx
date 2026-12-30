"use client";

import { useEffect, useState } from "react";
import { ChevronRight, Download, Search, UserRound, X } from "lucide-react";
import { StudentDrawer } from "@/components/admin/StudentDrawer";
import { Empty, Failed, Loading, Pills, RefreshButton, useLoad } from "@/components/admin/parts";
import { RiskPill, Seen, SetupDots, Who } from "@/components/admin/studentBits";
import { useToast } from "@/components/ui";
import { downloadCsv, exportStudents, students } from "@/lib/adminApi";

const FILTERS = [
  ["all", "Everyone"],
  ["online", "Online"],
  ["active", "Active 7d"],
  ["inactive", "Away 7d+"],
  ["new", "New this week"],
  ["risky", "Risky"],
  ["reported", "Reported"],
  ["banned", "Suspended"],
  ["no_camu", "No MyCamu"],
  ["unverified", "Unverified"],
  ["no_push", "No notifications"],
  ["outdated", "Old app"],
  ["android", "Android"],
  ["web", "Website"],
] as const;
type Filter = (typeof FILTERS)[number][0];

const SORTS = [
  ["recent", "Recently seen"],
  ["joined", "Newest"],
  ["name", "Name A–Z"],
  ["opens", "Most opens"],
] as const;
type Sort = (typeof SORTS)[number][0];

const PAGE = 40;

export function Students({ initialFilter, openUser, onNotify }: { initialFilter?: string; openUser?: string; onNotify: (u: { id: string; name: string }) => void }) {
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>((FILTERS.find((f) => f[0] === initialFilter)?.[0] ?? "all") as Filter);
  const [sort, setSort] = useState<Sort>("recent");
  const [limit, setLimit] = useState(PAGE);
  const [open, setOpen] = useState<string | null>(openUser ?? null);
  const [exporting, setExporting] = useState(false);
  const toast = useToast();
  const list = useLoad(() => students(query, filter, sort, limit, 0), [query, filter, sort, limit]);

  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(q.trim());
      setLimit(PAGE);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  async function csv() {
    setExporting(true);
    try {
      const rows = await exportStudents();
      downloadCsv(`dockin-students-${new Date().toISOString().slice(0, 10)}.csv`, rows);
      toast.show(`${rows.length} students exported`);
    } catch (e) {
      toast.show((e as Error).message);
    } finally {
      setExporting(false);
    }
  }

  const rows = list.data?.rows ?? [];
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <label className="field flex h-11 flex-1 items-center gap-2 px-3.5">
          <Search size={17} className="shrink-0 text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, @username, enrollment or friend code" className="min-w-0 flex-1 bg-transparent text-[15px] outline-none" />
          {q && (
            <button type="button" onClick={() => setQ("")} aria-label="Clear" className="text-muted">
              <X size={16} />
            </button>
          )}
        </label>
        <button type="button" onClick={() => void csv()} disabled={exporting} aria-label="Export CSV" title="Export all students (CSV)" className="adm-icon-btn grid size-11 shrink-0 place-items-center rounded-xl border border-line bg-card text-muted disabled:opacity-50">
          <Download size={17} />
        </button>
        <RefreshButton loading={list.loading} onClick={() => void list.reload()} />
      </div>
      <Pills value={filter} onChange={(f) => { setFilter(f); setLimit(PAGE); }} options={FILTERS} />
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12.5px] text-muted">{list.data ? `${list.data.total.toLocaleString("en-IN")} ${list.data.total === 1 ? "student" : "students"}` : " "}</p>
        <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="field h-8 rounded-lg px-2 text-[12.5px] font-semibold">
          {SORTS.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
      </div>

      {list.error && !list.data ? (
        <Failed error={list.error} retry={list.reload} />
      ) : !list.data ? (
        <Loading />
      ) : rows.length === 0 ? (
        <Empty icon={<UserRound />} title="Nobody here" sub="Try another filter or search." />
      ) : (
        <div className="adm-card overflow-hidden rounded-2xl border border-line bg-card">
          <table className="hidden w-full text-left text-[13.5px] md:table">
            <thead className="border-b border-line bg-surface text-[12px] text-muted">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Student</th>
                <th className="px-3 py-2.5 font-semibold">Last seen</th>
                <th className="px-3 py-2.5 font-semibold">App</th>
                <th className="px-3 py-2.5 font-semibold">Setup</th>
                <th className="px-3 py-2.5 font-semibold">Risk</th>
                <th className="w-8" />
              </tr>
            </thead>
            <tbody>
              {rows.map((u) => (
                <tr key={u.id} onClick={() => setOpen(u.id)} className="cursor-pointer border-b border-line/70 last:border-0 hover:bg-surface">
                  <td className="px-4 py-2.5">
                    <Who u={u} />
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <Seen iso={u.last_seen} />
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap text-muted">
                    {u.platform ? `${u.platform === "android" ? "Android" : "Web"} · ${u.app_version ?? "?"}` : "—"}
                    {u.outdated && <span className="ml-1 text-warn">·old</span>}
                  </td>
                  <td className="px-3 py-2.5">
                    <SetupDots u={u} />
                  </td>
                  <td className="px-3 py-2.5">
                    <RiskPill score={u.risk} />
                  </td>
                  <td className="pr-3">
                    <ChevronRight size={16} className="text-muted" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <ul className="divide-y divide-line/70 md:hidden">
            {rows.map((u) => (
              <li key={u.id}>
                <button type="button" onClick={() => setOpen(u.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-surface">
                  <Who u={u} />
                  <span className="ml-auto flex shrink-0 flex-col items-end gap-1">
                    <Seen iso={u.last_seen} />
                    <span className="flex items-center gap-1">
                      <RiskPill score={u.risk} />
                      <SetupDots u={u} />
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {list.data && rows.length < list.data.total && (
        <button type="button" onClick={() => setLimit((l) => l + PAGE)} className="btn-paper h-10 w-full rounded-xl text-[13.5px] font-bold">
          Show more
        </button>
      )}
      <StudentDrawer id={open} onClose={() => setOpen(null)} onChanged={() => void list.reload()} onNotify={(u) => { setOpen(null); onNotify(u); }} />
    </div>
  );
}
