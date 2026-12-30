import type { ReactNode } from "react";
import type { AttendanceState } from "@/lib/types";

const TONE: Record<AttendanceState, string> = { none: "var(--safe)", safe: "var(--ring-ok)", warn: "#f0a016", danger: "var(--ring-low)" };

/** A percentage as a ring, with a notch where the target is. */
export function Ring({ pct, target, tone, size, width, label, children }: { pct: number | null; target: number; tone: AttendanceState; size: number; width: number; label?: string; children?: ReactNode }) {
  const r = (size - width) / 2;
  const round = 2 * Math.PI * r;
  const a = (target / 100) * 2 * Math.PI - Math.PI / 2;
  const at = (q: number) => [size / 2 + Math.cos(a) * q, size / 2 + Math.sin(a) * q].map((v) => v.toFixed(2));
  const [x1, y1] = at(r - width / 2 - 1.5);
  const [x2, y2] = at(r + width / 2 + 1.5);
  return (
    <span className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }} role={label ? "img" : undefined} aria-label={label}>
      <svg width={size} height={size} className="absolute inset-0 overflow-visible" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeOpacity={0.12} strokeWidth={width} />
        {!!pct && (
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={TONE[tone]} strokeWidth={width} strokeLinecap="round" strokeDasharray={round} strokeDashoffset={round * (1 - Math.min(100, pct) / 100)} transform={`rotate(-90 ${size / 2} ${size / 2})`} className="cp-ringfill" style={{ ["--round" as string]: round }} />
        )}
        <path d={`M${x1} ${y1}L${x2} ${y2}`} stroke="var(--text)" strokeWidth={size > 100 ? 3.5 : 2.5} strokeLinecap="round" />
      </svg>
      <span className="relative">{children}</span>
    </span>
  );
}
