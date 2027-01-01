"use client";

import { type RefObject, useRef, useState } from "react";
import { BarChart3, Camera, Check, Clock, FileText, Image as Picture, ListChecks, Mic, Plus, SendHorizontal, X } from "lucide-react";
import { gist } from "@/components/chat/words";
import { Avatar, Sheet, useToast } from "@/components/ui";
import { CHAT_FILE_TYPES, type ChatMessage, type ChatPerson, type Recording, record, type Voice } from "@/lib/chat";
import { Recorder } from "./Recorder";

interface Props {
  field: RefObject<HTMLTextAreaElement | null>;
  docInput: RefObject<HTMLInputElement | null>;
  text: string;
  typed: (v: string) => void;
  send: () => void;
  sendVoice: (v: Voice) => void;
  pickPhotos: (f: File[]) => void;
  pickDoc: (f: File | undefined) => void;
  onTask: () => void;
  onPoll: () => void;
  /** Whether this phone can record (an older DockIn app cannot). */
  voice: boolean;
  uploading: boolean;
  quote: ChatMessage | null;
  editing: boolean;
  quoteName: string;
  dropQuote: () => void;
  mentions: [string, ChatPerson][];
  mention: (name: string) => void;
}

/** Where you write: words, a photo, your voice; everything else is behind the plus. */
export function CampusComposer({ field, docInput, ...p }: Props) {
  const toast = useToast();
  const photos = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const [tray, setTray] = useState(false);
  const [rec, setRec] = useState<Recording | null>(null);
  const words = !!p.text.trim();
  const from = (what: "Photos" | "Camera" | "Document" | "Task" | "Poll") => {
    setTray(false);
    if (what === "Photos") photos.current?.click();
    else if (what === "Camera") camera.current?.click();
    else if (what === "Document") docInput.current?.click();
    else if (what === "Task") p.onTask();
    else p.onPoll();
  };
  async function speak() {
    try {
      setRec(await record());
      navigator.vibrate?.(15);
    } catch (e) {
      toast.show(e instanceof Error ? e.message : "Could not use the microphone.");
    }
  }
  const files = (input: HTMLInputElement) => {
    const list = [...(input.files ?? [])];
    input.value = "";
    if (list.length) p.pickPhotos(list);
  };
  return (
    <footer className="ct-foot">
      <input ref={photos} type="file" accept="image/*" multiple hidden onChange={(e) => files(e.currentTarget)} />
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => files(e.currentTarget)} />
      <input
        ref={docInput}
        type="file"
        accept={CHAT_FILE_TYPES}
        hidden
        onChange={(e) => {
          p.pickDoc(e.currentTarget.files?.[0]);
          e.currentTarget.value = "";
        }}
      />
      {p.mentions.length > 0 && (
        <ul className="ct-mentions">
          {p.mentions.map(([id, who]) => (
            <li key={id}>
              <button type="button" onClick={() => p.mention(who.name.split(" ")[0])}>
                <Avatar name={who.name} avatar={who.avatar} size={32} />
                <span className="truncate">{who.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {rec ? (
        <Recorder
          rec={rec}
          onCancel={() => setRec(null)}
          onSend={(v) => {
            setRec(null);
            if (v) p.sendVoice(v);
            else toast.show("That was too short. Tap the mic, speak, then send.");
          }}
        />
      ) : (
        <div className="flex items-end gap-2">
          <div className="ct-box">
            {p.quote && (
              <div className="ct-quote">
                <span className="min-w-0 flex-1">
                  <b>{p.editing ? "Edit message" : p.quoteName}</b>
                  <span>{gist(p.quote)}</span>
                </span>
                <button type="button" onClick={p.dropQuote} aria-label="Cancel">
                  <X size={17} strokeWidth={2.4} />
                </button>
              </div>
            )}
            <div className="flex items-end">
              <button type="button" className="ct-in text-[var(--chat-accent)]" onClick={() => setTray(true)} disabled={p.uploading} aria-label="Add a photo, document, task or poll">
                {p.uploading ? <Clock size={20} className="animate-pulse" /> : <Plus size={24} strokeWidth={2.3} />}
              </button>
              <textarea
                ref={field}
                rows={1}
                value={p.text}
                onChange={(e) => p.typed(e.target.value)}
                onPaste={(e) => {
                  const pics = [...e.clipboardData.files].filter((f) => f.type.startsWith("image/"));
                  if (!pics.length) return;
                  e.preventDefault();
                  p.pickPhotos(pics);
                }}
                onKeyDown={(e) => {
                  // On a laptop Enter sends, and Shift and Enter is a new line.
                  if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing || !window.matchMedia("(pointer: fine)").matches) return;
                  e.preventDefault();
                  if (words) p.send();
                }}
                placeholder={p.uploading ? "Sending the file" : "Message"}
                aria-label="Message"
              />
              {!words && !p.editing && (
                <button type="button" className="ct-in text-muted" onClick={() => photos.current?.click()} aria-label="Send photos">
                  <Picture size={22} />
                </button>
              )}
            </div>
          </div>
          {words || p.editing || !p.voice ? (
            <button
              type="button"
              className="ct-send"
              // The keyboard stays open: the box does not lose its place to this button.
              onPointerDown={(e) => e.preventDefault()}
              onClick={p.send}
              disabled={!words}
              aria-label={p.editing ? "Save" : "Send"}
            >
              {p.editing ? <Check size={22} strokeWidth={2.6} /> : <SendHorizontal size={21} />}
            </button>
          ) : (
            <button type="button" className="ct-send" onClick={() => void speak()} aria-label="Record a voice message">
              <Mic size={22} />
            </button>
          )}
        </div>
      )}
      <Sheet open={tray} onClose={() => setTray(false)} title="Send">
        <div className="ct-tray">
          {(
            [
              ["Photos", Picture, "--mess"],
              ["Camera", Camera, "--accent"],
              ["Document", FileText, "--run"],
              ["Task", ListChecks, "--safe"],
              ["Poll", BarChart3, "--rose"],
            ] as const
          ).map(([label, Icon, colour]) => (
            <button key={label} type="button" onClick={() => from(label)}>
              <span style={{ background: `var(${colour}-soft)`, color: `var(${colour})` }}>
                <Icon size={25} strokeWidth={2.1} />
              </span>
              {label}
            </button>
          ))}
        </div>
      </Sheet>
    </footer>
  );
}
