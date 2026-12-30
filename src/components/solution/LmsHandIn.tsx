"use client";

import { useRef, useState } from "react";
import { ChevronRight, PenLine, Send } from "lucide-react";
import { CopyStudio } from "@/components/SolutionStudio";
import { first, useSolutionsFor } from "@/components/solution/shared";
import { useAuth } from "@/lib/auth";
import { type ChatFile, downloadChatFile } from "@/lib/chat";
import { assignInstance } from "@/lib/solution";
import type { Task } from "@/lib/types";

/**
 * An LMS assignment's own hand-in on the Tasks page: upload your file (and
 * optionally turn Word into PDF), or take a friend's solution with your name.
 */
export function LmsHandIn({ task }: { task: Task }) {
  const input = useRef<HTMLInputElement>(null);
  const me = useAuth().session?.user.id ?? null;
  const [own, setOwn] = useState<File | null>(null);
  const [theirs, setTheirs] = useState<{ f: ChatFile; from: string } | null>(null);
  const solutions = useSolutionsFor(task).filter((s) => s.author !== me);
  if (assignInstance(task.id) === null) {
    // Only a quiz has to be done on the LMS itself.
    return task.url && (task.kind === "quiz" || task.id.startsWith("lms-quiz-")) ? (
      <a href={task.url} target="_blank" rel="noreferrer" className="btn-paper mb-4 flex h-12 items-center justify-center gap-1.5 rounded-2xl px-4 text-[14px]">
        Take the quiz on LMS ↗
      </a>
    ) : null;
  }
  return (
    <div className="mb-4">
      <input
        ref={input}
        type="file"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) setOwn(f);
          e.target.value = "";
        }}
      />
      <button
        type="button"
        onClick={() => input.current?.click()}
        className="btn-leather flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-[14.5px]"
      >
        <Send size={17} /> {task.done ? "Upload again to LMS" : "Upload my file to LMS"}
      </button>
      {solutions.length > 0 && (
        <div className="mt-2 space-y-1.5">
          {solutions.slice(0, 3).map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setTheirs({ f: s.f, from: s.from })}
              className="flex w-full items-center gap-3 rounded-2xl border-[1.5px] border-[#e9a865] bg-gradient-to-br from-[#fff3e4] to-[#ffe7cf] px-3 py-2.5 text-left active:scale-[0.99] dark:from-[#3b2a1b] dark:to-[#2c1f15]"
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#e07a2c] text-white">
                <PenLine size={16} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-extrabold">Use {first(s.from)}&apos;s solution</span>
                <span className="block truncate text-[12px] text-muted">Your name on it, then submit · {s.f.name}</span>
              </span>
              <ChevronRight size={17} className="shrink-0 text-muted" />
            </button>
          ))}
        </div>
      )}
      {own && (
        <CopyStudio key={own.name + own.lastModified} fileName={own.name} fileSize={own.size} load={async () => own} task={task} onClose={() => setOwn(null)} />
      )}
      {theirs && (
        <CopyStudio
          key={theirs.f.path}
          fileName={theirs.f.name}
          fileSize={theirs.f.size}
          load={() => downloadChatFile(theirs.f)}
          cacheKey={theirs.f.path}
          solution={theirs.f.solution}
          from={theirs.from}
          task={task}
          onClose={() => setTheirs(null)}
        />
      )}
    </div>
  );
}
