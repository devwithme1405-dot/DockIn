"use client";

import type { ToastApi } from "@/components/ui";
import { Copy, CornerUpLeft, Eye, EyeOff, Flag, Forward, Pencil, Star, Trash2 } from "lucide-react";
import type { Dispatch, RefObject, SetStateAction } from "react";
import { REACTIONS } from "@/components/chat/limits";
import { SheetRow } from "@/components/chat/SheetRow";
import { Sheet } from "@/components/ui";
import { hideMessage, reactMessage, type ChatMessage, type ChatPerson, unsendMessage } from "@/lib/chat";
import { db } from "@/lib/db";

interface MessageMenuProps {
  canEdit: boolean;
  field: RefObject<HTMLTextAreaElement | null>;
  holding: ChatMessage | null;
  isGroup: boolean;
  me: string | null;
  people: Map<string, ChatPerson>;
  seenBy: Map<string, number>;
  setEditing: Dispatch<SetStateAction<ChatMessage | null>>;
  setForwarding: Dispatch<SetStateAction<ChatMessage | null>>;
  setHolding: Dispatch<SetStateAction<ChatMessage | null>>;
  setReplyTo: Dispatch<SetStateAction<ChatMessage | null>>;
  setReporting: Dispatch<SetStateAction<ChatMessage | null>>;
  setText: Dispatch<SetStateAction<string>>;
  starSet: Set<string>;
  thread: string;
  toast: ToastApi;
}

export function MessageMenu({ canEdit, field, holding, isGroup, me, people, seenBy, setEditing, setForwarding, setHolding, setReplyTo, setReporting, setText, starSet, thread, toast }: MessageMenuProps) {
  return (
    <Sheet open={!!holding} onClose={() => setHolding(null)} title="Message">
      {holding && isGroup && holding.author === me && !holding.deleted && (
        <div className="mb-3 rounded-2xl bg-surface-2 px-3.5 py-3">
          <p className="flex items-center gap-1.5 text-[12.5px] font-extrabold tracking-wide text-muted uppercase">
            <Eye size={14} /> Seen by
          </p>
          <p className="mt-1 text-[14px]">
            {(() => {
              const who = [...seenBy].filter(([, at]) => at >= holding.createdAt).map(([id]) => people.get(id)?.name?.split(" ")[0] ?? "Someone");
              return who.length ? who.join(", ") : "Nobody yet";
            })()}
          </p>
        </div>
      )}
      {holding && !holding.deleted && (
        <div className="flex justify-between gap-1 pb-3">
          {REACTIONS.map((e) => (
            <button
              key={e}
              onClick={() => {
                void reactMessage(holding.id, e);
                setHolding(null);
              }}
              className="grid size-12 place-items-center rounded-full bg-surface-2 text-[24px] active:scale-90"
              aria-label={`React ${e}`}
            >
              {e}
            </button>
          ))}
        </div>
      )}
      <div className="overflow-hidden rounded-2xl bg-surface-2">
        {holding && !holding.deleted && (
          <SheetRow icon={CornerUpLeft} label="Reply" onClick={() => { setReplyTo(holding); setHolding(null); field.current?.focus(); }} />
        )}
        {holding?.kind === "text" && !holding.deleted && (
          <SheetRow
            icon={Copy}
            label="Copy"
            onClick={() => {
              void navigator.clipboard?.writeText(holding.body).catch(() => {});
              setHolding(null);
              toast.show("Copied");
            }}
          />
        )}
        {holding && !holding.deleted && (
          <SheetRow icon={Forward} label="Forward" onClick={() => { setForwarding(holding); setHolding(null); }} />
        )}
        {holding && !holding.deleted && (
          <SheetRow
            icon={Star}
            label={starSet.has(holding.id) ? "Unstar" : "Star"}
            onClick={() => {
              const id = holding.id;
              setHolding(null);
              if (starSet.has(id)) void db.starred.delete(id);
              else void db.starred.put({ id, thread, at: Date.now() });
              toast.show(starSet.has(id) ? "Removed from Starred" : "Starred");
            }}
          />
        )}
        {holding && canEdit && (
          <SheetRow
            icon={Pencil}
            label="Edit"
            onClick={() => {
              setEditing(holding);
              setReplyTo(null);
              setText(holding.body);
              setHolding(null);
              window.setTimeout(() => field.current?.focus(), 50);
            }}
          />
        )}
        {holding && holding.author !== me && !holding.deleted && (
          <SheetRow icon={Flag} danger label="Report" onClick={() => { setReporting(holding); setHolding(null); }} />
        )}
        {holding && (
          <SheetRow icon={EyeOff} label="Delete for me" onClick={() => { void hideMessage(holding.id); setHolding(null); }} />
        )}
        {holding?.author === me && !holding.deleted && (
          <SheetRow icon={Trash2} danger label="Delete for everyone" onClick={() => { void unsendMessage(holding.id); setHolding(null); }} />
        )}
      </div>
    </Sheet>
  );
}
