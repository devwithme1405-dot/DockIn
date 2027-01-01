"use client";

import { useEffect, useId, useRef, useState } from "react";
import { fmt } from "./parts";

/** The charts of DockIn Admin: one colour for one thing, and every value there to read. */

function useWidth(start = 600) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(start);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => e && setW(Math.max(200, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [box, w] as const;
}

/** A round top for the axis: 1, 2 or 5 times a power of ten, split in up to four. */
function axis(max: number): { top: number; step: number } {
  if (max <= 4) return { top: 4, step: 1 };
  const raw = max / 4;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw && Number.isInteger(s)) ?? 10 * p;
  return { top: Math.ceil(max / step) * step, step };
}

/** One count per day (or hour). Point at a bar, or move with the arrow keys, to read it. */
export function Bars({ values, labels, what, height = 210, bad }: { values: number[]; labels: string[]; what: string; height?: number; bad?: boolean }) {
  const [box, w] = useWidth();
  const [at, setAt] = useState<number | null>(null);
  const n = values.length;
  const { top, step } = axis(Math.max(0, ...values));
  const pad = { l: 8 + String(fmt(top)).length * 7.5, r: 2, t: 10, b: 24 };
  const slot = (w - pad.l - pad.r) / Math.max(1, n);
  const thick = Math.min(28, Math.max(2, slot - Math.max(2, slot * 0.22)));
  const y = (v: number) => pad.t + (1 - v / top) * (height - pad.t - pad.b);
  const x = (i: number) => pad.l + slot * i + (slot - thick) / 2;
  const color = bad ? "var(--danger)" : "var(--mark)";
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(w / 92))));
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  return (
    <div ref={box} className="relative">
      <svg
        width={w}
        height={height}
        className="block max-w-full touch-pan-y"
        role="img"
        tabIndex={0}
        aria-label={`${what}: ${labels.map((l, i) => `${l} ${values[i]}`).join(", ")}`}
        onPointerMove={(e) => setAt(Math.max(0, Math.min(n - 1, Math.floor((e.clientX - e.currentTarget.getBoundingClientRect().left - pad.l) / slot))))}
        onPointerLeave={() => setAt(null)}
        onBlur={() => setAt(null)}
        onKeyDown={(e) => {
          const d = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
          if (!d) return;
          e.preventDefault();
          setAt((i) => Math.max(0, Math.min(n - 1, (i ?? n) + d)));
        }}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={w - pad.r} y1={y(t)} y2={y(t)} stroke="var(--line)" />
            <text x={pad.l - 7} y={y(t) + 4} textAnchor="end" fontSize="12" fill="var(--muted)">
              {fmt(t)}
            </text>
          </g>
        ))}
        {at !== null && <rect x={pad.l + slot * at} y={pad.t} width={slot} height={height - pad.t - pad.b} fill="var(--surface-2)" opacity="0.7" />}
        {values.map((v, i) => {
          const h = Math.max(v > 0 ? 2 : 0, y(0) - y(v));
          const r = Math.min(4, thick / 2, h);
          return h ? <path key={i} d={`M${x(i)} ${y(0)} v${-(h - r)} q0 ${-r} ${r} ${-r} h${thick - 2 * r} q${r} 0 ${r} ${r} v${h - r} z`} fill={color} opacity={at === null || at === i ? 1 : 0.45} /> : null;
        })}
        {labels.map((l, i) =>
          (n - 1 - i) % every === 0 ? (
            <text key={i} x={Math.min(w - 2, x(i) + thick / 2)} y={height - 6} textAnchor={i === n - 1 ? "end" : "middle"} fontSize="12" fill="var(--muted)">
              {l}
            </text>
          ) : null,
        )}
      </svg>
      {at !== null && (
        <div className="pointer-events-none absolute -top-1 z-10 rounded-xl bg-ink px-3 py-1.5 text-[13.5px] whitespace-nowrap text-on-ink" style={{ left: Math.min(w - 130, Math.max(0, x(at) + thick / 2 - 60)) }}>
          <b className="ad-num">{fmt(values[at])}</b> <span className="opacity-75">{labels[at]}</span>
        </div>
      )}
    </div>
  );
}

/** The shape of a number over the last days, under it. */
export function Spark({ values, bad }: { values: number[]; bad?: boolean }) {
  const id = useId().replace(/:/g, "");
  const max = Math.max(1, ...values);
  const pts = values.map((v, i) => `${((i / Math.max(1, values.length - 1)) * 100).toFixed(2)},${(31 - (v / max) * 28).toFixed(2)}`);
  const color = bad ? "var(--danger)" : "var(--mark)";
  return (
    <svg viewBox="0 0 100 34" preserveAspectRatio="none" className="ad-spark" aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.2" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={`0,34 ${pts.join(" ")} 100,34`} fill={`url(#${id})`} />
      <polyline points={pts.join(" ")} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

/** Names with a bar each, longest first. */
export function BarList({ items, bad }: { items: { label: string; value: number; note?: string }[]; bad?: boolean }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="grid gap-3.5">
      {items.map((i) => (
        <li key={i.label} className="ad-meter">
          <span className="min-w-0 truncate">{i.label}</span>
          <b>
            {fmt(i.value)} {i.note && <small>{i.note}</small>}
          </b>
          <div className="ad-bar">
            <i className={bad ? "bad" : undefined} style={{ width: `${(i.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** How far people got, and how many were lost at each step. */
export function Funnel({ steps }: { steps: { label: string; value: number }[] }) {
  const top = Math.max(1, steps[0]?.value ?? 1);
  return (
    <ol className="grid gap-3.5">
      {steps.map((s) => (
        <li key={s.label} className="ad-meter">
          <span>{s.label}</span>
          <b>
            {Math.round((s.value / top) * 100)}% <small>{fmt(s.value)}</small>
          </b>
          <div className="ad-bar" style={{ height: 14, borderRadius: 5 }}>
            <i style={{ width: `${(s.value / top) * 100}%` }} />
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Each row a week of new students; each cell how many of them still open DockIn so many weeks later. */
export function Cohorts({ rows, labelOf }: { rows: { week: string; size: number; active: (number | null)[] }[]; labelOf: (week: string) => string }) {
  const cols = Math.max(1, ...rows.map((r) => r.active.filter((a) => a !== null).length));
  return (
    <div className="-mx-1 overflow-x-auto">
      <table className="ad-cohort">
        <thead>
          <tr>
            <th className="text-left!">Joined</th>
            <th>People</th>
            {Array.from({ length: cols }, (_, i) => (
              <th key={i}>{i ? `Week ${i}` : "That week"}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.week}>
              <th className="text-left!">{labelOf(r.week)}</th>
              <td>{fmt(r.size)}</td>
              {Array.from({ length: cols }, (_, i) => {
                const v = r.active[i];
                if (v === null || v === undefined) return <td key={i} />;
                const pct = r.size ? Math.round((v / r.size) * 100) : 0;
                return (
                  <td key={i} title={`${v} of ${r.size}`} style={{ background: `color-mix(in oklab, var(--deep) ${Math.round((pct / 100) ** 1.5 * 100)}%, var(--accent-soft))`, color: pct >= 50 ? "var(--on-deep)" : undefined }}>
                    {pct}%
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
