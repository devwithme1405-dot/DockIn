"use client";

import type { Tool } from "@/components/campus/snap/looks";
import { BookImage, Clock3, Download, Infinity as Forever, Loader2, Pencil, SendHorizontal, Sticker, Type, X } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import { SECS } from "@/components/campus/snap/looks";
import { FILTERS } from "@/lib/campus/camera";
import { COLORS, type TextLook } from "@/lib/campus/snapArt";

interface EditToolsProps {
  busy: boolean;
  filter: string;
  onBack: () => void;
  plus: boolean;
  save: () => Promise<void>;
  secs: number;
  send: (people: string[], story: boolean) => Promise<void>;
  setFilter: Dispatch<SetStateAction<string>>;
  setSecs: Dispatch<SetStateAction<number>>;
  setText: Dispatch<SetStateAction<{ id: number | null; words: string; look: TextLook; color: string; }>>;
  setTool: Dispatch<SetStateAction<Tool>>;
  thumb: string;
  to: string | undefined;
}

export function EditTools({ busy, filter, onBack, plus, save, secs, send, setFilter, setSecs, setText, setTool, thumb, to }: EditToolsProps) {
  return (
    <>
      <div className="sp-top">
        <button type="button" className="sp-key" onClick={onBack} aria-label="Take it again">
          <X size={24} />
        </button>
      </div>
      <div className="sp-side">
        <button
          type="button"
          className="sp-key"
          onClick={() => {
            setText({ id: null, words: "", look: "big", color: COLORS[0] });
            setTool("text");
          }}
          aria-label="Write on the photo"
        >
          <Type size={22} />
        </button>
        <button type="button" className="sp-key" onClick={() => setTool("draw")} aria-label="Draw">
          <Pencil size={21} />
        </button>
        <button type="button" className="sp-key" onClick={() => setTool("stickers")} aria-label="Stickers">
          <Sticker size={22} />
        </button>
        <button type="button" className="sp-key relative" onClick={() => setSecs(SECS[(SECS.indexOf(secs) + 1) % SECS.length])} aria-label={secs ? `Shown for ${secs} seconds` : "Shown until they close it"}>
          <Clock3 size={21} />
          <b className="absolute -right-1 -bottom-1 grid h-5 min-w-5 place-items-center rounded-full bg-white px-1 text-[12px] text-[#15171c]">{secs || <Forever size={13} strokeWidth={3} />}</b>
        </button>
        <button type="button" className="sp-key" onClick={() => void save()} aria-label="Save to my photos">
          <Download size={21} />
        </button>
      </div>
      <div className="sp-under">
        <ul className="sp-filters" aria-label="Filters">
          {FILTERS.map((x) => (
            <li key={x.id}>
              <button type="button" aria-pressed={x.id === filter} onClick={() => setFilter(x.id)}>
                <span
                  style={{
                    backgroundImage: `url(${thumb})`,
                    filter: x.css || undefined,
                  }}
                />
                {x.name}
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex items-center gap-2.5 px-4">
          {plus && (
            <button type="button" className="sp-story" disabled={busy} onClick={() => void send([], true)}>
              <BookImage size={20} /> My story
            </button>
          )}
          <button type="button" className="sp-send flex-1" disabled={busy} onClick={() => (to ? void send([to], false) : setTool("send"))}>
            {busy ? <Loader2 size={20} className="animate-spin" /> : <SendHorizontal size={20} />} {to ? "Send" : "Send to"}
          </button>
        </div>
      </div>
    </>
  );
}
