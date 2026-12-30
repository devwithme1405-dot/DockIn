"use client";

import type { Dispatch, SetStateAction } from "react";
import { TaskRow } from "@/components/TaskParts";
import { cx } from "@/components/ui";
import { BUCKET_LABEL, type Bucket } from "@/lib/tasks";
import type { Subject, Task } from "@/lib/types";

interface TaskGroupsProps {
  groups: { bucket: Bucket; items: Task[]; }[];
  open: (t: Task) => void;
  setJustDone: Dispatch<SetStateAction<ReadonlySet<string>>>;
  subjectById: Map<string, Subject>;
  today: string;
}

export function TaskGroups({ groups, open, setJustDone, subjectById, today }: TaskGroupsProps) {
  return (
    <div className="space-y-5 px-5">
      {groups.map((g) => (
        <section key={g.bucket}>
          <h2
            className={cx(
              "mb-1.5 flex items-center gap-2 text-[13px] font-semibold",
              g.bucket === "overdue" ? "text-danger" : "text-muted",
            )}
          >
            {BUCKET_LABEL[g.bucket]}
            <span className="font-normal tabular-nums">{g.items.length}</span>
          </h2>
          <ul className="divide-y divide-line overflow-hidden rounded-2xl lift">
            {g.items.map((t) => (
              <TaskRow
                key={t.id}
                task={t}
                today={today}
                subject={t.subjectId ? subjectById.get(t.subjectId) : undefined}
                onOpen={() => open(t)}
                onDone={(id) => setJustDone((cur) => new Set(cur).add(id))}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
