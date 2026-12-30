"use client";

import { Check, Clock, Paperclip, Plus, SendHorizontal, X } from "lucide-react";
import type { Dispatch, RefObject, SetStateAction } from "react";
import { gist } from "@/components/chat/words";
import { Avatar, cx } from "@/components/ui";
import { CHAT_FILE_TYPES, type ChatMessage, type ChatPerson } from "@/lib/chat";

interface ComposerProps {
  docInput: RefObject<HTMLInputElement | null>;
  editing: ChatMessage | null;
  field: RefObject<HTMLTextAreaElement | null>;
  me: string | null;
  mentionList: [string, ChatPerson][];
  people: Map<string, ChatPerson>;
  replyTo: ChatMessage | null;
  send: () => Promise<void>;
  sendDoc: (f: File | undefined) => Promise<void>;
  setAdding: Dispatch<SetStateAction<boolean>>;
  setEditing: Dispatch<SetStateAction<ChatMessage | null>>;
  setReplyTo: Dispatch<SetStateAction<ChatMessage | null>>;
  setText: Dispatch<SetStateAction<string>>;
  text: string;
  typed: (v: string) => void;
  uploading: boolean;
}

export function Composer({ docInput, editing, field, me, mentionList, people, replyTo, send, sendDoc, setAdding, setEditing, setReplyTo, setText, text, typed, uploading }: ComposerProps) {
  return (
    <footer className="chat-head px-2.5 pt-2 pb-[calc(max(0.5rem,var(--sab))+0.4rem)]">
      {mentionList.length > 0 && (
        <ul className="mb-1.5 overflow-hidden rounded-2xl bg-[var(--chat-input)] ring-1 ring-black/10">
          {mentionList.map(([id, p]) => (
            <li key={id}>
              <button
                onClick={() => {
                  const first = p.name.split(" ")[0];
                  setText(text.replace(/@([\p{L}]*)$/u, `@${first} `));
                  field.current?.focus();
                }}
                className="flex w-full items-center gap-2.5 px-3 py-2 text-left active:bg-black/5"
              >
                <Avatar name={p.name} avatar={p.avatar} size={30} />
                <span className="truncate text-[14.5px] font-semibold">{p.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {(replyTo || editing) && (
        <div className="mb-1.5 flex items-center gap-2.5 rounded-2xl bg-[var(--chat-input)] px-3 py-2 ring-1 ring-black/5">
          <span className="h-9 w-[3px] shrink-0 rounded-full bg-[var(--chat-accent)]" />
          <span className="min-w-0 flex-1">
            <span className="chat-accent block text-[12.5px] font-extrabold">
              {editing ? "Edit message" : replyTo!.author === me ? "Replying to yourself" : `Replying to ${people.get(replyTo!.author)?.name ?? "Someone"}`}
            </span>
            <span className="block truncate text-[13px] text-muted">{gist((editing ?? replyTo)!)}</span>
          </span>
          <button
            onClick={() => {
              setReplyTo(null);
              if (editing) {
                setEditing(null);
                setText("");
              }
            }}
            aria-label="Cancel"
            className="grid size-8 place-items-center rounded-full text-muted"
          >
            <X size={17} />
          </button>
        </div>
      )}
      <input
        ref={docInput}
        type="file"
        accept={CHAT_FILE_TYPES}
        className="hidden"
        onChange={(e) => {
          void sendDoc(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <div className="flex items-end gap-1.5">
        <div className="chat-input flex min-h-11 flex-1 items-end rounded-[22px] ring-1 ring-black/10">
          <button
            onClick={() => setAdding(true)}
            aria-label="Add a task, poll or document"
            disabled={uploading}
            className="chat-accent grid size-11 shrink-0 place-items-center rounded-full active:scale-90 disabled:opacity-60"
          >
            {uploading ? <Clock size={19} className="animate-pulse" /> : <Plus size={23} strokeWidth={2.4} />}
          </button>
          <textarea
            ref={field}
            rows={1}
            value={text}
            onChange={(e) => typed(e.target.value)}
            placeholder={uploading ? "Sending the file…" : "Message"}
            aria-label="Message"
            className="max-h-32 min-h-11 flex-1 resize-none bg-transparent py-[11px] pr-2 text-[16px] leading-snug outline-none placeholder:text-muted"
          />
          {!text.trim() && (
            <button onClick={() => docInput.current?.click()} aria-label="Send a document" className="grid size-11 shrink-0 place-items-center rounded-full text-muted active:scale-90">
              <Paperclip size={20} />
            </button>
          )}
        </div>
        <button
          onClick={() => void send()}
          disabled={!text.trim()}
          aria-label={editing ? "Save" : "Send"}
          className={cx(
            "chat-accent-bg grid size-11 shrink-0 place-items-center rounded-full shadow-sm transition-transform active:scale-90 disabled:opacity-40",
            text.trim() && "anim-pop",
          )}
        >
          {editing ? <Check size={21} strokeWidth={2.6} /> : <SendHorizontal size={20} />}
        </button>
      </div>
    </footer>
  );
}
