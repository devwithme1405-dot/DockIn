"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { Button, cx, Field, inputCls, Sheet } from "@/components/ui";
import { fmtTime, WEEKDAYS_SHORT } from "@/lib/dates";
import type { Slot } from "@/lib/types";

export function Stat({ label, value, tone }: { label: string; value: number | string; tone: string }) {
  return (
    <div>
      <dd className={cx("text-[20px] font-semibold tabular-nums", tone)}>{value}</dd>
      <dt className="text-xs text-muted">{label}</dt>
    </div>
  );
}

export function BigAction({
  label,
  icon: Icon,
  on,
  selected,
  onClick,
}: {
  label: string;
  icon: typeof Check;
  on: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={selected}
      className={cx(
        "flex h-[4.25rem] flex-col items-center justify-center gap-1 rounded-2xl text-[13px] font-medium transition active:scale-[0.97]",
        selected ? on : "bg-surface-2 text-text",
      )}
    >
      <Icon size={20} strokeWidth={2.5} />
      {label}
    </button>
  );
}

export function Schedule({ slots }: { slots: Slot[] }) {
  if (slots.length === 0) {
    return <p className="text-sm text-muted">No weekly classes yet.</p>;
  }
  const order = [1, 2, 3, 4, 5, 6, 0];
  const sorted = [...slots].sort(
    (a, b) => order.indexOf(a.weekday) - order.indexOf(b.weekday) || a.start.localeCompare(b.start),
  );
  return (
    <ul className="space-y-2">
      {sorted.map((s) => (
        <li key={s.id} className="flex items-center justify-between text-sm">
          <span className="w-12 font-medium">{WEEKDAYS_SHORT[s.weekday]}</span>
          <span className="flex-1 text-muted tabular-nums">
            {fmtTime(s.start)} to {fmtTime(s.end)}
          </span>
          <span className="rounded-md bg-surface-2 px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide text-muted">
            {s.kind === "practical" ? "Lab" : "Lecture"}
          </span>
        </li>
      ))}
    </ul>
  );
}

// ---------- starting numbers ----------

export function BaseSheet({
  open,
  onClose,
  initialAttended,
  initialTotal,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  initialAttended: number;
  initialTotal: number;
  onSave: (attended: number, total: number) => Promise<void>;
}) {
  const [attended, setAttended] = useState(String(initialAttended || ""));
  const [total, setTotal] = useState(String(initialTotal || ""));
  const a = Number(attended || 0);
  const t = Number(total || 0);
  const valid = Number.isInteger(a) && Number.isInteger(t) && a >= 0 && t >= 0 && a <= t;

  return (
    <Sheet open={open} onClose={onClose} title="Classes before DockIn">
      <p className="mb-4 text-sm text-muted">
        Check your college portal and enter the totals so far this semester. DockIn adds every class
        you mark from now on.
      </p>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Attended">
          <input
            className={inputCls}
            inputMode="numeric"
            value={attended}
            onChange={(e) => setAttended(e.target.value.replace(/\D/g, ""))}
            placeholder="18"
          />
        </Field>
        <Field label="Total held">
          <input
            className={inputCls}
            inputMode="numeric"
            value={total}
            onChange={(e) => setTotal(e.target.value.replace(/\D/g, ""))}
            placeholder="22"
          />
        </Field>
      </div>
      {!valid && <p className="mb-3 text-sm text-danger">Attended cannot be more than total held.</p>}
      <Button
        className="w-full"
        disabled={!valid}
        onClick={async () => {
          await onSave(a, t);
          onClose();
        }}
      >
        Save
      </Button>
    </Sheet>
  );
}
