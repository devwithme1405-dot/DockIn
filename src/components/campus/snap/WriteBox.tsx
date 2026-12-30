"use client";

import type { Dispatch, SetStateAction } from "react";
import { LOOKS } from "@/components/campus/snap/looks";
import { Colors } from "@/components/campus/snap/sheets";
import { cx } from "@/components/ui";
import { onColor, type TextLook } from "@/lib/campus/snapArt";

interface WriteBoxProps {
  keepText: () => void;
  setText: Dispatch<SetStateAction<{ id: number | null; words: string; look: TextLook; color: string; }>>;
  text: { id: number | null; words: string; look: TextLook; color: string; };
}

export function WriteBox({ keepText, setText, text }: WriteBoxProps) {
  return (
    <form
      className="sp-write"
      onSubmit={(e) => {
        e.preventDefault();
        keepText();
      }}
    >
      <div className="sp-top !static">
        <div className="flex gap-1.5 rounded-full bg-white/15 p-1" role="radiogroup" aria-label="Style">
          {LOOKS.map((l) => (
            <button key={l} type="button" role="radio" aria-checked={text.look === l} onClick={() => setText({ ...text, look: l })} className={cx("h-10 rounded-full px-4 text-[14.5px] font-bold", text.look === l && "bg-white text-[#15171c]")}>
              {l === "big" ? "Big" : l === "label" ? "Label" : "Strip"}
            </button>
          ))}
        </div>
        <span className="flex-1" />
        <button type="submit" className="sp-done">
          Done
        </button>
      </div>
      <textarea
        autoFocus
        rows={3}
        value={text.words}
        maxLength={160}
        onChange={(e) => setText({ ...text, words: e.target.value })}
        placeholder="Type something"
        aria-label="Words on the photo"
        style={{
          color: text.look === "label" ? onColor(text.color) : text.look === "bar" ? "#fff" : text.color,
          background: text.look === "label" ? text.color : text.look === "bar" ? "rgb(0 0 0 / .5)" : undefined,
        }}
      />
      {text.look !== "bar" ? <Colors value={text.color} onPick={(c) => setText({ ...text, color: c })} className="pb-[max(16px,var(--sab))]" /> : <span className="h-14" />}
    </form>
  );
}
