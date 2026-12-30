"use client";

import { useState } from "react";
import { pctFine, pctText } from "@/components/campus/bits";
import type { Sem } from "@/components/campus/useSem";
import { cx, Sheet } from "@/components/ui";
import type { PastSemester } from "@/lib/campus/semester";
import { addDays } from "@/lib/dates";
import { saveProfile } from "@/lib/repo";

/** Every semester with numbers, side by side. */
export function Semesters({ list, target, onPick }: { list: { key: string; label: string; pct: number }[]; target: number; onPick: (key: string) => void }) {
  if (list.length < 2) return null;
  // From 50 up: between 70 and 90 is where the difference is.
  const high = (p: number) => Math.max(0.08, Math.min(1, (p - 50) / 50));
  return (
    <section aria-label="Semester by semester" className="mx-5 rounded-3xl bg-card px-5 pt-4 pb-4">
      <h2 className="text-[17px] font-bold">Semester by semester</h2>
      <div className="relative mt-3 flex h-[128px] items-end gap-3">
        <span className="absolute inset-x-0 border-t-2 border-dashed border-muted/40" style={{ bottom: 24 + high(target) * 78 }} aria-hidden />
        {list.map((x) => (
          <button key={x.key} type="button" onClick={() => onPick(x.key)} className="relative flex h-full min-w-0 flex-1 flex-col items-center justify-end" aria-label={`${x.label}, ${pctText(x.pct, target)}`}>
            <b className="text-[15px] tnum">{pctText(x.pct, target)}</b>
            <span className={cx("mt-1 w-full max-w-[64px] rounded-t-xl rounded-b-md", x.pct + 1e-9 < target ? "bg-danger" : "bg-safe")} style={{ height: high(x.pct) * 78 }} />
            <span className="mt-1 h-5 text-[13px] font-semibold text-muted">{x.label}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

export function EndSheet({ open, sem, today, own, onClose }: { open: boolean; sem: Sem; today: string; own: Record<string, string> | undefined; onClose: () => void }) {
  const [d, setD] = useState(sem.now.end);
  const max = addDays(sem.now.start, 200);
  const ok = d >= sem.now.start && d <= max;
  return (
    <Sheet open={open} onClose={onClose} title={`When does ${sem.name} end?`}>
      <p className="text-[15px] text-muted">The last day of classes, before exams. Skips and the trip calculator count up to it.</p>
      <input type="date" value={d} min={sem.now.start} max={max} onChange={(e) => setD(e.target.value || sem.now.end)} aria-label="Last teaching day" className="field mt-4 h-12 w-full rounded-2xl px-4 text-[16px] font-semibold" />
      {d < today && ok && <p className="mt-2 text-[14px] text-muted">That day has passed, so {sem.name} will show as finished.</p>}
      <div className="mt-4 flex gap-2 pb-2">
        {own?.[sem.now.key] && (
          <button
            type="button"
            className="btn-paper h-12 flex-1 rounded-full text-[15px]"
            onClick={async () => {
              const next = { ...own };
              delete next[sem.now.key];
              await saveProfile({ semEnds: next });
              onClose();
            }}
          >
            Use the usual date
          </button>
        )}
        <button
          type="button"
          disabled={!ok}
          className="btn-leather h-12 flex-1 rounded-full text-[15px] disabled:opacity-50"
          onClick={async () => {
            await saveProfile({ semEnds: { ...own, [sem.now.key]: d } });
            onClose();
          }}
        >
          Save
        </button>
      </div>
    </Sheet>
  );
}

/** The final count of a semester DockIn never saw. */
export function TypeSheet({ label, was, onSave, onClose }: { label: string; was: PastSemester | null; onSave: (present: number, total: number) => Promise<void>; onClose: () => void }) {
  const [p, setP] = useState(was ? String(was.present) : "");
  const [t, setT] = useState(was ? String(was.total) : "");
  const present = Number(p);
  const total = Number(t);
  const ok = p !== "" && t !== "" && total > 0 && total < 2000 && present <= total;
  const box = (name: string, v: string, set: (v: string) => void) => (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-[14px] font-semibold text-muted">{name}</span>
      <input inputMode="numeric" value={v} onChange={(e) => set(e.target.value.replace(/\D/g, "").slice(0, 4))} className="field h-12 w-full rounded-2xl px-4 text-[18px] font-bold tnum" />
    </label>
  );
  return (
    <Sheet open onClose={onClose} title={`${label}, final numbers`}>
      <div className="grid grid-cols-2 gap-3">
        {box("Classes attended", p, setP)}
        {box("Classes held", t, setT)}
      </div>
      <p className="mt-3 min-h-6 text-[15px]" aria-live="polite">
        {p && t && present > total ? <span className="font-semibold text-danger">Attended can&apos;t be more than held</span> : ok ? <b>{pctFine((present / total) * 100)}</b> : <span className="text-muted">MyCamu shows both under Attendance.</span>}
      </p>
      <button type="button" disabled={!ok} onClick={() => void onSave(present, total)} className="btn-leather mt-3 mb-2 h-12 w-full rounded-full text-[16px] disabled:opacity-45">
        Save
      </button>
    </Sheet>
  );
}
