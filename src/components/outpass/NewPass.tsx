"use client";

import { openWebCamu } from "@/lib/camu/sheet";
import { useCamuLink } from "@/lib/camu/web";
import { useEffect, useRef, useState } from "react";
import { XCircle } from "lucide-react";
import { Asks } from "@/components/outpass/Asks";
import { PassFields } from "@/components/outpass/PassFields";
import { ReviewSheet } from "@/components/outpass/ReviewSheet";
import { SendBar } from "@/components/outpass/SendBar";
import { TellDockIn } from "@/components/outpass/TellDockIn";
import { blank, DEFAULT_REASON, settle } from "@/components/outpass/draft";
import type { Reading } from "@/components/outpass/reading";
import { useToast } from "@/components/ui";
import { useCampus } from "@/lib/campus/flag";
import { backChoices, understand } from "@/lib/campus/passWords";
import { PASS_WORDS, pickHeard } from "@/lib/campus/voicePick";
import { addDays, toDateStr } from "@/lib/dates";
import { DAYOUT_END, type PassDraft, type PassKind, readPass, REASONS, type TimeAsk } from "@/lib/outpass";
import { track, useFlags } from "@/lib/telemetry";
import { useBlobUrl } from "@/lib/useBlobUrl";
import type { CamuPass } from "@/lib/v3/camuPass";
import { parsePassAi } from "@/lib/v3/parsePassAi";
import { clashes, fetchHistory } from "@/lib/v3/passHistory";
import { type DirectState, directState, sendable, sendPass, sendToCamu } from "@/lib/v3/passSend";
import { romanise } from "@/lib/v3/romanise";
import { passProblem, savePass } from "@/lib/v3/savePass";
import { v3db } from "@/lib/v3/store";
import { savedVoiceLang, useVoice } from "@/lib/v3/voice";

export function NewPass({ initial, kind, onSaved }: { initial?: PassDraft; kind?: PassKind; onSaved: (id: string) => void }) {
  const toast = useToast();
  const [d, setD] = useState<PassDraft>(() => (initial ? settle(initial) : blank(kind)));
  const campus = useCampus();
  /** Bumped to open the going-out time (the new look's picker). */
  const [askTime, setAskTime] = useState(0);
  const fillSeq = useRef(0);
  const [needBack, setNeedBack] = useState(false);
  const [changed, setChanged] = useState(false);
  /** The last line it read, to put back in the box and fix a word. */
  const [spoken, setSpoken] = useState("");
  const [line, setLine] = useState("");
  const [reading, setReading] = useState<Reading | null>(null);
  const [writing, setWriting] = useState(false);
  const [proof, setProof] = useState<Blob | null>(null);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  /** MyCamu said no — its reason, in plain words. */
  const [refusal, setRefusal] = useState<string | null>(null);
  /** The one-look summary before a pass goes into MyCamu. */
  const [review, setReview] = useState(false);
  /** MyCamu passes that overlap this one (null: still checking). */
  const [blockers, setBlockers] = useState<CamuPass[] | null>(null);
  /** This phone can send a day out to MyCamu itself. */
  const [asked, setDirect] = useState<DirectState | null>(null);
  // On the web that changes the moment MyCamu is connected, with this pass still open.
  const linked = !!useCamuLink().status?.linked;
  const direct = asked === "web" && linked ? "ready" : asked;
  const flags = useFlags();
  const pick = useRef<HTMLInputElement>(null);
  const reasonBox = useRef<HTMLInputElement>(null);
  const fromTimeBox = useRef<HTMLInputElement>(null);
  const proofUrl = useBlobUrl(proof ?? undefined);
  const today = toDateStr();
  const voice = useVoice((text) => void fill(campus ? text : romanise(text)), campus ? { hints: PASS_WORDS, pick: (g) => pickHeard(g, new Date(), reading ? d : null) } : undefined);
  const [lang, setLang] = useState(savedVoiceLang);

  useEffect(() => {
    let gone = false;
    void directState().then((st) => {
      if (!gone) setDirect(st);
    });
    return () => {
      gone = true;
    };
  }, []);
  const listening = voice.state === "starting" || voice.state === "listening" || voice.state === "hearing" || voice.state === "processing";

  function patch(p: Partial<PassDraft>) {
    setRefusal(null);
    if (campus) fillSeq.current++;
    setD((cur) => {
      const next = { ...cur, ...p };
      if (next.kind === "dayout") {
        next.toDate = next.fromDate;
        if (p.kind === "dayout" || next.toTime > DAYOUT_END) next.toTime = DAYOUT_END;
      } else if (next.toDate < next.fromDate) next.toDate = next.fromDate;
      if (p.kind === "leave" && cur.kind === "dayout" && next.toDate === next.fromDate) next.toDate = addDays(next.fromDate, 1);
      return next;
    });
    // A time set by hand answers the question about it.
    if (reading && (p.fromTime || p.toTime || p.kind)) {
      setReading({
        ...reading,
        asks: p.kind ? [] : reading.asks.filter((a) => !(a.which === "from" ? p.fromTime : p.toTime)),
        needStart: p.fromTime || p.kind ? false : reading.needStart,
      });
    }
  }

  function apply(r: ReturnType<typeof readPass>) {
    setRefusal(null);
    setD(r.draft);
    setWriting(!!r.draft.reason && !REASONS[r.draft.kind].includes(r.draft.reason));
    setReading((prev) => ({ n: (prev?.n ?? 0) + 1, heard: r.heard, asks: campus ? r.asks.filter((a) => a.must) : r.asks, needStart: r.needStart }));
  }
  function fill(text = line) {
    const words = text.trim();
    if (!words) return;
    setLine(words);
    // Fill instantly from the built-in reader — same look as always — then let the
    // AI quietly refine it when it's on. Nothing on screen says which one read it,
    // and if the AI is off, down or slow this simply stays as the reader's answer.
    if (campus) {
      const u = understand(words, new Date(), reading ? d : null);
      apply(u);
      setNeedBack(u.needBack);
      setChanged(u.edited);
      setSpoken(words);
      setLine("");
      // Day, time and reason were all there: no second opinion needed.
      if (u.sure || u.edited) return;
      // The AI may only fill in what the words didn't settle, and only while the form is untouched.
      const mine = ++fillSeq.current;
      void parsePassAi(words).then((ai) => {
        if (!ai || mine !== fillSeq.current) return;
        const merged: PassDraft = {
          ...u.draft,
          ...(u.said.day ? {} : { fromDate: ai.draft.fromDate, toDate: u.draft.kind === "dayout" ? ai.draft.fromDate : ai.draft.toDate }),
          ...(u.said.time || ai.draft.kind !== u.draft.kind ? {} : { fromTime: ai.draft.fromTime, toTime: ai.draft.toTime }),
          ...(u.said.reason || /^outing$/i.test(ai.draft.reason) ? {} : { reason: ai.draft.reason }),
        };
        setD(merged);
        setWriting(!!merged.reason && !REASONS[merged.kind].includes(merged.reason));
      });
      return;
    }
    apply(readPass(words));
    const seq = ++fillSeq.current;
    void parsePassAi(words).then((ai) => {
      if (ai && seq === fillSeq.current) apply(ai);
    });
  }

  function answer(a: TimeAsk, t: string) {
    setD((cur) => ({ ...cur, [a.which === "from" ? "fromTime" : "toTime"]: t }));
    if (reading) setReading({ ...reading, asks: reading.asks.filter((x) => x !== a) });
  }

  const reasons = REASONS[d.kind];
  const custom = writing || (!!d.reason && !reasons.includes(d.reason));
  const problem = passProblem({ ...d, reason: d.reason || "x" }, !!proof);
  // No reason given → "Outing", what most passes say anyway.
  const reasonMissing = false;
  const reasonOf = (r: string) => r.trim() || DEFAULT_REASON;
  const open = reading ? reading.asks.length + (reading.needStart ? 1 : 0) : 0;

  const straight = direct === "ready" && sendable(d, proof);

  /** Reads MyCamu and finds the live passes this one would collide with. */
  function checkClashes(p: PassDraft = d) {
    setBlockers(null);
    fetchHistory()
      .then((list) => setBlockers(clashes(p, list)))
      .catch(() => setBlockers([]));
  }

  /** Times with both AM and PM possible, still not tapped. */
  const unanswered = reading?.asks.filter((a) => a.must) ?? [];

  function blocked(): boolean {
    setTried(true);
    setRefusal(null);
    return !!(problem || reasonMissing || unanswered.length);
  }

  async function save(toCamu: boolean) {
    if (blocked()) return;
    if (toCamu && direct === "web") return openWebCamu(true);
    // Straight into MyCamu: one look at the whole pass first.
    if (toCamu && straight) {
      setReview(true);
      checkClashes();
      return;
    }
    setBusy(true);
    const clean = { ...d, reason: reasonOf(d.reason) };
    try {
      const id = await savePass(clean, proof ?? undefined, "manual");
      // Why it couldn't go straight in (not set up, old app…) is what the dashboard needs to see.
      track("outpass.made", { kind: clean.kind, via: "local", why: direct ?? "unknown" });
      if (toCamu) {
        const how = await sendToCamu(clean, proof ?? undefined).catch(() => "copied" as const);
        if (how === "copied") toast.show("Details copied — paste them in MyCamu");
      }
      onSaved(id);
    } finally {
      setBusy(false);
    }
  }

  /** After the review: send to MyCamu, then trust only MyCamu's own list. */
  async function send() {
    setReview(false);
    setBusy(true);
    const clean = { ...d, reason: reasonOf(d.reason) };
    try {
      const r = await sendPass(clean, proof);
      track("outpass.sent", r.kind === "made" ? { ok: true, kind: clean.kind } : { ok: false, kind: clean.kind, code: r.kind === "refused" ? "refused" : r.why });
      if (r.kind === "refused") {
        setRefusal(r.message);
        checkClashes(clean);
        return;
      }
      if (r.kind === "made") {
        const id = await savePass(clean, proof ?? undefined, "manual");
        await v3db.passes.update(id, {
          status: r.status,
          camuId: r.camuId,
          camu: r.record ?? undefined,
          verifiedAt: Date.now(),
          sentByDockIn: true,
          updatedAt: Date.now(),
        });
        if (r.already) toast.show("It was already in MyCamu — not sent again");
        track("outpass.made", { kind: clean.kind, via: "direct" });
        onSaved(id);
        return;
      }
      if (r.why === "unsure") {
        // It may have gone through: save it, but don't open MyCamu to send it twice.
        const id = await savePass(clean, undefined, "manual");
        await v3db.passes.update(id, { sentByDockIn: true, updatedAt: Date.now() });
        toast.show("Couldn't confirm it in MyCamu yet — check before sending again");
        track("outpass.made", { kind: clean.kind, via: "unsure" });
        onSaved(id);
        return;
      }
      toast.show(r.why === "expired" ? "MyCamu sign-in ended — opening MyCamu" : "Couldn't reach MyCamu — opening it instead");
      const id = await savePass(clean, undefined, "manual");
      track("outpass.made", { kind: clean.kind, via: "local", why: r.why });
      await sendToCamu(clean).catch(() => "copied");
      onSaved(id);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={campus ? "cd-newpass px-5 pt-4 pb-16" : "px-4 pt-3 pb-[calc(7rem+var(--sab))]"}>
      {/* a time/date that has gone — up top, where it's seen, not buried below */}
      {tried && problem && (
        <div className="anim-pop mb-3 flex items-start gap-2 rounded-2xl border-2 border-danger bg-danger-soft px-3 py-2.5">
          <XCircle size={17} className="mt-0.5 shrink-0 text-danger" />
          <p className="text-[13px] font-bold text-danger">{problem}</p>
        </div>
      )}
      {/* say it */}
      <div className="cd-tell">
        <TellDockIn apply={apply} campus={campus} changed={changed} fill={fill} flags={flags} lang={lang} line={line} listening={listening} open={open} reading={reading} setLang={setLang} setLine={setLine} spoken={spoken} voice={voice} />
      </div>

      {campus && needBack && d.kind === "leave" && (
        <div className="anim-pop mt-3 rounded-3xl bg-run-soft p-4" role="group" aria-label="When are you coming back?">
          <p className="text-[16px] font-bold">When are you coming back?</p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {backChoices(d.fromDate).map((c) => (
              <button
                key={c.date}
                type="button"
                onClick={() => {
                  patch({ toDate: c.date });
                  setNeedBack(false);
                }}
                className="h-11 rounded-full bg-bg px-4 text-[14.5px] font-bold"
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* the quick questions */}
      {reading && (reading.asks.length > 0 || reading.needStart) && <Asks answer={answer} campus={campus} d={d} fromTimeBox={fromTimeBox} patch={patch} reading={reading} setAskTime={setAskTime} today={today} tried={tried} />}

      <PassFields key={reading?.n ?? 0} askTime={askTime} campus={campus} custom={custom} d={d} direct={direct} fromTimeBox={fromTimeBox} patch={patch} pick={pick} problem={problem} proof={proof} proofUrl={proofUrl} reading={reading} reasonBox={reasonBox} reasonMissing={reasonMissing} reasons={reasons} setProof={setProof} setWriting={setWriting} today={today} tried={tried} unanswered={unanswered} />

      <ReviewSheet blockers={blockers} checkClashes={checkClashes} d={d} reasonOf={reasonOf} review={review} send={send} setReview={setReview} />

      {/* actions */}
      <SendBar blockers={blockers} busy={busy} campus={campus} checkClashes={checkClashes} d={d} reasonOf={reasonOf} refusal={refusal} save={save} straight={straight} />
    </div>
  );
}
