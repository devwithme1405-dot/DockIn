"use client";

import type { Reading } from "@/components/outpass/reading";
import { Mic, Sparkles, Wand2 } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import { PRESETS } from "@/components/outpass/draft";
import { cx } from "@/components/ui";
import { DockBot } from "@/components/v3/DockBot";
import type { PassReading } from "@/lib/outpass";
import { track, type Flags } from "@/lib/telemetry";
import { canListen, saveVoiceLang, savedVoiceLang, type VoiceState } from "@/lib/v3/voice";

interface TellDockInProps {
  apply: (r: PassReading) => void;
  campus: boolean;
  changed: boolean;
  fill: (text?: string) => void;
  flags: Flags;
  lang: string;
  line: string;
  listening: boolean;
  open: number;
  reading: Reading | null;
  setLang: Dispatch<SetStateAction<string>>;
  setLine: Dispatch<SetStateAction<string>>;
  spoken: string;
  voice: { state: VoiceState; partial: string; level: number; error: string | null; start: (lang: string) => Promise<void>; finish: () => void; cancel: () => void; };
}

export function TellDockIn({ apply, campus, changed, fill, flags, lang, line, listening, open, reading, setLang, setLine, spoken, voice }: TellDockInProps) {
  return (
    <div className="op-hero relative overflow-hidden rounded-[22px] border-[1.5px] border-card-edge bg-card p-3.5 shadow-[0_3px_0_var(--pbtn-lip)]">
      <div className="flex items-center gap-2.5">
        <DockBot size={campus ? 58 : 44} mood={listening ? "listening" : reading ? "happy" : "idle"} />
        <div className="min-w-0 flex-1">
          <p className="text-[14.5px] font-extrabold leading-tight">{campus && reading ? "Anything to change?" : "Tell me the pass you need"}</p>
          <p className="text-[12px] text-muted">{campus ? (reading ? "Like: 5 baje kar do, kal nahi parso, ek ghanta aur" : "Type it like a message, and the form fills itself") : <>Type it like you&apos;d text a friend — I&apos;ll fill the form</>}</p>
        </div>
      </div>
      <div className="op-write relative mt-3 rounded-2xl border-[1.5px] border-line bg-surface focus-within:border-accent">
        <textarea
          value={listening ? voice.partial || line : line}
          onChange={(e) => setLine(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void fill();
            }
          }}
          placeholder={listening ? "Listening…" : campus ? "friday ko ghar jana hai, sunday wapas" : "e.g. kal 4 baje market jaana hai"}
          aria-label="Describe the pass"
          enterKeyHint="go"
          rows={campus ? 2 : 3}
          className="block min-h-[96px] w-full resize-none bg-transparent px-4 pt-3 pb-12 text-[17px] leading-snug font-semibold outline-none placeholder:font-medium placeholder:text-muted/70"
        />
        <div className="absolute right-2 bottom-2 left-3 flex items-center gap-2">
          {campus && !listening && canListen() && flags.voice ? (
            <span className="min-w-0 flex-1">
              <button
                type="button"
                onClick={() => {
                  const next = lang === "en-IN" ? "hi-IN" : "en-IN";
                  setLang(next);
                  saveVoiceLang(next);
                }}
                aria-label={`Mic listens for ${lang === "en-IN" ? "English" : "Hindi and English"}. Tap to change`}
                className="h-9 max-w-full truncate rounded-full bg-surface-2 px-3 text-[13px] font-semibold"
              >
                Mic: {lang === "en-IN" ? "English" : "Hinglish"}
              </button>
            </span>
          ) : (
            <span className="flex-1 truncate text-[11.5px] text-muted">{listening ? "Speak now — Hindi, English or both" : "Hindi, English, Hinglish — all fine"}</span>
          )}
          {canListen() && flags.voice && (
            <button
              type="button"
              onClick={() => {
                if (listening) return voice.finish();
                track("outpass.voice");
                void voice.start(campus ? lang : savedVoiceLang());
              }}
              aria-label={listening ? "Stop listening" : "Say it"}
              className={cx("grid size-10 place-items-center rounded-full transition", listening ? "op-mic-live bg-danger text-white" : "bg-accent-soft text-accent")}
            >
              <Mic size={18} />
            </button>
          )}
          <button type="button" onClick={() => fill()} className="btn-leather inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-[13.5px]" aria-label="Fill the form">
            <Wand2 size={16} /> Fill
          </button>
        </div>
      </div>
      {voice.state === "error" && voice.error && <p className="mt-2 text-[12.5px] font-semibold text-danger">{voice.error}</p>}
      <div className="-mx-3.5 mt-2.5 flex gap-1.5 overflow-x-auto px-3.5 pb-0.5">
        {PRESETS.map((pr) => (
          <button key={pr.label} type="button" onClick={() => apply(pr.build())} className="btn-paper lip-sm shrink-0 rounded-full px-3 py-1.5 text-[12.5px]">
            {pr.label}
          </button>
        ))}
      </div>

      {/* what it understood */}
      {reading && (
        <div key={reading.n} className="mt-3 border-t border-dashed border-line pt-3">
          {campus && spoken && (
            <button type="button" onClick={() => setLine(spoken)} className="mb-2.5 flex w-full items-center gap-2 text-left text-[14px] text-muted" aria-label="Put your words back in the box to fix them">
              <span className="min-w-0 flex-1 truncate">You said: {spoken}</span>
              <span className="shrink-0 font-bold text-text">Edit</span>
            </button>
          )}
          <p className="mb-1.5 flex items-center gap-1 text-[11.5px] font-bold tracking-[0.08em] text-safe uppercase">
            <Sparkles size={13} /> {campus && changed ? "Changed" : "Got it"}{open ? ` · ${open} quick ${open === 1 ? "question" : "questions"}` : ""}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {reading.heard.map((h, i) => (
              <span key={`${h}-${i}`} className="anim-pop rounded-full bg-safe-soft px-2.5 py-1 text-[12.5px] font-bold text-safe" style={{ "--d": `${i * 90}ms` } as React.CSSProperties}>
                {h}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
