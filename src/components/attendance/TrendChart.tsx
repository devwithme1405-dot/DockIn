"use client";

import { useState } from "react";
import { fmtPct, type TrendPoint } from "@/lib/attendance";

// ---------- trend chart ----------

function fmtWeek(w: string): string {
  const [, m, d] = w.split("-").map(Number);
  return `${d} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1]}`;
}

export function TrendChart({ points, target }: { points: TrendPoint[]; target: number }) {
  const [active, setActive] = useState<number | null>(null);

  if (points.length < 2) {
    return (
      <p className="rounded-xl bg-surface-2 px-3 py-6 text-center text-sm text-muted">
        Mark classes across two weeks to see your trend.
      </p>
    );
  }

  const W = 320;
  const H = 150;
  const pad = { l: 34, r: 12, t: 12, b: 24 };
  const minV = Math.min(...points.map((p) => p.pct), target);
  const lo = Math.max(0, Math.floor((minV - 8) / 10) * 10);
  const hi = 100;
  const x = (i: number) => pad.l + (i / (points.length - 1)) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b);
  const path = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)} ${y(p.pct).toFixed(1)}`).join(" ");
  const ticks = [lo, Math.round((lo + hi) / 2), hi];
  const shown = active ?? points.length - 1;
  const sp = points[shown];

  return (
    <div>
      <p className="mb-1 text-[13px] tabular-nums">
        <span className="font-semibold">{fmtPct(sp.pct)}</span>
        <span className="text-muted"> · week of {fmtWeek(sp.week)}</span>
      </p>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full touch-none select-none"
        role="img"
        aria-label={`Attendance trend over ${points.length} weeks, latest ${fmtPct(points[points.length - 1].pct)}`}
        onPointerLeave={() => setActive(null)}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={1} />
            <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" fontSize={10} fill="var(--muted)">
              {t}
            </text>
          </g>
        ))}
        <line
          x1={pad.l}
          x2={W - pad.r}
          y1={y(target)}
          y2={y(target)}
          stroke="var(--muted)"
          strokeWidth={1.25}
          strokeDasharray="4 4"
        />
        <text x={W - pad.r} y={y(target) - 5} textAnchor="end" fontSize={10} fill="var(--muted)">
          Target {target}%
        </text>
        <path d={path} fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {points.map((p, i) => (
          <g key={p.week}>
            <circle
              cx={x(i)}
              cy={y(p.pct)}
              r={i === shown ? 5 : 3.5}
              fill="var(--accent)"
              stroke="var(--surface)"
              strokeWidth={2}
            />
            <circle
              cx={x(i)}
              cy={y(p.pct)}
              r={16}
              fill="transparent"
              onPointerEnter={() => setActive(i)}
              onPointerDown={() => setActive(i)}
            />
          </g>
        ))}
        <text x={x(0)} y={H - 6} textAnchor="start" fontSize={10} fill="var(--muted)">
          {fmtWeek(points[0].week)}
        </text>
        <text x={x(points.length - 1)} y={H - 6} textAnchor="end" fontSize={10} fill="var(--muted)">
          {fmtWeek(points[points.length - 1].week)}
        </text>
      </svg>
    </div>
  );
}
