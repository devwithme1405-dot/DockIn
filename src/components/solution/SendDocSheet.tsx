"use client";

import { type CSSProperties, useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { ArrowLeft, ChevronRight, GraduationCap, Loader2, Send } from "lucide-react";
import { dueLabel, size } from "@/components/solution/shared";
import { cx, Sheet, useToast } from "@/components/ui";
import { sendMessage, uploadChatFile } from "@/lib/chat";
import { useCollege } from "@/lib/college";
import { useTasks } from "@/lib/hooks";
import { getProfile } from "@/lib/repo";
import { type ChatSolution, detectAuthor, docKind, type FileText as DocText, hits, makeCopy, pickableAssignments, readText, SOLUTION_MAX, solutionFor, theirDetails } from "@/lib/solution";
import type { Task } from "@/lib/types";

// ---------------------------------------------------------------------------
// Sending: "just a file, or the solution to an assignment?"

/**
 * Asked when a Word file or PDF is sent in a chat. A plain file goes as it
 * always did; a solution carries which LMS assignment it answers and the
 * sender's own name and enrollment as they are written in it.
 */
export function SendDocSheet({ file, thread, onClose }: { file: File; thread: string; onClose: () => void }) {
  const toast = useToast();
  const tasks = useTasks();
  const profile = useLiveQuery(() => getProfile(), []);
  const { state } = useCollege();
  const [step, setStep] = useState<"what" | "which">("what");
  const [sending, setSending] = useState<string | null>(null);
  const [custom, setCustom] = useState("");
  const [typing, setTyping] = useState(false);
  const [info, setInfo] = useState<DocText | null>(null);
  const [busy, setBusy] = useState(false);
  const kind = docKind(file.name, file.type);
  const list = pickableAssignments(tasks ?? []);

  // Read the file once, in the background, as soon as it might be a solution.
  useEffect(() => {
    let alive = true;
    if (!kind) return;
    readText(file, file.name)
      .then((t) => alive && setInfo(t))
      .catch(() => alive && setInfo({ kind, text: "", scanned: true }));
    return () => {
      alive = false;
    };
  }, [file, kind]);

  async function sendPlain() {
    setBusy(true);
    try {
      const up = await uploadChatFile(thread, file);
      await sendMessage(thread, "", { file: up });
      onClose();
    } catch (e) {
      toast.show(e instanceof Error ? e.message : "Could not send that file.");
      setBusy(false);
    }
  }

  /**
   * Sends it straight away: whose name and enrollment are in the file is read
   * from the file itself (yours, or whoever's it is). Anyone who gets it can
   * still correct that on their own "Edit & submit" screen.
   */
  async function sendSolution(task: Task | null, typed?: string) {
    const title = task?.title ?? typed?.trim() ?? "";
    if (!title || busy) return;
    setBusy(true);
    setSending(task?.id ?? "typed");
    try {
      const read = info ?? (kind ? await readText(file, file.name).catch(() => ({ kind, text: "", scanned: true })) : null);
      const guess = read && !read.scanned ? detectAuthor(read.text, file.name, profile ?? {}) : null;
      const who = read && guess ? theirDetails(read.text, { name: guess.name, roll: guess.roll }, { name: "", roll: "" }) : { name: "", roll: "" };
      const author = {
        name: read && hits(read.text, who.name) ? who.name : "",
        roll: read && hits(read.text, who.roll) ? who.roll : "",
      };
      let body: File = file;
      if (file.size > SOLUTION_MAX) {
        const small = await makeCopy(file, file.name, [], "keep");
        body = new File([small.blob], file.name, { type: small.blob.type || file.type });
      }
      const sol: ChatSolution = task
        ? solutionFor(task, author)
        : { instance: null, title: title.slice(0, 140), authorName: author.name, authorRoll: author.roll };
      const up = await uploadChatFile(thread, body);
      await sendMessage(thread, "", { file: { ...up, solution: sol } });
      toast.show("Solution sent — everyone can put their own name on it and submit");
      onClose();
    } catch (e) {
      toast.show(e instanceof Error ? e.message : "Could not send it.");
      setBusy(false);
      setSending(null);
    }
  }

  const title =
    step === "what" ? "Send this file" : "Which assignment?";

  return (
    <Sheet open onClose={() => (busy ? undefined : onClose())} title={title}>
      <div className="mb-4 flex items-center gap-3 rounded-2xl bg-surface-2 px-3 py-2.5">
        <span className={cx("grid h-10 w-9 shrink-0 place-items-center rounded-lg text-[10px] font-extrabold text-white", kind === "pdf" ? "bg-[#d64545]" : kind === "docx" ? "bg-[#2b5797]" : "bg-[#7a6a5a]")}>
          {(file.name.split(".").pop() ?? "").toUpperCase().slice(0, 4)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] font-bold">{file.name}</p>
          <p className="text-[12px] text-muted">{size(file.size)}</p>
        </div>
      </div>

      {step === "what" && (
        <div key="what" className="anim-pop space-y-2.5">
          <button
            onClick={() => (kind ? setStep("which") : undefined)}
            disabled={!kind || busy}
            className="flex w-full items-center gap-3 rounded-2xl border-[1.5px] border-[#e9a865] bg-gradient-to-br from-[#fff3e4] to-[#ffe7cf] p-3.5 text-left transition active:scale-[0.98] disabled:opacity-50 dark:from-[#3b2a1b] dark:to-[#2c1f15]"
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[#e07a2c] text-white shadow-sm">
              <GraduationCap size={21} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-extrabold">Solution for an LMS assignment</span>
              <span className="block text-[12.5px] leading-snug text-muted">
                {kind ? "Friends put their own name on it and submit to their LMS" : "Only Word or PDF files can be solutions"}
              </span>
            </span>
            <ChevronRight size={18} className="shrink-0 text-muted" />
          </button>
          <button
            onClick={() => void sendPlain()}
            disabled={busy}
            className="flex w-full items-center gap-3 rounded-2xl border-[1.5px] border-card-edge bg-card p-3.5 text-left transition active:scale-[0.98] disabled:opacity-50"
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-surface-2 text-muted">
              {busy ? <Loader2 size={20} className="animate-spin" /> : <Send size={19} />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-extrabold">Just send the file</span>
              <span className="block text-[12.5px] text-muted">Like any other document</span>
            </span>
          </button>
        </div>
      )}

      {step === "which" && (
        <div key="which" className="anim-pop">
          {list.length > 0 ? (
            <ul className="-mx-1 max-h-[46dvh] space-y-1.5 overflow-y-auto px-1 pb-1">
              {list.map((t, i) => (
                <li key={t.id} className="anim-pop" style={{ "--d": `${Math.min(i, 8) * 28}ms` } as CSSProperties}>
                  <button
                    onClick={() => void sendSolution(t)}
                    disabled={busy}
                    className="flex w-full items-center gap-3 rounded-2xl border-[1.5px] border-card-edge bg-card px-3 py-2.5 text-left transition active:scale-[0.98] disabled:opacity-60"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14.5px] font-bold">{t.title}</span>
                      <span className="block truncate text-[12px] text-muted">{[t.notes, dueLabel(t)].filter(Boolean).join(" · ")}</span>
                    </span>
                    {t.done && <span className="shrink-0 rounded-full bg-safe/15 px-2 py-0.5 text-[11px] font-bold text-safe">Submitted</span>}
                    {sending === t.id ? <Loader2 size={17} className="shrink-0 animate-spin text-mess" /> : <Send size={16} className="shrink-0 text-mess" />}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-2xl bg-surface-2 px-3.5 py-3 text-[13px] leading-snug text-muted">
              {state.lms?.connected
                ? "No open LMS assignments right now. Type its name below."
                : "Connect your LMS (Profile → College accounts) to pick from your assignments — or type its name below."}
            </p>
          )}
          {typing ? (
            <div className="mt-3 flex gap-2">
              <input
                value={custom}
                onChange={(e) => setCustom(e.target.value.slice(0, 140))}
                placeholder="e.g. DBMS Assignment 4"
                autoFocus
                className="h-12 min-w-0 flex-1 rounded-2xl border-[1.5px] border-card-edge bg-card px-4 text-[15.5px] outline-none focus:border-orange"
              />
              <button
                onClick={() => void sendSolution(null, custom)}
                disabled={!custom.trim() || busy}
                className="btn-leather grid size-12 shrink-0 place-items-center rounded-2xl disabled:opacity-50"
                aria-label="Send"
              >
                {sending === "typed" ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
              </button>
            </div>
          ) : (
            <button onClick={() => setTyping(true)} className="mt-3 w-full rounded-2xl py-2.5 text-[13.5px] font-bold text-mess">
              Not in the list? Type its name
            </button>
          )}
          <button onClick={() => setStep("what")} className="mt-1 flex items-center gap-1 text-[13px] font-bold text-muted">
            <ArrowLeft size={14} /> Back
          </button>
        </div>
      )}

    </Sheet>
  );
}
