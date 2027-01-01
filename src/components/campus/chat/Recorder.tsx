"use client";

import { useEffect, useRef, useState } from "react";
import { SendHorizontal, Trash2 } from "lucide-react";
import { mmss } from "@/components/chat/VoiceNote";
import { MAX_SECS, type Recording, type Voice } from "@/lib/chat";

const BARS = 34;

/** The box you type in, while a voice message is being spoken. */
export function Recorder({ rec, onSend, onCancel }: { rec: Recording; onSend: (v: Voice | null) => void; onCancel: () => void }) {
  const [secs, setSecs] = useState(0);
  const [bars, setBars] = useState<number[]>(() => Array.from({ length: BARS }, () => 4));
  const done = useRef(false);
  const send = useRef(async () => {});
  useEffect(() => {
    send.current = async () => {
      if (done.current) return;
      done.current = true;
      onSend(await rec.stop());
    };
  });
  useEffect(() => {
    const from = Date.now();
    const t = window.setInterval(() => {
      const s = (Date.now() - from) / 1000;
      setSecs(s);
      setBars((b) => [...b.slice(1), Math.max(6, rec.level())]);
      if (s >= MAX_SECS) void send.current();
    }, 90);
    return () => {
      window.clearInterval(t);
      // The chat was left in the middle of it: nothing is sent, and the microphone is let go.
      if (!done.current) rec.cancel();
    };
  }, [rec]);
  return (
    <div className="flex items-center gap-2" role="group" aria-label="Recording a voice message">
      <button
        type="button"
        className="ct-send !bg-transparent !text-danger"
        onClick={() => {
          done.current = true;
          rec.cancel();
          onCancel();
        }}
        aria-label="Delete the recording"
      >
        <Trash2 size={22} />
      </button>
      <div className="ct-rec">
        <span className="ct-red" aria-hidden />
        <b className="tnum w-[38px] text-[16px]">{mmss(secs)}</b>
        <span className="ct-bars" aria-hidden>
          {bars.map((v, i) => (
            <i key={i} style={{ transform: `scaleY(${v / 99})` }} />
          ))}
        </span>
      </div>
      <button type="button" className="ct-send" onClick={() => void send.current()} aria-label="Send the voice message">
        <SendHorizontal size={21} />
      </button>
    </div>
  );
}
