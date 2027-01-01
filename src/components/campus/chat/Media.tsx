"use client";

import { useMemo } from "react";
import { FileCard } from "@/components/chat/FileCard";
import { PhotoNote } from "@/components/chat/PhotoNote";
import { VoiceNote } from "@/components/chat/VoiceNote";
import { dayLabel } from "@/components/chat/words";
import { type ChatFile, type ChatMessage, type ChatPerson, isPhoto, isVoice } from "@/lib/chat";

/** Everything that was sent in a chat and is not words: photos as a wall, documents and voice messages as a list. Newest first. */
export function Media({ msgs, me, people }: { msgs: ChatMessage[]; me: string | null; people: Map<string, ChatPerson> }) {
  const [photos, rest] = useMemo(() => {
    const all = msgs.filter((m) => m.kind === "file" && !m.deleted && m.data?.path).reverse();
    return [all.filter(isPhoto), all.filter((m) => !isPhoto(m))];
  }, [msgs]);
  const who = (m: ChatMessage) => (m.author === me ? "You" : (people.get(m.author)?.name ?? "Someone"));
  return (
    <div className="ct-media">
      {photos.length > 0 && (
        <section>
          <h3>Photos</h3>
          <div className="ct-wall">
            {photos.map((m) => (
              <PhotoNote key={m.id} f={m.data as ChatFile} sending={!!m.pending} from={who(m)} />
            ))}
          </div>
        </section>
      )}
      {rest.length > 0 && (
        <section>
          <h3>Documents and voice messages</h3>
          <ul>
            {rest.map((m) => (
              <li key={m.id}>
                {isVoice(m) ? <VoiceNote id={m.id} f={m.data as ChatFile} /> : <FileCard f={m.data as ChatFile} />}
                <small>
                  {who(m)}, {dayLabel(m.createdAt)}
                </small>
              </li>
            ))}
          </ul>
        </section>
      )}
      {!photos.length && !rest.length && <p>Photos, documents and voice messages from this chat will be here.</p>}
    </div>
  );
}
