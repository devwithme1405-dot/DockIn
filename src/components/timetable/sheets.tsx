"use client";

import { useRef, useState } from "react";
import { Check, Plus } from "lucide-react";
import { Button, Chip, cx, Field, inputCls } from "@/components/ui";
import { fmtTime } from "@/lib/dates";
import { MAX_SPAN, type PeriodGrid, periodsOf, roomAfter, sanitiseGrid, spanOf, spanTimes } from "@/lib/periods";
import { addSubject } from "@/lib/repo";
import type { ClassKind, Slot, Subject } from "@/lib/types";

/** Monday first; Sunday is only offered once something is on it. */
export const WEEK = [1, 2, 3, 4, 5, 6, 0];

/** "Data Structures" becomes DS, "DBMS" stays DBMS. */
function codeFor(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "";
  if (words.length === 1) return words[0].slice(0, 4).toUpperCase();
  return words
    .map((w) => w[0])
    .join("")
    .slice(0, 4)
    .toUpperCase();
}

export interface Placed {
  slot: Slot;
  subject: Subject | undefined;
  period: number | null;
  span: number;
}

/** Type a name, press enter, it is in. */
export function SubjectAdder({ onAdded }: { onAdded: () => void }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLInputElement>(null);

  async function add() {
    const n = name.trim();
    if (!n || busy) return;
    setBusy(true);
    await addSubject({ name: n, code: codeFor(n) });
    setName("");
    setBusy(false);
    onAdded();
    box.current?.focus();
  }

  return (
    <div className="flex gap-2.5">
      <input
        ref={box}
        className={inputCls}
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && void add()}
        placeholder="Add a subject, e.g. DBMS"
        aria-label="Subject name"
      />
      <Button onClick={add} disabled={!name.trim() || busy} className="shrink-0 px-4">
        <Plus size={18} />
      </Button>
    </div>
  );
}

export function ClassSheet({
  subjects,
  grid,
  period,
  slot,
  onSave,
  onRemove,
}: {
  subjects: Subject[];
  grid: PeriodGrid;
  period: number;
  slot?: Slot;
  onSave: (v: { subjectId: string; kind: ClassKind; span: number; room: string; period: number }) => void;
  onRemove?: () => void;
}) {
  const [subjectId, setSubjectId] = useState(slot?.subjectId ?? subjects[0]?.id ?? "");
  const [kind, setKind] = useState<ClassKind>(slot?.kind ?? "lecture");
  const [span, setSpan] = useState(slot ? spanOf(grid, slot.start, slot.end) : 1);
  const [room, setRoom] = useState(slot?.room ?? "");

  const max = roomAfter(grid, period);
  const shown = Math.min(span, max);
  const times = spanTimes(grid, period, shown);

  return (
    <div>
      <p className="mb-1.5 text-[13px] font-medium text-muted">Subject</p>
      <div className="mb-4 flex flex-wrap gap-2">
        {subjects.map((s) => (
          <Chip key={s.id} active={subjectId === s.id} onClick={() => setSubjectId(s.id)}>
            {s.code || s.name}
          </Chip>
        ))}
      </div>

      <p className="mb-1.5 text-[13px] font-medium text-muted">Type</p>
      <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-surface-2 p-1">
        {(["lecture", "practical"] as ClassKind[]).map((k) => (
          <button
            key={k}
            onClick={() => {
              setKind(k);
              // A lab almost always runs two periods; a lecture almost always one.
              setSpan(k === "practical" ? Math.min(2, max) : 1);
            }}
            aria-pressed={kind === k}
            className={cx(
              "h-10 rounded-lg text-sm font-medium transition",
              kind === k ? "bg-surface text-text shadow-sm" : "text-muted",
            )}
          >
            {k === "practical" ? "Lab" : "Lecture"}
          </button>
        ))}
      </div>

      <p className="mb-1.5 text-[13px] font-medium text-muted">How many periods</p>
      <div className="mb-2 flex gap-2">
        {Array.from({ length: Math.min(MAX_SPAN, max) }, (_, i) => i + 1).map((n) => (
          <Chip key={n} active={shown === n} onClick={() => setSpan(n)}>
            {n}
          </Chip>
        ))}
      </div>
      <p className="mb-4 text-[13px] text-muted">
        {fmtTime(times.start)} – {fmtTime(times.end)}
      </p>

      <Field label="Room (optional)">
        <input className={inputCls} value={room} onChange={(e) => setRoom(e.target.value)} placeholder="N-204" />
      </Field>

      <Button
        className="w-full"
        onClick={() => onSave({ subjectId, kind, span: shown, room: room.trim(), period })}
        disabled={!subjectId}
      >
        <Check size={17} /> {slot ? "Save" : "Add class"}
      </Button>
      {onRemove && (
        <Button variant="danger" className="mt-2.5 w-full" onClick={onRemove}>
          Remove this class
        </Button>
      )}
    </div>
  );
}

export function GridSheet({ grid, onSave }: { grid: PeriodGrid; onSave: (g: PeriodGrid) => void }) {
  const [start, setStart] = useState(grid.start);
  const [length, setLength] = useState(String(grid.length));
  const [gap, setGap] = useState(String(grid.gap));
  const [count, setCount] = useState(String(grid.count));

  const preview = periodsOf(
    sanitiseGrid({ start, length: Number(length), gap: Number(gap), count: Number(count) }),
  );

  return (
    <div>
      <p className="mb-4 text-[14px] text-muted">
        Every college runs a slightly different day. Set it once and the timetable lines up.
      </p>
      <Field label="First class starts at">
        <input className={inputCls} type="time" value={start} onChange={(e) => setStart(e.target.value)} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Class length (minutes)">
          <input className={inputCls} inputMode="numeric" value={length} onChange={(e) => setLength(e.target.value)} />
        </Field>
        <Field label="Break between (minutes)">
          <input className={inputCls} inputMode="numeric" value={gap} onChange={(e) => setGap(e.target.value)} />
        </Field>
      </div>
      <Field label="Periods in a day">
        <input className={inputCls} inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} />
      </Field>

      <p className="mb-1.5 text-[13px] font-medium text-muted">Your day</p>
      <div className="mb-5 max-h-40 overflow-y-auto rounded-xl bg-surface-2 p-3 text-[13px] text-muted">
        {preview.map((p) => (
          <p key={p.n} className="tabular-nums">
            {p.n}. {p.label}
          </p>
        ))}
      </div>

      <Button
        className="w-full"
        onClick={() =>
          onSave(sanitiseGrid({ start, length: Number(length), gap: Number(gap), count: Number(count) }))
        }
      >
        Save timings
      </Button>
    </div>
  );
}
