"use client";

import type { ToastApi } from "@/components/ui";
import { Trash2 } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import { SubjectAdder } from "@/components/timetable/sheets";
import { Button, SubjectTile } from "@/components/ui";
import { seedSampleTimetable } from "@/lib/repo";
import type { Slot, Subject } from "@/lib/types";

interface LiveNoticeProps {
  empty: boolean;
  live: Slot[];
  setOnSubjects: Dispatch<SetStateAction<boolean>>;
  setRemovingSubject: Dispatch<SetStateAction<Subject | null>>;
  subjects: Subject[];
  toast: ToastApi;
}

export function LiveNotice({ empty, live, setOnSubjects, setRemovingSubject, subjects, toast }: LiveNoticeProps) {
  return (
    <div className="px-5">
      <p className="text-[15px] text-muted">
        {live.length === 0
          ? "Add every subject you have this semester. Next you will tap the periods each one runs in."
          : "Add or remove a subject. Removing one takes its classes with it."}
      </p>

      <div className="mt-5">
        <SubjectAdder onAdded={() => setOnSubjects(true)} />
      </div>

      {subjects.length > 0 && (
        <ul className="mt-4 divide-y divide-line overflow-hidden rounded-2xl lift">
          {subjects.map((s) => (
            <li key={s.id} className="flex items-center gap-3 px-3.5 py-2.5">
              <SubjectTile name={s.name} code={s.code} color={s.color} size={36} />
              <span className="min-w-0 flex-1 truncate text-[15px]">{s.name}</span>
              <button
                onClick={() => setRemovingSubject(s)}
                aria-label={`Remove ${s.name}`}
                className="grid size-9 place-items-center rounded-full text-danger"
              >
                <Trash2 size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <Button className="mt-5 w-full" disabled={empty} onClick={() => setOnSubjects(false)}>
        {live.length === 0 ? "Next: lay out the week" : "Done"}
      </Button>

      {live.length === 0 && (
        <div className="mt-6 rounded-2xl border border-dashed border-line p-4 text-center">
          <p className="text-[13.5px] text-muted">In a hurry?</p>
          <Button
            variant="secondary"
            size="sm"
            className="mt-2"
            onClick={async () => {
              await seedSampleTimetable();
              setOnSubjects(false);
              toast.show("Sample week added. Edit it to match yours.");
            }}
          >
            Load a sample week
          </Button>
        </div>
      )}
      <div className="h-8" />
    </div>
  );
}
