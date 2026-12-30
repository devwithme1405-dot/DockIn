"use client";

import { Ban, MessageCircle, X } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import { describe } from "@/components/circle/describe";
import { PhotoViewer } from "@/components/ChatInfo";
import { FriendsOf } from "@/components/FriendsOf";
import { Fact } from "@/components/circle/Fact";
import { ATTENDANCE_WORD, type Tab } from "@/components/circle/words";
import { Avatar, Button, STATE_TEXT, Sheet, cx } from "@/components/ui";
import { directThread } from "@/lib/chat";
import type { Friend, Group, Share } from "@/lib/types";

interface FriendSheetProps {
  groups: Group[] | undefined;
  me: string | null;
  openChat: (thread: string) => void;
  setBlocking: Dispatch<SetStateAction<Friend | null>>;
  setRemoving: Dispatch<SetStateAction<Friend | null>>;
  setShowing: Dispatch<SetStateAction<Friend | null>>;
  setTab: Dispatch<SetStateAction<Tab>>;
  setViewFriendPhoto: Dispatch<SetStateAction<boolean>>;
  shares: Share[] | undefined;
  showing: Friend | null;
  viewFriendPhoto: boolean;
}

export function FriendSheet({ groups, me, openChat, setBlocking, setRemoving, setShowing, setTab, setViewFriendPhoto, shares, showing, viewFriendPhoto }: FriendSheetProps) {
  return (
    <Sheet
      open={!!showing}
      onClose={() => {
        setShowing(null);
        setViewFriendPhoto(false);
      }}
      title={showing?.name ?? "Friend"}
    >
      {showing && (
        <>
          <div className="flex items-center gap-4">
            <button onClick={() => setViewFriendPhoto(true)} aria-label="View photo" className="shrink-0 rounded-full">
              <Avatar name={showing.name} avatar={showing.avatar} size={64} />
            </button>
            {viewFriendPhoto && (
              <PhotoViewer name={showing.name} avatar={showing.avatar} onClose={() => setViewFriendPhoto(false)} />
            )}
            <div className="min-w-0">
              <p className="truncate text-[18px] font-semibold">{showing.name}</p>
              <p className="truncate text-[13px] text-muted">{describe(showing)}</p>
              {showing.attendanceState && showing.attendanceState !== "none" && (
                <p className={cx("mt-1 text-[13px] font-medium", STATE_TEXT[showing.attendanceState])}>
                  {ATTENDANCE_WORD[showing.attendanceState]}
                </p>
              )}
            </div>
          </div>
          {showing.bio && <p className="mt-4 text-[14px] text-muted">{showing.bio}</p>}

          <dl className="mt-5 grid grid-cols-2 gap-2.5">
            <Fact
              label="Shared with you"
              value={String((shares ?? []).filter((s) => s.author === showing.id).length)}
            />
            <Fact
              label="Groups together"
              value={String(
                (groups ?? []).filter((g) => (g.faces ?? []).some((p) => p.id === showing.id))
                  .length,
              )}
            />
          </dl>

          {showing.status === "accepted" && <FriendsOf key={showing.id} userId={showing.id} name={showing.name} className="mt-4 border border-card-edge/60" />}

          <Button
            className="mt-5 w-full"
            onClick={() => {
              const f = showing;
              setShowing(null);
              if (me) openChat(directThread(me, f.id));
            }}
          >
            <MessageCircle size={17} /> Message
          </Button>
          <Button
            variant="secondary"
            className="mt-2.5 w-full"
            onClick={() => {
              setShowing(null);
              setTab("work");
            }}
          >
            See what they shared
          </Button>
          <button
            onClick={() => {
              setRemoving(showing);
              setShowing(null);
            }}
            className="mx-auto mt-3 flex h-10 items-center gap-1.5 text-[14px] font-medium text-danger"
          >
            <X size={15} /> Remove friend
          </button>
          <button
            onClick={() => {
              setBlocking(showing);
              setShowing(null);
            }}
            className="mx-auto flex h-10 items-center gap-1.5 text-[14px] font-medium text-muted"
          >
            <Ban size={15} /> Block
          </button>
        </>
      )}
    </Sheet>
  );
}
