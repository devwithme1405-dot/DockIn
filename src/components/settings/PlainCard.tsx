"use client";

import { GraduationCap, IdCard, Pencil } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import { PhotoViewer } from "@/components/ChatInfo";
import type { SheetName } from "@/components/settings/choices";
import { DetailRow, ordinal } from "@/components/settings/rows";
import { Avatar } from "@/components/ui";
import { parseAvatar } from "@/lib/avatars";
import type { Profile } from "@/lib/types";

interface PlainCardProps {
  openDetails: () => void;
  profile: Profile;
  setSheet: Dispatch<SetStateAction<SheetName>>;
  setViewPhoto: Dispatch<SetStateAction<boolean>>;
  since: string;
  viewPhoto: boolean;
}

export function PlainCard({ openDetails, profile, setSheet, setViewPhoto, since, viewPhoto }: PlainCardProps) {
  return (
    <>
    {/* identity: the picture large, on a soft lavender wash */}
    <section className="relative -mx-5 px-5 pt-2 pb-3">
      <svg
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-24 w-full text-accent opacity-[0.16]"
        viewBox="0 0 400 100"
        preserveAspectRatio="none"
      >
        <path d="M0 70 C 90 40, 170 100, 260 62 S 380 30, 400 18 L400 100 L0 100 Z" fill="currentColor" />
      </svg>
      <div className="relative flex items-center gap-4">
        <button
          onClick={() => (parseAvatar(profile.avatar, profile.name).kind === "photo" ? setViewPhoto(true) : setSheet("avatar"))}
          aria-label={parseAvatar(profile.avatar, profile.name).kind === "photo" ? "View profile picture" : "Change profile picture"}
          className="pop-in relative shrink-0 rounded-full p-[5px] shadow-[0_6px_18px_rgba(110,50,15,0.28)] transition active:scale-95"
          style={{ background: "linear-gradient(145deg, var(--card), color-mix(in oklab, var(--accent) 22%, var(--card)))" }}
        >
          <Avatar name={profile.name} avatar={profile.avatar} size={96} />
        </button>
        {viewPhoto && (
          <PhotoViewer
            name={profile.name}
            avatar={profile.avatar}
            onClose={() => setViewPhoto(false)}
            onChange={() => {
              setViewPhoto(false);
              setSheet("avatar");
            }}
          />
        )}
        <div className="min-w-0 flex-1">
          <h1 className="font-display truncate text-[26px] leading-tight font-extrabold tracking-tight">
            {profile.name || "Your name"}
          </h1>
          {(profile.branch || profile.year) && (
            <p className="mt-1.5 inline-flex max-w-full items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-[13px] font-semibold text-accent">
              <GraduationCap size={15} className="shrink-0" />
              <span className="truncate">
                {[profile.branch, profile.year ? `(${ordinal(profile.year)} Year)` : null].filter(Boolean).join(" ")}
              </span>
            </p>
          )}
          <p className="mt-1.5 text-[13px] font-medium text-muted">Using DockIn since {since}</p>
        </div>
        <button
          onClick={openDetails}
          aria-label="Edit your details"
          className="btn-leather lip-sm grid size-11 shrink-0 place-items-center self-start rounded-full"
        >
          <Pencil size={18} />
        </button>
      </div>
    </section>

    {/* details, on the spiral pad */}
    <section className="notebook rings px-4 pb-1">
      <ul>
        <DetailRow icon={IdCard} label="Roll No." value={profile.roll} onAdd={openDetails} />
        <DetailRow icon={GraduationCap} label="Year" value={profile.year ? `${ordinal(profile.year)} year` : undefined} onAdd={openDetails} />
      </ul>
      {profile.bio && <p className="border-t border-line py-3 text-[14px] text-muted">{profile.bio}</p>}
    </section>
    </>
  );
}
