"use client";

import type { BotMood } from "@/components/v3/botMood";
import { cx } from "@/components/ui";

/**
 * The outpass assistant: a clean white shell with one dark visor. The face says
 * what it is doing; it only moves while it listens or thinks.
 */
export function Bot({ mood = "idle", size = 48, className }: { mood?: BotMood; size?: number; className?: string }) {
  const happy = mood === "happy" || mood === "wave";
  const busy = mood === "listening" || mood === "thinking" || mood === "talking";
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} role="img" aria-label="DockBot" className={cx("cp-bot shrink-0", busy && "cp-bot-busy", className)}>
      <path d="M32 11V6" stroke="var(--bot-line)" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="32" cy="5" r="3.4" fill="#ff7a33" className="cp-bot-dot" />
      <rect x="3" y="27" width="7" height="15" rx="3.500" fill="var(--bot-line)" />
      <rect x="54" y="27" width="7" height="15" rx="3.500" fill="var(--bot-line)" />
      <rect x="7" y="11" width="50" height="45" rx="17" fill="var(--bot-shell)" stroke="var(--bot-line)" strokeWidth="2" />
      <path d="M24 13.200h16" stroke="#fff" strokeWidth="2.400" strokeLinecap="round" opacity=".9" />
      <rect x="13" y="20" width="38" height="25" rx="11.500" fill="#12302b" />
      <path d="M19 24.500c3-2 8-2.500 13-2.500" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".18" fill="none" />
      {happy ? (
        <path d="M20.500 33.500q3.500-5 7 0M36.500 33.500q3.500-5 7 0" stroke="#6ff0c0" strokeWidth="3.200" strokeLinecap="round" fill="none" />
      ) : (
        <g fill="#6ff0c0" className="cp-bot-eyes">
          <rect x="21" y="27.500" width="6" height="8.500" rx="3" />
          <rect x="37" y="27.500" width="6" height="8.500" rx="3" />
        </g>
      )}
      <path d={happy ? "M28 38.500q4 3.500 8 0" : "M28.5 39.2q3.5 2.4 7 0"} stroke="#6ff0c0" strokeWidth="2.200" strokeLinecap="round" fill="none" />
      <circle cx="32" cy="51" r="1.700" fill="#ff7a33" />
    </svg>
  );
}
