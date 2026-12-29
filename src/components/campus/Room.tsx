"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft, Pencil, Shirt } from "lucide-react";
import { Avatar, Sheet, cx } from "@/components/ui";
import { saveProfile } from "@/lib/repo";
import type { ViewSession } from "@/lib/college";
import type { Profile } from "@/lib/types";
import { H_ROOM, HAIR, HOODIES, SKIN, lookFrom, personArt, roomArt } from "./art";
import { Art, Bust, SceneBar, useMinute } from "./Scene";
import { StickerBook } from "./Stickers";

const HAIR_NAME = ["Short", "Curly", "Long", "Bun", "Cap"];

/** Your room, with your own ID card hanging in it. */
export function RoomHead({ profile, line, since, onPhoto, onEdit }: { profile: Profile; line: string; since: string; onPhoto: () => void; onEdit: () => void }) {
  const t = Math.floor(useMinute() / 10) * 10;
  const art = useMemo(() => roomArt(t), [t]);
  const back = (
    <Link href="/" className="cp-round" aria-label="Back to Today">
      <ChevronLeft size={23} />
    </Link>
  );
  return (
    <>
      <SceneBar path="/settings" title={profile.name || "Profile"} right={back} after={260} />
      <header className="cp-scene" style={{ background: "var(--sc-room)", minHeight: "calc(var(--sat) + 420px)" }}>
        <Art html={art} h={H_ROOM} />
        <div className="relative flex items-center justify-between px-4 pt-[calc(var(--sat)+0.6rem)]">
          {back}
          <button type="button" onClick={onEdit} className="cp-round" aria-label="Edit your details">
            <Pencil size={18} strokeWidth={2.2} />
          </button>
        </div>
        <div className="cp-id mt-4 mb-[86px]">
          <button type="button" onClick={onPhoto} aria-label="Profile picture" className="mx-auto block rounded-full active:scale-95">
            <Avatar name={profile.name} avatar={profile.avatar} size={92} />
          </button>
          <h1 className="mt-2.5 line-clamp-2 text-[22px] leading-tight font-bold tracking-[-0.03em] [overflow-wrap:anywhere]">{profile.name || "Your name"}</h1>
          {line && <p className="mt-0.5 text-[15px] font-medium">{line}</p>}
          <button type="button" onClick={onEdit} className={cx("mt-2 text-[15px] font-bold tnum", !profile.roll && "text-[#c04a08]")}>
            {profile.roll || "Add roll number"}
          </button>
          <p className="mt-1 text-[13px] text-[#5d636b]">On DockIn since {since}</p>
        </div>
      </header>
    </>
  );
}

/** Your little self, everywhere it walks, sits and rides in the app. */
export function LookCard({ profile, sessions, today, since }: { profile: Profile; sessions: ViewSession[]; today: string; since: string }) {
  const [open, setOpen] = useState(false);
  const cur = { hair: profile.look?.hair ?? 0, skin: profile.look?.skin ?? 1, shirt: profile.look?.shirt ?? 0 };
  const look = lookFrom(cur);
  const set = (p: Partial<typeof cur>) => void saveProfile({ look: { ...cur, ...p } });
  return (
    <section className="space-y-5">
      {profile.bio && <p className="text-[15.5px] leading-snug">{profile.bio}</p>}
      <button type="button" onClick={() => setOpen(true)} className="flex w-full items-center gap-4 rounded-3xl bg-card py-3 pr-5 pl-4 text-left active:scale-[0.99]">
        <Bust look={look} size={58} />
        <span className="min-w-0 flex-1">
          <span className="block text-[16.5px] font-bold">Your character</span>
          <span className="block text-[14px] text-muted">You, on the Classes page</span>
        </span>
        <Shirt size={21} className="text-muted" />
      </button>
      <StickerBook sessions={sessions} today={today} since={since} />
      <Sheet open={open} onClose={() => setOpen(false)} title="Your character">
        <div className="mx-auto grid h-[210px] w-full place-items-end justify-center rounded-[28px] bg-safe-soft pb-4">
          <svg viewBox="-34 -104 68 110" className="h-[180px]" aria-hidden dangerouslySetInnerHTML={{ __html: personArt(look, "wave") }} />
        </div>
        <Choice label="Hair">
          {HAIR.map((h, i) => (
            <button key={h} type="button" role="radio" aria-checked={cur.hair === i} aria-label={HAIR_NAME[i]} onClick={() => set({ hair: i })} className={cx("rounded-full p-[3px]", cur.hair === i && "shadow-[0_0_0_3px_var(--text)]")}>
              <Bust look={{ ...look, hair: h }} size={48} />
            </button>
          ))}
        </Choice>
        <Choice label="Skin">
          {SKIN.map((c, i) => (
            <Dot key={c} c={c} on={cur.skin === i} name={`Skin ${i + 1}`} onTap={() => set({ skin: i })} />
          ))}
        </Choice>
        <Choice label="Hoodie">
          {HOODIES.map((c, i) => (
            <Dot key={c} c={c} on={cur.shirt === i} name={`Hoodie ${i + 1}`} onTap={() => set({ shirt: i })} />
          ))}
        </Choice>
        <button type="button" onClick={() => setOpen(false)} className="btn-leather mt-5 mb-2 h-12 w-full rounded-full text-[16px]">
          Done
        </button>
      </Sheet>
    </section>
  );
}

function Choice({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mt-4">
      <p className="mb-2 text-[14px] font-semibold text-muted">{label}</p>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2.5">
        {children}
      </div>
    </div>
  );
}

function Dot({ c, on, name, onTap }: { c: string; on: boolean; name: string; onTap: () => void }) {
  return <button type="button" role="radio" aria-checked={on} aria-label={name} onClick={onTap} className={cx("size-11 rounded-full border-[3px] border-bg", on && "shadow-[0_0_0_3px_var(--text)]")} style={{ background: c }} />;
}
