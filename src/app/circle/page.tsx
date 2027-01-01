"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { BarChart3, Coffee, ListChecks, MessageCircle, PenSquare, Plane, Plus, Search, Share2, UserPlus, Users, X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { ChatView } from "@/components/ChatView";
import { ComparePanel } from "@/components/ComparePanel";
import { FriendsPanel } from "@/components/FriendsPanel";
import { NewGroup } from "@/components/NewGroup";
import { PageHeader, useScrolled } from "@/components/PageHeader";
import { QrScanner, type Scanned } from "@/components/QrScanner";
import { ListSkeleton } from "@/components/Skeleton";
import { MapCard } from "@/components/campus/MapCard";
import { ChatParts } from "@/components/campus/ChatRow";
import { PeopleActions, PeopleHead } from "@/components/campus/People";
import { ChatList } from "@/components/circle/ChatList";
import { FriendSheet } from "@/components/circle/FriendSheet";
import { GroupRows } from "@/components/circle/GroupRows";
import { MyCircle } from "@/components/circle/MyCircle";
import { MyQrSheet } from "@/components/circle/MyQrSheet";
import { NewChatSheet } from "@/components/circle/NewChatSheet";
import { PlainHead } from "@/components/circle/PlainHead";
import { RequestsSheet } from "@/components/circle/RequestsSheet";
import { SignedOut } from "@/components/circle/SignedOut";
import { AddFriendSheet, ConfirmFriendSheet, JoinGroupSheet, ShareWorkSheet } from "@/components/circle/codeSheets";
import { type SheetName, type Tab, TABS } from "@/components/circle/words";
import { Avatar, Button, ConfirmSheet, cx, EmptyState, useToast } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { pushPastLayer } from "@/lib/backClose";
import { useCampus } from "@/lib/campus/flag";
import { openMap } from "@/lib/campus/map/open";
import { useWide } from "@/lib/campus/wide";
import { openWaiting } from "@/lib/campus/snaps";
import { directThread, groupThread, otherIn, type ThreadId, usePeople, useThreads } from "@/lib/chat";
import { db } from "@/lib/db";
import { useFriends, useGroups, useShares, useShareState, useSubjects } from "@/lib/hooks";
import { getProfile } from "@/lib/repo";
import { acceptFriend, addFriend, blockUser, cleanCode, type CodePreview, ensureProfile, joinGroup, peekCode, publishProfile, pullSocial, removeFriend, setShareAttendance, SocialError, unblockUser } from "@/lib/social";
import { isCloudConfigured } from "@/lib/supabase";
import type { Friend } from "@/lib/types";

export default function CirclePage() {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="Friends" subtitle="Your people, groups and shared work" />
          <ListSkeleton />
        </>
      }
    >
      <Circle />
    </Suspense>
  );
}

function Circle() {
  const campus = useCampus();
  const wide = useWide();
  const params = useSearchParams();
  const toast = useToast();
  const { session, loading: authLoading } = useAuth();
  const friends = useFriends();
  const groups = useGroups();
  const shares = useShares();
  const states = useShareState();
  const subjects = useSubjects();

  const [tab, setTab] = useState<Tab>(() => {
    const t = params.get("tab");
    return t === "groups" ? t : "chats";
  });
  // An open conversation lives in the address (?chat=…), so a notification can
  // open it and the phone's back button closes it.
  const chat = params.get("chat");
  // Keep the chat on screen for a moment after it is closed, so it can slide away.
  const [shownChat, setShownChat] = useState<{ thread: string; leaving: boolean } | null>(null);
  if (chat && shownChat?.thread !== chat) setShownChat({ thread: chat, leaving: false });
  if (!chat && shownChat && !shownChat.leaving) setShownChat({ ...shownChat, leaving: true });
  useEffect(() => {
    if (!shownChat?.leaving) return;
    const t = window.setTimeout(() => setShownChat(null), 230);
    return () => window.clearTimeout(t);
  }, [shownChat]);
  const threads = useThreads();
  const people = usePeople();
  const [scanning, setScanning] = useState(false);
  const [searching, setSearching] = useState(false);
  const [composing, setComposing] = useState(false);
  const [startUnread, setStartUnread] = useState(false);
  const [friendsOpen, setFriendsOpen] = useState(false);
  const [newGroupOpen, setNewGroupOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  // From Today: /circle?map=1 opens the campus map.
  const wantsMap = campus && params.get("map") === "1";
  const [bell, setBell] = useState(false);
  // Past the title: the slim bar with title and buttons slides in.
  const scrolledFar = useScrolled(70);
  const [code, setCode] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Arriving from someone's QR (/circle?add=ABCD1234) opens the add sheet with
  // their code already in it.
  const incoming = cleanCode(params.get("add") ?? "");
  const joining = (params.get("join") ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  const [sheet, setSheet] = useState<SheetName>(incoming ? "add" : joining ? "joinGroup" : null);
  const [typed, setTyped] = useState(incoming || joining);
  const [preview, setPreview] = useState<CodePreview | null>(null);
  const [removing, setRemoving] = useState<Friend | null>(null);
  const [blocking, setBlocking] = useState<Friend | null>(null);
  const blocked = useLiveQuery(() => db.blocks.toArray(), []);
  const myProfile = useLiveQuery(() => getProfile(), []);
  const [showing, setShowing] = useState<Friend | null>(null);
  const [viewFriendPhoto, setViewFriendPhoto] = useState(false);
  const [find, setFind] = useState("");
  const [copied, setCopied] = useState(false);
  const [sharesAttendance, setSharesAttendance] = useState(false);

  const signedIn = !!session;
  const me = session?.user.id ?? null;

  const refresh = useCallback(async () => {
    if (!signedIn) return;
    try {
      const mine = await ensureProfile();
      setCode(mine.code);
      setSharesAttendance(mine.shareAttendance);
      // Keep what friends see in step with what you have set on this phone.
      const local = await getProfile();
      if (local) await publishProfile(local, mine.shareAttendance);
      await pullSocial();
      setProblem(null);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "Could not load your friends.");
    }
  }, [signedIn]);

  useEffect(() => {
    // Deferred by a microtask: the work is a network round trip, and starting it
    // inside the effect body would make React re-render before paint.
    void Promise.resolve().then(refresh);
  }, [refresh]);

  useEffect(() => {
    // Drop the code from the address bar so a reload does not re-open the sheet.
    if (incoming || joining) window.history.replaceState({ dockinFromToday: false }, "", "/circle");
  }, [incoming, joining]);

  useEffect(() => {
    if (!wantsMap) return;
    // The address is tidied first, or Back from the map would land on ?map=1 and open it again.
    window.history.replaceState({ dockinFromToday: !!(window.history.state as { dockinFromToday?: boolean } | null)?.dockinFromToday }, "", "/circle");
    openMap();
  }, [wantsMap]);
  // From the Snap widget: what is waiting, or the camera.
  const wantsSnap = campus && params.get("snap") === "1";
  useEffect(() => {
    if (!wantsSnap || !me) return;
    window.history.replaceState(window.history.state, "", "/circle");
    void openWaiting(me);
  }, [wantsSnap, me]);

  const accepted = useMemo(() => (friends ?? []).filter((f) => f.status === "accepted"), [friends]);
  const requests = useMemo(
    () => (friends ?? []).filter((f) => f.status === "pending" && f.theyAsked),
    [friends],
  );
  const sent = useMemo(
    () => (friends ?? []).filter((f) => f.status === "pending" && !f.theyAsked),
    [friends],
  );

  if (!isCloudConfigured) {
    return (
      <div className="page-wash">
        <PageHeader title="Friends" subtitle="Your people, groups and shared work" />
        <div className="px-5">
          <EmptyState
            flush
            icon={Users}
            title="Not available here"
            body="Friends and groups need the hosted version of DockIn."
          />
        </div>
      </div>
    );
  }

  if (authLoading) {
    return (
      <div className="page-wash">
        <PageHeader title="Friends" subtitle="Your people, groups and shared work" />
        <ListSkeleton n={3} />
      </div>
    );
  }

  if (!signedIn) {
    return <SignedOut />;
  }

  const link = code
    ? `${typeof window === "undefined" ? "" : window.location.origin}/circle?add=${code}`
    : "";

  async function copyCode() {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.show("Could not copy. Long-press the code instead.");
    }
  }

  async function shareLink() {
    if (!link) return;
    const text = `Add me on DockIn. My code is ${code}`;
    try {
      if (navigator.share) await navigator.share({ title: "DockIn", text, url: link });
      else {
        await navigator.clipboard.writeText(link);
        toast.show("Link copied");
      }
    } catch {
      /* the person closed the share sheet */
    }
  }

  async function lookUp() {
    setBusy(true);
    setProblem(null);
    try {
      const found = await peekCode(typed);
      if (!found) setProblem("That code did not match anyone.");
      else {
        setPreview(found);
        setSheet("confirm");
      }
    } catch (e) {
      setProblem(e instanceof SocialError ? e.message : "Could not check that code.");
    }
    setBusy(false);
  }

  function openChat(thread: ThreadId) {
    const url = `/circle?chat=${encodeURIComponent(thread)}`;
    // A fresh state object: Next only treats a push as a navigation (and
    // updates useSearchParams) when the state is not its own.
    // Beside the list one chat takes the place of another; they do not pile up under Back.
    if (wide && (window.history.state as { dockinChat?: boolean } | null)?.dockinChat) window.history.replaceState({ dockinChat: true }, "", url);
    else pushPastLayer({ dockinChat: true }, url);
  }

  function closeChat() {
    if ((window.history.state as { dockinChat?: boolean } | null)?.dockinChat) window.history.back();
    else window.history.replaceState({ dockinChat: false }, "", "/circle");
  }

  function onScanned(hit: Scanned) {
    setScanning(false);
    setProblem(null);
    setTyped(hit.code);
    if (hit.kind === "group") {
      setSheet("joinGroup");
      return;
    }
    void peekCode(hit.code)
      .then((found) => {
        if (!found) setProblem("That QR did not match anyone.");
        else {
          setPreview(found);
          setSheet("confirm");
        }
      })
      .catch((e) => setProblem(e instanceof SocialError ? e.message : "Could not check that code."));
  }

  async function confirmAdd() {
    setBusy(true);
    try {
      const status = await addFriend(typed);
      await pullSocial();
      setSheet(null);
      setTyped("");
      setPreview(null);
      toast.show(status === "accepted" ? "You are friends now" : "Request sent");
    } catch (e) {
      setProblem(e instanceof SocialError ? e.message : "Could not send that request.");
    }
    setBusy(false);
  }

  async function accept(f: Friend) {
    try {
      await acceptFriend(f.id);
      await pullSocial();
      toast.show(`${f.name} is now a friend`);
    } catch (e) {
      toast.show(e instanceof SocialError ? e.message : "Could not accept.");
    }
  }

  async function reject(f: Friend) {
    try {
      await removeFriend(f.id);
      await pullSocial();
      toast.show("Request rejected");
    } catch (e) {
      toast.show(e instanceof SocialError ? e.message : "Could not reject.");
    }
  }

  async function cancelRequest(f: Friend) {
    try {
      await removeFriend(f.id);
      await pullSocial();
      toast.show("Request cancelled");
    } catch (e) {
      toast.show(e instanceof SocialError ? e.message : "Could not cancel.");
    }
  }

  async function block() {
    if (!blocking) return;
    const f = blocking;
    setBlocking(null);
    try {
      await blockUser(f.id, f.name);
      await pullSocial();
      toast.show(`${f.name} is blocked`);
    } catch (e) {
      toast.show(e instanceof SocialError ? e.message : "Could not block.");
    }
  }

  async function unblock(id: string, name: string) {
    try {
      await unblockUser(id);
      toast.show(`${name} is unblocked`);
    } catch (e) {
      toast.show(e instanceof SocialError ? e.message : "Could not unblock.");
    }
  }

  async function drop() {
    if (!removing) return;
    setBusy(true);
    try {
      await removeFriend(removing.id);
      await pullSocial();
      toast.show("Removed");
    } catch (e) {
      toast.show(e instanceof SocialError ? e.message : "Could not remove.");
    }
    setRemoving(null);
    setBusy(false);
  }



  async function enterGroup() {
    setBusy(true);
    try {
      const g = await joinGroup(typed);
      await pullSocial();
      setSheet(null);
      setTyped("");
      openChat(groupThread(g.id));
    } catch (e) {
      setProblem(e instanceof SocialError ? e.message : "Could not join that group.");
    }
    setBusy(false);
  }

  async function toggleAttendance(on: boolean) {
    setSharesAttendance(on);
    try {
      const local = await getProfile();
      await setShareAttendance(on, local?.target ?? 75);
      toast.show(on ? "Friends can see your status" : "Attendance is private again");
    } catch (e) {
      setSharesAttendance(!on);
      toast.show(e instanceof SocialError ? e.message : "Could not change that.");
    }
  }

  const unreadBy = new Map((threads ?? []).map((t) => [t.thread, t.unread]));
  const unreadChats = (threads ?? []).filter((t) => t.unread > 0 && !t.muted).length;

  const actions = (
    <PeopleActions
      friends={accepted}
      onCompare={() => setCompareOpen(true)}
      onAdd={() => setSheet("add")}
      onGroup={() => {
        setProblem(null);
        setNewGroupOpen(true);
      }}
      onQr={() => setSheet("me")}
      onAll={() => setFriendsOpen(true)}
    />
  );

  return (
    <div className="page-wash cd-friends pb-4">
      {wide && (
        <section className="cd-stage" aria-label="Pick a chat">
          <h2>Pick a chat to start talking</h2>
          <p>Or look around the campus, and see how your friends are doing.</p>
          <MapCard me={me} onOpen={() => openMap()} />
          {actions}
        </section>
      )}
      {campus ? (
        <PeopleHead
          friends={accepted}
          me={me}
          requests={requests.length}
          unread={(id) => (me ? (unreadBy.get(directThread(me, id)) ?? 0) : 0)}
          searching={searching}
          onBell={() => setBell(true)}
          onSearch={() => setSearching((v) => !v)}
          onScan={() => setScanning(true)}
          onChat={(id) => me && openChat(directThread(me, id))}
        />
      ) : <PlainHead requests={requests} scrolledFar={scrolledFar} searching={searching} setBell={setBell} setScanning={setScanning} setSearching={setSearching} />}

      {searching && (
        <label className="mx-4 mt-2 flex h-11 items-center gap-2.5 rounded-2xl border-[1.5px] border-card-edge bg-card px-3.5 focus-within:border-orange">
          <Search size={17} className="shrink-0 text-muted" />
          <input
            autoFocus
            value={find}
            onChange={(e) => setFind(e.target.value)}
            placeholder="Search chats, groups, people"
            className="h-full min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted"
            aria-label="Search"
          />
          {find && (
            <button onClick={() => setFind("")} aria-label="Clear" className="text-muted">
              <X size={16} />
            </button>
          )}
        </label>
      )}

      {campus && !wide && !searching && <MapCard me={me} onOpen={() => openMap()} />}
      {!searching && !campus && <MyCircle accepted={accepted} groups={groups} setFriendsOpen={setFriendsOpen} setNewGroupOpen={setNewGroupOpen} setProblem={setProblem} setSheet={setSheet} unreadChats={unreadChats} />}

      {!searching && !campus && (
        <button
          onClick={() => setCompareOpen(true)}
          className="compare-tile anim-pop mx-4 mt-3 block w-[calc(100%-2rem)] overflow-hidden rounded-3xl p-4 text-left active:scale-[0.99]"
          style={{ "--d": "260ms" } as React.CSSProperties}
        >
          <span className="flex items-start gap-3">
            <span className="min-w-0 flex-1">
              <span className="cmp-eyebrow block text-[11.5px] font-extrabold tracking-wide text-[#ffe2c2] uppercase">You vs your friends</span>
              <span className="mt-0.5 block text-[19px] leading-tight font-extrabold text-white">Compare with friends</span>
              <span className="cmp-body mt-1 block text-[12.5px] leading-snug text-[#ffe9d2]">See who&apos;s ahead, who&apos;s done the work, plan a trip, find free time.</span>
            </span>
            {accepted.length > 0 && (
              <span className="flex shrink-0 -space-x-2.5 pt-1">
                {accepted.slice(0, 3).map((f) => (
                  <span key={f.id} className="rounded-full cmp-ring ring-2 ring-[#b8602a]">
                    <Avatar name={f.name} avatar={f.avatar} size={30} />
                  </span>
                ))}
              </span>
            )}
          </span>
          <span className="mt-3 grid grid-cols-4 gap-1.5">
            {(
              [
                [BarChart3, "Attendance"],
                [ListChecks, "Tasks"],
                [Plane, "Trip plan"],
                [Coffee, "Free now"],
              ] as const
            ).map(([Icon, label]) => (
              <span key={label} className="flex flex-col items-center gap-1 rounded-2xl bg-white/15 py-2 text-white">
                <Icon size={18} />
                <span className="text-[10.5px] font-bold">{label}</span>
              </span>
            ))}
          </span>
        </button>
      )}

      {/* Friends in a row, like stories — a ring means they have written to
          you. Tap to chat. (Your QR has its own button above.) */}
      {accepted.length > 0 && !campus && (
      <div className="no-scrollbar mt-3 flex gap-3.5 overflow-x-auto px-4 pb-2 [scrollbar-width:none]">
        {accepted.map((f) => {
          const unread = me ? (unreadBy.get(directThread(me, f.id)) ?? 0) : 0;
          return (
            <button key={f.id} onClick={() => me && openChat(directThread(me, f.id))} className="flex w-[66px] shrink-0 flex-col items-center gap-1">
              <span
                className={cx(
                  "grid size-[62px] place-items-center rounded-full p-[2.5px]",
                  unread ? "ring-spin" : "bg-gradient-to-tr from-[#f5c590] to-[#e9a56c] dark:from-[#5a3a22] dark:to-[#7a4a28]",
                )}
              >
                <span className="grid size-full place-items-center rounded-full bg-bg p-[2px]">
                  <Avatar name={f.name} avatar={f.avatar} size={52} />
                </span>
              </span>
              <span className={cx("w-full truncate text-center text-[11.5px]", unread ? "font-bold text-text" : "text-muted")}>
                {f.name.split(" ")[0]}
              </span>
            </button>
          );
        })}
      </div>
      )}

      {campus && tab === "groups" && <ChatParts on="groups" unread={unreadChats} onPick={(p) => {
            if (p === "groups") return;
            setStartUnread(p === "unread");
            setTab("chats");
          }} />}
      {!campus && (
      <nav className="glass-bar sticky top-[calc(max(0.5rem,var(--sat))+2.85rem)] z-20 mt-2 border-b-0 px-4 py-2" aria-label="Friends sections">
        <div className="glass-pill flex gap-1 rounded-2xl p-1">
          {TABS.map(([id, label]) => {
            const Icon = id === "chats" ? MessageCircle : Users;
            const count = 0;
            const on = tab === id;
            return (
              <button
                key={id}
                onClick={() => setTab(id)}
                aria-current={on ? "page" : undefined}
                className={cx(
                  "relative flex h-10 min-w-0 flex-1 items-center justify-center gap-1 rounded-xl text-[13px] font-bold transition",
                  on ? "btn-leather" : "text-muted",
                )}
              >
                <Icon size={15} className="relative z-[1] shrink-0" />
                <span className="relative z-[1] truncate">{label}</span>
                {count > 0 && (
                  <span className="absolute -top-1 -right-0.5 z-[2] grid h-[17px] min-w-[17px] place-items-center rounded-full bg-orange px-1 text-[10px] text-white">
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>
      )}

      {requests.length > 0 && tab === "chats" && (
        <button
          onClick={() => setBell(true)}
          className="mx-4 mt-3 flex w-[calc(100%-2rem)] items-center gap-3 rounded-2xl bg-orange/10 px-3.5 py-3 text-left active:scale-[0.99]"
        >
          <span className="grid size-10 place-items-center rounded-full bg-orange text-white">
            <UserPlus size={18} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[14.5px] font-bold">Friend requests</span>
            <span className="block truncate text-[12.5px] text-muted">{requests.map((r) => r.name.split(" ")[0]).join(", ")}</span>
          </span>
          <span className="grid h-6 min-w-6 place-items-center rounded-full bg-orange px-1.5 text-[12px] font-bold text-white">{requests.length}</span>
        </button>
      )}

      {problem && (
        <p className="mx-5 mt-4 rounded-xl bg-danger-soft px-3.5 py-2.5 text-[13.5px] text-danger">
          {problem}
        </p>
      )}

      {tab === "chats" && (
        <ChatList
          loading={threads === undefined || friends === undefined}
          find={find}
          threads={threads ?? []}
          friends={accepted}
          groups={groups ?? []}
          people={people}
          me={me}
          onOpen={openChat}
          onAdd={() => setSheet("me")}
          onNew={() => setComposing(true)}
          onGroups={() => setTab("groups")}
          startUnread={startUnread}
        />
      )}

      {campus && !wide && !searching && tab === "chats" && actions}
      {tab === "chats" && !campus && (
        <button
          onClick={() => setComposing(true)}
          aria-label="New chat"
          className="fixed right-4 bottom-[calc(6.4rem+var(--sab))] z-30 grid size-14 place-items-center rounded-full bg-[#d9772b] text-white shadow-[0_10px_24px_-8px_rgba(196,83,42,0.8)] active:scale-95"
        >
          <PenSquare size={23} />
        </button>
      )}

      <NewChatSheet accepted={accepted} composing={composing} groups={groups} me={me} openChat={openChat} setComposing={setComposing} />

      {compareOpen && <ComparePanel friends={accepted} onClose={() => setCompareOpen(false)} />}

      {newGroupOpen && (
        <NewGroup
          friends={accepted}
          onClose={() => setNewGroupOpen(false)}
          onDone={(gid) => {
            setNewGroupOpen(false);
            openChat(groupThread(gid));
          }}
        />
      )}

      {friendsOpen && (
        <FriendsPanel
          accepted={accepted}
          requests={requests}
          sent={sent}
          blocked={(blocked ?? []).map((b) => ({ id: b.id, name: b.name }))}
          sharesAttendance={sharesAttendance}
          onToggleAttendance={(on) => void toggleAttendance(on)}
          onAccept={(f) => void accept(f)}
          onReject={(f) => void reject(f)}
          onBlock={setBlocking}
          onShow={setShowing}
          onRemove={setRemoving}
          onCancel={(f) => void cancelRequest(f)}
          onUnblock={(id, name) => void unblock(id, name)}
          onAdd={() => setSheet("add")}
          onMyQr={() => setSheet("me")}
          onClose={() => setFriendsOpen(false)}
        />
      )}

      {tab === "groups" && (
        <div className="space-y-4 px-4 pt-4">
          <div className="flex gap-2.5">
            <Button
              className="flex-1"
              size="sm"
              onClick={() => {
                setProblem(null);
                setNewGroupOpen(true);
              }}
            >
              <Plus size={16} /> New group
            </Button>
            <Button
              variant="secondary"
              className="flex-1"
              size="sm"
              onClick={() => {
                setTyped("");
                setProblem(null);
                setSheet("joinGroup");
              }}
            >
              Join with code
            </Button>
          </div>

          {(groups?.length ?? 0) === 0 ? (
            <EmptyState
              flush
              icon={Users}
              title="No groups yet"
              body="Make one for your section or your project team. Whoever joins sees the assignments you post."
            />
          ) : <GroupRows groups={groups} openChat={openChat} shares={shares} states={states} />}
        </div>
      )}

      {tab === "groups" && (
        <button
          onClick={() => setSheet("share")}
          aria-label="Share an assignment"
          className="cd-share fixed right-[max(1.25rem,calc((100vw-28rem)/2+1.25rem))] bottom-[calc(5.5rem+var(--sab))] z-30 grid size-14 place-items-center rounded-2xl bg-ink text-on-ink shadow-[0_10px_28px_-6px_rgba(31,95,214,0.65)] transition active:scale-95"
        >
          <Share2 size={23} />
        </button>
      )}

      {/* sheets */}
      <MyQrSheet busy={busy} code={code} copied={copied} copyCode={copyCode} link={link} lookUp={lookUp} myProfile={myProfile} setScanning={setScanning} setSheet={setSheet} setTyped={setTyped} shareLink={shareLink} sheet={sheet} typed={typed} />

      <AddFriendSheet busy={busy} code={code} lookUp={lookUp} setScanning={setScanning} setSheet={setSheet} setTyped={setTyped} sheet={sheet} typed={typed} />

      <ShareWorkSheet accepted={accepted} groups={groups} refresh={refresh} setSheet={setSheet} setTab={setTab} sheet={sheet} subjects={subjects} />

      <ConfirmFriendSheet busy={busy} confirmAdd={confirmAdd} preview={preview} setSheet={setSheet} sheet={sheet} />


      <JoinGroupSheet busy={busy} enterGroup={enterGroup} setSheet={setSheet} setTyped={setTyped} sheet={sheet} typed={typed} />

      <FriendSheet groups={groups} me={me} openChat={openChat} setBlocking={setBlocking} setRemoving={setRemoving} setShowing={setShowing} setTab={setTab} setViewFriendPhoto={setViewFriendPhoto} shares={shares} showing={showing} viewFriendPhoto={viewFriendPhoto} />

      <ConfirmSheet
        open={!!blocking}
        title={`Block ${blocking?.name ?? ""}?`}
        confirmLabel="Block"
        onConfirm={() => void block()}
        onClose={() => setBlocking(null)}
      >
        They won&apos;t be able to send you requests or message you, and your friendship ends. They are not told.
        You can unblock them later from Friends.
      </ConfirmSheet>

      <RequestsSheet accept={accept} bell={bell} cancelRequest={cancelRequest} reject={reject} requests={requests} sent={sent} setBell={setBell} setBlocking={setBlocking} />

      {shownChat && me && (() => {
        const chat = shownChat.thread;
        const gid = chat.startsWith("g:") ? chat.slice(2) : null;
        const g = gid ? (groups ?? []).find((x) => x.id === gid) : null;
        const fid = otherIn(chat, me);
        const f = fid ? people.get(fid) : null;
        return (
          <ChatView
            key={chat}
            thread={chat}
            leaving={shownChat.leaving}
            title={g ? g.name : (f?.name ?? "Chat")}
            subtitle={g ? `${g.members} ${g.members === 1 ? "member" : "members"}` : "Friend"}
            emoji={g ? (g.emoji ?? "👥") : null}
            avatar={g ? (g.photo ?? null) : (f?.avatar ?? null)}
            people={people}
            group={g ?? null}
            friendId={fid}
            onClose={closeChat}
            onLeft={() => {
              closeChat();
              void pullSocial().catch(() => {});
            }}
          />
        );
      })()}

      {scanning && (
        <QrScanner onResult={onScanned} onClose={() => setScanning(false)} myLink={link} myCode={code} />
      )}

      <ConfirmSheet
        open={!!removing}
        title={removing?.status === "pending" ? "Ignore this request?" : "Remove this friend?"}
        confirmLabel={removing?.status === "pending" ? "Ignore" : "Remove"}
        onConfirm={drop}
        onClose={() => setRemoving(null)}
        busy={busy}
      >
        <p>
          {removing?.status === "pending"
            ? `${removing?.name} will not be told. They can send another request later.`
            : `${removing?.name} will no longer see anything you share, and you will not see theirs.`}
        </p>
      </ConfirmSheet>
    </div>
  );
}
