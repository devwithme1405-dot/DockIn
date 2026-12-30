"use client";

import { useEffect, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { AlertTriangle, Loader2, X } from "lucide-react";
import { createPortal } from "react-dom";
import { PickChats } from "@/components/ShareTask";
import { CheckSheet } from "@/components/solution/CheckSheet";
import { EditStep } from "@/components/solution/EditStep";
import { Preview } from "@/components/solution/Preview";
import { StudioBar } from "@/components/solution/StudioBar";
import { Done, Sending, type Step, Working } from "@/components/solution/Working";
import type { Phase } from "@/components/solution/phase";
import { clock, sleep, swapText } from "@/components/solution/shared";
import { useToast } from "@/components/ui";
import { useBackClose } from "@/lib/backClose";
import { sendMessage, uploadChatFile } from "@/lib/chat";
import { useCollege } from "@/lib/college";
import { detectAuthorAi } from "@/lib/detectAuthorAi";
import { guessRolls } from "@/lib/docx";
import { useTasks } from "@/lib/hooks";
import { DraftOnly, submitToLms, WebOnlyLms } from "@/lib/lmsSubmit";
import { isOffline } from "@/lib/net";
import { getProfile, saveProfile, setTaskDone } from "@/lib/repo";
import { assignInstance, type ChatSolution, docKind, type FileText as DocText, findMyAssignment, hits, makeCopy, type OutFormat, readText, readTextOnce, SOLUTION_MAX, SolutionError, solutionFor, suggestNames, theirDetails } from "@/lib/solution";
import type { Task } from "@/lib/types";

/**
 * Full screen, start to finish: pick the assignment, check the names, watch
 * DockIn make your copy, look at it, submit it to YOUR LMS, and see whether it
 * went in. With no `solution` it is your own file being handed in.
 */
export function CopyStudio({
  fileName,
  fileSize,
  load,
  solution,
  from,
  task: given,
  cacheKey,
  onClose,
}: {
  fileName: string;
  fileSize: number;
  /** Same key → the file's text is read only once per session. */
  cacheKey?: string;
  load: () => Promise<Blob>;
  solution?: ChatSolution | null;
  from?: string;
  task?: Task | null;
  onClose: () => void;
}) {
  const own = !solution;
  const toast = useToast();
  const tasks = useTasks();
  const profile = useLiveQuery(() => getProfile(), []);
  const { state } = useCollege();
  const [loader] = useState(() => load);
  const [phase, setPhase] = useState<Phase>("load");
  const [src, setSrc] = useState<{ blob: Blob; info: DocText | null } | null>(null);
  const [fail, setFail] = useState<{ msg: string; webOnly?: boolean; draft?: boolean; at: "load" | "make" | "submit" } | null>(null);
  const [chosenId, setChosenId] = useState<string | null>(given?.id ?? null);
  const [picking, setPicking] = useState(false);
  const [mine, setMine] = useState<{ name: string; roll: string } | null>(null);
  const [theirEdit, setTheirEdit] = useState<{ name: string; roll: string } | null>(null);
  const [aiGuess, setAiGuess] = useState<{ name: string; roll: string } | null>(null);
  const [format, setFormat] = useState<OutFormat>("keep");
  const [copy, setCopy] = useState<Awaited<ReturnType<typeof makeCopy>> | null>(null);
  const [steps, setSteps] = useState<Step[]>([]);
  const [checked, setChecked] = useState(false);
  // After handing it in: send what I submitted to friends, as a solution they can put their name on.
  const [sharing, setSharing] = useState(false);
  const [sharedTo, setSharedTo] = useState(0);
  const busy = phase === "working" || phase === "sending";
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useBackClose(true, () => {
    if (picking) setPicking(false);
    else if (!busy) closeRef.current();
  });

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const blob = await loader();
        const kind = docKind(fileName, blob.type);
        // Your own file goes in as it is even if DockIn can't read it.
        const read = cacheKey ? readTextOnce(cacheKey, blob, fileName) : readText(blob, fileName);
        const info = kind ? await read.catch((e) => (own ? null : Promise.reject(e))) : null;
        if (!alive) return;
        if (!info && !own) throw new SolutionError("Only Word (.docx) and PDF files can be changed.");
        setSrc({ blob, info });
        setPhase("setup");
      } catch (e) {
        if (!alive) return;
        setFail({ msg: e instanceof Error ? e.message : "Could not open the file.", at: "load" });
        setPhase("failed");
      }
    })();
    return () => {
      alive = false;
    };
  }, [loader, fileName, own, cacheKey]);

  const all = tasks ?? [];
  const auto = solution ? findMyAssignment(solution, all) : null;
  const task = (chosenId ? all.find((t) => t.id === chosenId) : null) ?? (chosenId ? null : (auto ?? given ?? null));
  const instance = task ? assignInstance(task.id) : null;
  const me = mine ?? { name: profile?.name?.trim() ?? "", roll: profile?.roll?.trim() ?? "" };
  const info = src?.info ?? null;
  const readable = !!info && !info.scanned;
  // My own upload can still carry someone else's name (a friend who isn't on
  // DockIn sent it): offer the same swap when the file names someone not me.
  const ownOther = (() => {
    if (!own || !readable) return { name: "", roll: "" };
    const d = theirDetails(info!.text, { name: "", roll: "" }, me);
    const mineWords = new Set(me.name.toLowerCase().split(/\s+/).filter((w) => w.length > 2));
    const isMe = d.name.toLowerCase().split(/\s+/).some((w) => mineWords.has(w));
    return { name: isMe ? "" : d.name, roll: d.roll };
  })();
  const swapping = readable && (!own || !!theirEdit || hits(info!.text, ownOther.name) + hits(info!.text, ownOther.roll) > 0);
  // Whose details come out: what the sender said — or, when the file says
  // otherwise, what is actually written in it. Editable either way.
  const theirBase = swapping
    ? solution
      ? theirDetails(info!.text, { name: solution.authorName, roll: solution.authorRoll }, me)
      : ownOther
    : { name: "", roll: "" };
  // AI sharpens the detected name/roll per field (only one the file truly
  // carries); a manual edit wins, the rule-based guess is the fallback.
  const their = theirEdit ?? { name: aiGuess?.name || theirBase.name, roll: aiGuess?.roll || theirBase.roll };
  const nameHits = swapping ? hits(info!.text, their.name) : 0;
  const rollHits = swapping ? hits(info!.text, their.roll) : 0;
  const swaps = swapping
    ? [
        { find: their.name, replace: me.name },
        { find: their.roll, replace: me.roll },
      ]
    : [];
  const theirHits = nameHits + rollHits;
  const needName = swapping && nameHits > 0 && me.name.trim().length < 2;
  const needRoll = swapping && rollHits > 0 && me.roll.trim().length < 2;
  const nameIdeas = swapping ? suggestNames(info!.text, [me.name, their.name]).slice(0, 3) : [];
  const rollIdeas = swapping ? guessRolls(info!.text).filter((r) => ![me.roll, their.roll].some((x) => x.trim().toLowerCase() === r.toLowerCase())).slice(0, 3) : [];
  // Quietly refine who to swap out with AI, so only the name and roll change
  // (not the "Name:" label or text near it). Clamped to a name the file really
  // carries; silent fallback to the rule-based guess when AI is off or unsure.
  useEffect(() => {
    if (!readable || !swapping || theirEdit || !info?.text) return;
    let alive = true;
    void detectAuthorAi(info.text, fileName, me).then((a) => {
      if (alive && a) setAiGuess(a);
    });
    // Clear any earlier guess when the file or editing state changes.
    return () => {
      alive = false;
      setAiGuess(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [info, readable, swapping, theirEdit, fileName]);

  const canSubmit = instance !== null && !!state.lms?.connected;

  async function make() {
    if (!src || needName || needRoll) return;
    setPhase("working");
    setSteps(["read"]);
    setFail(null);
    // Remember what they typed: asked once, prefilled (and editable) after.
    if (swapping && (me.name !== (profile?.name ?? "") || me.roll !== (profile?.roll ?? ""))) {
      void saveProfile({ ...(me.name.trim() ? { name: me.name.trim() } : {}), ...(me.roll.trim() ? { roll: me.roll.trim() } : {}) });
    }
    const t0 = clock();
    try {
      let out: Awaited<ReturnType<typeof makeCopy>>;
      if (info) {
        out = await makeCopy(src.blob, fileName, swaps, format, (s) => setSteps((p) => (p.includes(s) ? p : [...p, s])));
      } else {
        if (src.blob.size > 20 * 1048576) throw new SolutionError("Files over 20 MB have to be uploaded on the LMS website.");
        out = { blob: src.blob, name: fileName, kind: "pdf", changed: 0, text: "", shrunk: false };
      }
      setSteps((p) => [...p, "check"]);
      // Long enough to enjoy, never so long it feels slow.
      const rest = (swapping ? 3000 : 1600) - (clock() - t0);
      if (rest > 0) await sleep(rest);
      setCopy(out);
      setPhase("preview");
    } catch (e) {
      setFail({ msg: e instanceof Error ? e.message : "Could not make the copy.", at: "make" });
      setPhase("setup");
      toast.show(e instanceof Error ? e.message : "Could not make the copy.");
    }
  }

  async function submit() {
    if (!copy || !task || instance === null || busy) return;
    if (isOffline()) {
      toast.show("You're offline. Your copy is ready — hand it in once you're back online.");
      return;
    }
    setPhase("sending");
    setFail(null);
    const t0 = clock();
    try {
      const r = await submitToLms(instance, copy.blob, copy.name, { url: task.url, title: task.title });
      const rest = 2200 - (clock() - t0);
      if (rest > 0) await sleep(rest);
      await setTaskDone(task.id, true);
      setChecked(r.checked);
      navigator.vibrate?.([14, 50, 14]);
      setPhase("done");
    } catch (e) {
      const rest = 1200 - (clock() - t0);
      if (rest > 0) await sleep(rest);
      setFail({
        msg: e instanceof Error ? e.message : "The LMS did not take it.",
        webOnly: e instanceof WebOnlyLms,
        draft: e instanceof DraftOnly,
        at: "submit",
      });
      navigator.vibrate?.(30);
      setPhase("failed");
    }
  }

  async function shareSubmitted(threads: string[]) {
    if (!copy || !task) return;
    let body: Blob = copy.blob;
    if (body.size > SOLUTION_MAX) body = (await makeCopy(copy.blob, copy.name, [], "keep")).blob;
    const file = new File([body], copy.name, { type: body.type || copy.blob.type });
    // Whose name is in it now (mine, after the swap): friends' studios swap it for theirs.
    const author = { name: hits(copy.text, me.name) ? me.name : "", roll: hits(copy.text, me.roll) ? me.roll : "" };
    const sol = solutionFor(task, author);
    for (const th of threads) {
      const up = await uploadChatFile(th, file);
      await sendMessage(th, "", { file: { ...up, solution: sol } });
    }
    setSharedTo((n) => n + threads.length);
    setSharing(false);
    toast.show(threads.length === 1 ? "Sent — they can put their own name on it and submit" : `Sent to ${threads.length} chats`);
  }

  const head =
    phase === "preview"
      ? "Check your copy"
      : phase === "done"
        ? "Submitted"
        : phase === "failed" && fail?.at === "submit"
          ? "Not submitted"
          : own
            ? "Hand in to LMS"
            : "Make my copy";

  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();
  // On <body>, so nothing around the chat bubble (a transform, the chat's own
  // colours, its long-press and swipe) can reach in.
  return createPortal(
    <div
      className="studio-page fixed inset-0 z-[60] flex flex-col [animation:fade-in_160ms_ease-out]"
      role="dialog"
      aria-label={head}
      onPointerDown={stop}
      onPointerUp={stop}
      onPointerMove={stop}
      onClick={stop}
      onContextMenu={stop}
      onKeyDown={stop}
    >
      <header className="solid-bar flex items-center gap-1.5 rounded-none border-x-0 border-t-0 px-1.5 pt-[max(0.4rem,var(--sat))] pb-1.5">
        <button onClick={() => !busy && onClose()} disabled={busy} aria-label="Close" className="grid size-11 place-items-center rounded-full active:bg-surface-2 disabled:opacity-40">
          <X size={22} />
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[17.5px] leading-tight font-extrabold">{head}</p>
          <p className="truncate text-[12px] text-muted">{task?.title ?? solution?.title ?? fileName}</p>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-4 pb-36">
        {phase === "load" && (
          <div className="grid place-items-center pt-24 text-muted">
            <Loader2 size={26} className="animate-spin" />
            <p className="mt-3 text-[13.5px]">Opening the file…</p>
          </div>
        )}

        {phase === "setup" && src && <EditStep fail={fail} fileName={fileName} fileSize={fileSize} format={format} from={from} info={info} me={me} nameHits={nameHits} nameIdeas={nameIdeas} needName={needName} needRoll={needRoll} own={own} ownOther={ownOther} readable={readable} rollHits={rollHits} rollIdeas={rollIdeas} setFormat={setFormat} setMine={setMine} setPicking={setPicking} setTheirEdit={setTheirEdit} src={src} swapping={swapping} task={task} their={their} theirHits={theirHits} toast={toast} />}

        {phase === "working" && (
          <Working
            from={swapping ? their.name : ""}
            to={swapping ? me.name : ""}
            fromRoll={swapping ? their.roll : ""}
            toRoll={swapping ? me.roll : ""}
            steps={steps}
            convert={format === "pdf" && info?.kind === "docx"}
            big={(src?.blob.size ?? 0) > SOLUTION_MAX}
            own={!swapping}
          />
        )}

        {phase === "preview" && copy && src && (
          <Preview
            copy={copy}
            original={swapping ? swapText(info!.text, swaps) : copy.text || info?.text || ""}
            marks={swapping ? [me.name, me.roll] : []}
            leftover={swapping ? hits(copy.text, their.name) + hits(copy.text, their.roll) : 0}
            swapped={swapping}
            theirName={their.name}
            scanned={!!info?.scanned}
          />
        )}

        {phase === "sending" && <Sending title={task?.title ?? ""} />}

        {phase === "done" && <Done title={task?.title ?? ""} checked={checked} />}

        {phase === "failed" && fail && (
          <div className="anim-pop pt-8 text-center">
            <div className="mx-auto grid size-24 place-items-center rounded-full bg-danger/12 text-danger [animation:check-pop_420ms_cubic-bezier(.2,1.4,.4,1)_both]">
              <AlertTriangle size={40} />
            </div>
            <p className="mt-5 text-[22px] font-extrabold">{fail.at === "submit" ? "Not submitted" : "Couldn't open it"}</p>
            <p className="mx-auto mt-2 max-w-[19rem] text-[14px] leading-snug text-muted">
              {fail.webOnly ? "Your LMS login only works on the website, so DockIn can't upload for you. Save the file and upload it on the LMS." : fail.msg}
            </p>
            {fail.at === "submit" && <p className="mt-3 text-[12.5px] text-muted">Nothing was handed in. Your copy is still here.</p>}
          </div>
        )}
      </div>

      {/* footer actions */}
      {(phase === "setup" || phase === "preview" || phase === "done" || phase === "failed") && <StudioBar canSubmit={canSubmit} copy={copy} fail={fail} make={make} needName={needName} needRoll={needRoll} onClose={onClose} own={own} phase={phase} setPhase={setPhase} setSharing={setSharing} sharedTo={sharedTo} state={state} submit={submit} swapping={swapping} task={task} theirHits={theirHits} />}

      {picking && <CheckSheet all={all} setChosenId={setChosenId} setPicking={setPicking} state={state} task={task} />}
      <PickChats open={sharing} title="Share with friends" onClose={() => setSharing(false)} onSend={shareSubmitted} />
    </div>,
    document.body,
  );
}
