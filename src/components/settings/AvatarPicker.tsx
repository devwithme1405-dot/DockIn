"use client";

import { useRef, useState } from "react";
import { Check } from "lucide-react";
import { cropPhoto } from "@/components/PhotoCropper";
import { Avatar, cx } from "@/components/ui";
import { AVATAR_EMOJIS, formatAvatar, gradientOf, PALETTES, parseAvatar } from "@/lib/avatars";

/** Pick a colour, then either keep your initial or choose an emoji. */
export function AvatarPicker({
  name,
  avatar,
  onPick,
  canUpload,
  onPhoto,
  onRemovePhoto,
}: {
  name: string;
  avatar?: string;
  onPick: (next: { emoji: string | null; palette: number }) => void;
  canUpload: boolean;
  onPhoto: (file: File) => Promise<void>;
  onRemovePhoto: () => void;
}) {
  const photoInput = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [photoErr, setPhotoErr] = useState<string | null>(null);
  const hasPhoto = avatar?.startsWith("p:") ?? false;
  const look = parseAvatar(avatar, name);
  const [palette, setPalette] = useState(look.palette);
  const [emoji, setEmoji] = useState<string | null>(look.emoji);

  function choose(next: { emoji?: string | null; palette?: number }) {
    const e = next.emoji === undefined ? emoji : next.emoji;
    const p = next.palette === undefined ? palette : next.palette;
    setEmoji(e);
    setPalette(p);
    onPick({ emoji: e, palette: p });
  }

  return (
    <div>
      <div className="flex flex-col items-center pb-5">
        <Avatar name={name} avatar={hasPhoto ? avatar : formatAvatar({ kind: emoji ? "emoji" : "initial", emoji, palette })} size={96} />
        {canUpload ? (
          <div className="mt-3 flex gap-2">
            <input
              ref={photoInput}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const picked = e.target.files?.[0];
                e.target.value = "";
                if (!picked) return;
                const f = await cropPhoto(picked);
                if (!f) return;
                setUploading(true);
                setPhotoErr(null);
                try {
                  await onPhoto(f);
                } catch (err) {
                  setPhotoErr(err instanceof Error ? err.message : "Could not upload the photo.");
                }
                setUploading(false);
              }}
            />
            <button
              onClick={() => photoInput.current?.click()}
              disabled={uploading}
              className="btn-leather h-10 rounded-full px-4 text-[14px] disabled:opacity-60"
            >
              {uploading ? "Uploading…" : hasPhoto ? "Change photo" : "Upload photo"}
            </button>
            {hasPhoto && (
              <button onClick={onRemovePhoto} className="btn-paper h-10 rounded-full px-4 text-[14px] font-bold">
                Remove
              </button>
            )}
          </div>
        ) : (
          <p className="mt-2 text-[12.5px] text-muted">Sign in to add a photo.</p>
        )}
        {photoErr && <p className="mt-2 text-[12.5px] text-danger">{photoErr}</p>}
      </div>

      <p className="mb-2 text-[13px] font-medium text-muted">Colour</p>
      <div className="flex flex-wrap gap-2.5">
        {PALETTES.map((_, i) => (
          <button
            key={i}
            onClick={() => choose({ palette: i })}
            aria-label={`Colour ${i + 1}`}
            aria-pressed={palette === i}
            className={cx(
              "grid size-10 place-items-center rounded-full text-white transition",
              palette === i && "ring-2 ring-text ring-offset-2 ring-offset-surface",
            )}
            style={{ background: gradientOf(i) }}
          >
            {palette === i && <Check size={16} />}
          </button>
        ))}
      </div>

      <p className="mt-5 mb-2 text-[13px] font-medium text-muted">Picture</p>
      <div className="grid grid-cols-6 gap-2">
        <button
          onClick={() => choose({ emoji: null })}
          aria-label="Use your initial"
          aria-pressed={emoji === null}
          className={cx(
            "grid h-11 place-items-center rounded-xl text-[15px] font-semibold transition",
            emoji === null ? "bg-text text-bg" : "bg-surface-2 text-text",
          )}
        >
          {(name.trim()[0] ?? "?").toUpperCase()}
        </button>
        {AVATAR_EMOJIS.map((e) => (
          <button
            key={e}
            onClick={() => choose({ emoji: e })}
            aria-label={`Use ${e}`}
            aria-pressed={emoji === e}
            className={cx(
              "grid h-11 place-items-center rounded-xl text-[20px] transition",
              emoji === e ? "bg-text" : "bg-surface-2",
            )}
          >
            {e}
          </button>
        ))}
      </div>
    </div>
  );
}
