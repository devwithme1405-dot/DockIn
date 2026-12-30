"use client";

import { CalendarDays, Check, ListChecks, Plus, X } from "lucide-react";
import type { Dispatch, RefObject, SetStateAction } from "react";
import { KIND_ICON, fmtClock } from "@/components/TaskParts";
import { TIME_CHIPS, dateChips } from "@/components/task/dates";
import { cx } from "@/components/ui";
import { KINDS } from "@/lib/tasks";
import type { Subtask, TaskKind } from "@/lib/types";

interface TitleBoxProps {
  isExam: boolean;
  kind: TaskKind;
  setKind: Dispatch<SetStateAction<TaskKind>>;
  setTitle: Dispatch<SetStateAction<string>>;
  title: string;
  titleRef: RefObject<HTMLInputElement | null>;
}

export function TitleBox({ isExam, kind, setKind, setTitle, title, titleRef }: TitleBoxProps) {
  return (
    <div className="field overflow-hidden focus-within:border-[#d9772b]">
      <input
        ref={titleRef}
        className="h-14 w-full bg-transparent px-4 text-[18px] font-bold outline-none placeholder:font-semibold placeholder:text-muted/70"
        placeholder={isExam ? "e.g. DBMS mid-sem" : "What needs to be done?"}
        value={title}
        maxLength={120}
        onChange={(e) => setTitle(e.target.value)}
        aria-label="Title"
      />
      <div className="flex gap-1.5 overflow-x-auto border-t border-card-edge/50 px-2.5 py-2.5 [scrollbar-width:none]" role="radiogroup" aria-label="Type">
        {KINDS.map((k) => {
          const Icon = KIND_ICON[k.id];
          return (
            <button
              key={k.id}
              type="button"
              role="radio"
              aria-checked={kind === k.id}
              onClick={() => setKind(k.id)}
              className="chip inline-flex items-center gap-1.5"
            >
              <Icon size={14} />
              {k.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface DuePickerProps {
  dueDate: string | null;
  dueTime: string;
  inputBase: "field h-12 w-full px-3.5 text-[16px]";
  isExam: boolean;
  room: string;
  setDueDate: Dispatch<SetStateAction<string | null>>;
  setDueTime: Dispatch<SetStateAction<string>>;
  setRoom: Dispatch<SetStateAction<string>>;
  today: string;
}

export function DuePicker({ dueDate, dueTime, inputBase, isExam, room, setDueDate, setDueTime, setRoom, today }: DuePickerProps) {
  return (
    <section className="form-card">
      <p className="form-label">
        <CalendarDays size={14} /> {isExam ? "Date & time" : "Due"}
      </p>
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
        {dateChips(today).map((c) => (
          <button key={c.label} type="button" aria-pressed={dueDate === c.date} onClick={() => setDueDate(c.date)} className="chip">
            {c.label}
          </button>
        ))}
        <button type="button" aria-pressed={dueDate === null} onClick={() => setDueDate(null)} className="chip">
          No date
        </button>
      </div>
      <div className="mt-2 grid grid-cols-[1fr_auto] gap-2">
        <input
          type="date"
          value={dueDate ?? ""}
          onChange={(e) => setDueDate(e.target.value || null)}
          aria-label="Date"
          className={cx(inputBase, "min-w-0 text-[15px]")}
        />
        <input
          type="time"
          value={dueTime}
          onChange={(e) => setDueTime(e.target.value)}
          aria-label="Time"
          className={cx(inputBase, "w-[8.4rem] text-[15px]")}
        />
      </div>
      <div className="-mx-1 mt-2 flex gap-1.5 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none]">
        {[null, ...TIME_CHIPS].map((t) => (
          <button
            key={t ?? "none"}
            type="button"
            aria-pressed={(dueTime || null) === t}
            onClick={() => setDueTime(t ?? "")}
            className="chip h-8 px-3 text-[12.5px]"
          >
            {t ? fmtClock(t) : "No time"}
          </button>
        ))}
      </div>
      {isExam && (
        <input
          className={cx(inputBase, "mt-2")}
          placeholder="Hall / room (optional)"
          value={room}
          onChange={(e) => setRoom(e.target.value)}
          aria-label="Room"
        />
      )}
    </section>
  );
}

interface StepsProps {
  addSub: () => void;
  inputBase: "field h-12 w-full px-3.5 text-[16px]";
  isExam: boolean;
  newSub: string;
  setNewSub: Dispatch<SetStateAction<string>>;
  setSubtasks: Dispatch<SetStateAction<Subtask[]>>;
  subtasks: Subtask[];
}

export function Steps({ addSub, inputBase, isExam, newSub, setNewSub, setSubtasks, subtasks }: StepsProps) {
  return (
    <section className="form-card">
      <p className="form-label">
        <ListChecks size={14} /> {isExam ? "Syllabus topics" : "Checklist"}
      </p>
      {subtasks.length > 0 && (
        <ul className="mb-2 space-y-1.5">
          {subtasks.map((s) => (
            <li key={s.id} className="field flex items-center gap-2.5 px-3 py-2">
              <button
                type="button"
                aria-label={s.done ? "Mark not done" : "Mark done"}
                onClick={() => setSubtasks((list) => list.map((x) => (x.id === s.id ? { ...x, done: !x.done } : x)))}
                className={cx(
                  "grid size-5 shrink-0 place-items-center rounded-md border-2",
                  s.done ? "border-safe bg-safe text-white" : "border-line bg-bg text-transparent",
                )}
              >
                <Check size={12} strokeWidth={3.5} />
              </button>
              <span className={cx("min-w-0 flex-1 text-[15px] [overflow-wrap:anywhere]", s.done && "text-muted line-through")}>{s.text}</span>
              <button type="button" aria-label="Remove" onClick={() => setSubtasks((list) => list.filter((x) => x.id !== s.id))} className="text-muted">
                <X size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <input
          className={cx(inputBase, "h-11 flex-1")}
          placeholder={isExam ? "Add a topic, e.g. Normalization" : "Add a step"}
          value={newSub}
          maxLength={80}
          onChange={(e) => setNewSub(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addSub();
            }
          }}
          aria-label="New checklist item"
        />
        <button type="button" onClick={addSub} aria-label="Add item" className="btn-paper grid size-11 shrink-0 place-items-center rounded-xl">
          <Plus size={18} />
        </button>
      </div>
    </section>
  );
}
