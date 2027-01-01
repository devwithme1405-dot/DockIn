"use client";

import { useEffect, useState } from "react";
import { Loader2, SendHorizontal, X } from "lucide-react";
import { createPortal } from "react-dom";
import { cx, useToast } from "@/components/ui";
import { useBackClose } from "@/lib/backClose";
import { type Photo, readPhoto } from "@/lib/chat";
import { useBlobUrl } from "@/lib/useBlobUrl";

export const MAX_PHOTOS = 10;

/** One more look before photos go, with room for a few words. */
export function SendPhotos({ files, to, onSend, onClose }: { files: File[]; to: string; onSend: (p: Photo[], words: string) => void; onClose: () => void }) {
  useBackClose(true, onClose);
  const toast = useToast();
  const [list, setList] = useState<Photo[] | null>(null);
  const [at, setAt] = useState(0);
  const [words, setWords] = useState("");
  useEffect(() => {
    let gone = false;
    void (async () => {
      const out: Photo[] = [];
      let bad = 0;
      // One after another: ten camera photos at once are too much for a small phone.
      for (const f of files.slice(0, MAX_PHOTOS)) {
        try {
          out.push(await readPhoto(f));
        } catch {
          bad++;
        }
        if (gone) return;
      }
      if (files.length > MAX_PHOTOS) toast.show(`${MAX_PHOTOS} photos at a time. The first ${MAX_PHOTOS} are here.`);
      else if (bad) toast.show(bad === files.length ? "This phone could not open that photo." : `${bad} could not be opened.`);
      if (out.length) setList(out);
      else onClose();
    })();
    return () => {
      gone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the photos that were picked, read once
  }, [files]);
  const url = useBlobUrl(list?.[at]?.blob);
  return createPortal(
    <div className="cv-full" role="dialog" aria-modal="true" aria-label={`Send to ${to}`}>
      <header>
        <button type="button" onClick={onClose} aria-label="Close">
          <X size={24} />
        </button>
        <b>To {to}</b>
      </header>
      <div className="ct-look">
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element -- a picture on this phone
          <img src={url} alt="" />
        ) : (
          <Loader2 size={30} className="animate-spin" />
        )}
      </div>
      {list && list.length > 1 && (
        <ul className="ct-strip">
          {list.map((p, i) => (
            <li key={p.tiny + i}>
              <button type="button" className={cx(i === at && "on")} onClick={() => setAt(i)} aria-label={`Photo ${i + 1}`}>
                <Small blob={p.blob} />
              </button>
              {i === at && (
                <button
                  type="button"
                  className="ct-drop"
                  aria-label="Leave this one out"
                  onClick={() => {
                    setList(list.filter((_, n) => n !== i));
                    setAt(Math.max(0, Math.min(i, list.length - 2)));
                  }}
                >
                  <X size={13} strokeWidth={3} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <form
        className="ct-words"
        onSubmit={(e) => {
          e.preventDefault();
          if (list) onSend(list, words.trim());
        }}
      >
        <input value={words} onChange={(e) => setWords(e.target.value)} placeholder="Add a few words" aria-label="Caption" maxLength={1000} />
        <button type="submit" className="ct-send" disabled={!list} aria-label={list && list.length > 1 ? `Send ${list.length} photos` : "Send the photo"}>
          <SendHorizontal size={21} />
        </button>
      </form>
    </div>,
    document.body,
  );
}

function Small({ blob }: { blob: Blob }) {
  const url = useBlobUrl(blob);
  // eslint-disable-next-line @next/next/no-img-element -- a picture on this phone
  return url ? <img src={url} alt="" /> : null;
}
