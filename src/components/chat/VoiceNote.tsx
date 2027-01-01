"use client";

import { useState } from "react";
import { Loader2, Mic, Pause, Play } from "lucide-react";
import { useToast } from "@/components/ui";
import { type ChatFile, downloadChatFile } from "@/lib/chat";
import { faster, pause, play, seek, usePlaying } from "./player";

export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** A voice message: play, how loud it is along the way, and how long. Tap the bars to jump. */
export function VoiceNote({ id, f }: { id: string; f: ChatFile }) {
  const toast = useToast();
  const p = usePlaying(id);
  const [busy, setBusy] = useState(false);
  const secs = f.secs || 1;
  const wave = f.wave?.length ? f.wave.slice(0, 60) : Array.from({ length: 44 }, () => 18);
  const done = p.id ? Math.min(1, p.at / secs) : 0;
  async function start(from = p.at) {
    setBusy(true);
    try {
      await play(id, await downloadChatFile(f), from);
    } catch (e) {
      toast.show(e instanceof Error ? e.message : "Could not play it.");
    }
    setBusy(false);
  }
  return (
    <span className="cv-note">
      <button type="button" className="cv-play" onClick={() => (p.on ? pause() : void start())} aria-label={p.on ? "Pause" : "Play voice message"}>
        {busy ? <Loader2 size={20} className="animate-spin" /> : p.on ? <Pause size={20} fill="currentColor" strokeWidth={0} /> : <Play size={20} fill="currentColor" strokeWidth={0} className="ml-0.5" />}
      </button>
      <span className="min-w-0 flex-1">
        <button
          type="button"
          className="cv-wave"
          aria-label="Jump to"
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const to = Math.max(0, Math.min(0.98, (e.clientX - r.left) / r.width)) * secs;
            if (p.id) seek(to);
            else void start(to);
          }}
        >
          {wave.map((v, i) => (
            <i key={i} style={{ height: `${Math.max(12, Math.min(100, v))}%` }} className={i / wave.length < done ? "on" : undefined} />
          ))}
        </button>
        <span className="cv-time">
          <Mic size={12} strokeWidth={2.4} aria-hidden /> {mmss(p.id ? p.at : secs)}
        </span>
      </span>
      {p.id && (
        <button type="button" className="cv-speed" onClick={faster} aria-label="Speed">
          {p.speed}x
        </button>
      )}
    </span>
  );
}
