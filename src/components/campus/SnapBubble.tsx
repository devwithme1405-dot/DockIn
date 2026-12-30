"use client";

import { Camera, Check, Hourglass } from "lucide-react";
import { snapUi, useSnaps } from "@/lib/campus/snaps";
import { cx } from "@/components/ui";

/** A snap in the chat: waiting, opened, or gone. */
export function SnapBubble({ id, mine }: { id: string; mine: boolean }) {
  const { list } = useSnaps();
  const s = list.find((x) => x.id === id);
  const live = !!s && !s.opened && !mine;
  const Icon = live || (s && !s.opened) ? Camera : s?.opened ? Check : Hourglass;
  const title = live ? "New snap" : "Snap";
  const note = live ? "Tap to open, once" : !s ? "Gone" : s.opened ? "Opened" : "Not opened yet";
  const body = (
    <>
      <span className={cx("grid size-11 shrink-0 place-items-center rounded-2xl", live ? "bg-[#ff7a33] text-[#15171c]" : "bg-current/10")}>
        <Icon size={22} strokeWidth={2.2} />
      </span>
      <span className="min-w-0 text-left leading-tight">
        <b className="block text-[16px]">{title}</b>
        <small className="block text-[13.5px] opacity-80">{note}</small>
      </span>
    </>
  );
  const cls = "flex min-w-[164px] items-center gap-3 py-1";
  if (!live) return <span className={cls}>{body}</span>;
  return (
    <button type="button" className={cls} onPointerDown={(e) => e.stopPropagation()} onClick={() => snapUi({ kind: "view", ids: [id] })}>
      {body}
    </button>
  );
}

/** In a chat's header: straight to the camera, for a friend whose app can open one. */
export function SnapKey({ friend, name }: { friend: string | null; name: string }) {
  const { ready } = useSnaps();
  if (!friend || !ready.has(friend)) return null;
  return (
    <button type="button" onClick={() => snapUi({ kind: "camera", to: friend })} aria-label={`Send ${name} a snap`} className="grid size-11 place-items-center rounded-full active:bg-black/5">
      <Camera size={21} strokeWidth={2.1} />
    </button>
  );
}
