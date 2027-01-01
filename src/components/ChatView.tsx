"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { ArrowDown, BarChart3, Bell, BellOff, Files, Info, ListChecks, Palette, Paperclip, Search, Star } from "lucide-react";
import { ReportMessage } from "@/components/AccountNotices";
import { ChatInfo, PhotoViewer } from "@/components/ChatInfo";
import { ChatLookSheet } from "@/components/ChatLook";
import { ComparePanel } from "@/components/ComparePanel";
import { CampusComposer } from "@/components/campus/chat/Composer";
import { Focus } from "@/components/campus/chat/Focus";
import { CampusChatHead } from "@/components/campus/chat/Head";
import { Media } from "@/components/campus/chat/Media";
import { Hello } from "@/components/campus/chat/Hello";
import { SendPhotos } from "@/components/campus/chat/SendPhotos";
import { useFriendNow } from "@/components/campus/chat/useFriendNow";
import { ChatHead } from "@/components/chat/ChatHead";
import { OPEN_COMPARE } from "@/components/chat/CompareInvite";
import { Composer } from "@/components/chat/Composer";
import { ForwardList } from "@/components/chat/ForwardList";
import { MessageList } from "@/components/chat/MessageList";
import { MessageMenu } from "@/components/chat/MessageMenu";
import { PollForm } from "@/components/chat/Poll";
import { SheetRow } from "@/components/chat/SheetRow";
import { StarredSheet } from "@/components/chat/StarredSheet";
import { TaskPicker } from "@/components/chat/TaskCard";
import { stopPlaying } from "@/components/chat/player";
import { useStick } from "@/components/chat/useStick";
import { dayLabel, gist } from "@/components/chat/words";
import { SendDocSheet } from "@/components/solution/SendDocSheet";
import { cx, Sheet, useToast } from "@/components/ui";
import { useCampus } from "@/lib/campus/flag";
import { canRecord, chatMe, type ChatMessage, type ChatPerson, draftOf, editMessage, forwardMessage, markRead, type Photo, sendMessage, sendPhoto, sendTaskTo, sendVoice, setDraft, setThreadPref, type ThreadId, uploadChatFile, type Voice, useChatMe, useDeliveredTo, useReactionsFor, useSeenBy, useThread } from "@/lib/chat";
import { chatVars, useChatLook, useChatPhoto } from "@/lib/chatLook";
import { db } from "@/lib/db";
import { hasCap, setOpenChat } from "@/lib/native";
import { docKind } from "@/lib/solution";
import { getSupabase } from "@/lib/supabase";
import type { Group, Task } from "@/lib/types";
import { whileVisible } from "@/lib/visible";

const PAGE = 80;

/** How many messages came after this moment. */
const newSince = (list: ChatMessage[] | undefined, at: number) => (list ?? []).reduce((n, m) => n + (m.createdAt > at ? 1 : 0), 0);

/**
 * A conversation — a friend or a whole group — WhatsApp-style with Instagram
 * touches: swipe a message to reply, double-tap to ❤️, hold for react / reply /
 * copy / forward / edit / delete, typing and online, ✓✓ seen, an unread line,
 * a jump-to-latest button, and a full info page behind the name.
 */
export function ChatView({
  thread,
  title,
  subtitle,
  emoji,
  avatar,
  people,
  group,
  friendId,
  leaving = false,
  onClose,
  onLeft,
}: {
  thread: ThreadId;
  /** Closing: plays the slide-out before it unmounts. */
  leaving?: boolean;
  title: string;
  subtitle?: string;
  emoji?: string | null;
  avatar?: string | null;
  people: Map<string, ChatPerson>;
  group?: Group | null;
  friendId?: string | null;
  onClose: () => void;
  onLeft?: () => void;
}) {
  const toast = useToast();
  const msgs = useThread(thread);
  const me = useChatMe() ?? chatMe();
  const reactions = useReactionsFor(thread);
  const seenBy = useSeenBy(thread);
  const deliveredTo = useDeliveredTo(thread);
  const pref = useLiveQuery(() => db.chatReads.get(thread), [thread]);
  const isGroup = thread.startsWith("g:");
  // This chat is on screen: the phone doesn't notify about it, and clears its notification.
  useEffect(() => {
    setOpenChat(thread);
    return () => setOpenChat(null);
  }, [thread]);
  // A voice message stops when its chat is left; an older DockIn app cannot record one.
  useEffect(() => {
    let gone = false;
    if (canRecord()) void hasCap("mic1").then((ok) => !gone && setVoice(ok));
    return () => {
      gone = true;
      stopPlaying();
    };
  }, []);
  useEffect(() => {
    const say = (e: Event) => toast.show(String((e as CustomEvent).detail));
    window.addEventListener("dockin:chat-trouble", say);
    return () => window.removeEventListener("dockin:chat-trouble", say);
  }, [toast]);
  // A compare invite's button opens Compare over this chat (back comes back here).
  const [comparing, setComparing] = useState(false);
  const acceptedFriends = useLiveQuery(() => db.friends.filter((f) => f.status === "accepted").toArray(), []);
  useEffect(() => {
    const open = () => setComparing(true);
    window.addEventListener(OPEN_COMPARE, open);
    return () => window.removeEventListener(OPEN_COMPARE, open);
  }, []);

  const campus = useCampus();
  const stick = useStick();
  const [text, setText] = useState(() => draftOf(thread));
  const [view, setView] = useState<"chat" | "files" | "tasks" | "polls">("chat");
  const [online, setOnline] = useState(0);
  const [typing, setTyping] = useState<string[]>([]);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const [holding, setHolding] = useState<ChatMessage | null>(null);
  const [reporting, setReporting] = useState<ChatMessage | null>(null);
  const [canEdit, setCanEdit] = useState(false);
  const [forwarding, setForwarding] = useState<ChatMessage | null>(null);
  const [adding, setAdding] = useState(false);
  const [picking, setPicking] = useState(false);
  const [polling, setPolling] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [info, setInfo] = useState(false);
  const [photo, setPhoto] = useState(false);
  const [photos, setPhotos] = useState<File[] | null>(null);
  const [voice, setVoice] = useState(false);
  const [hit, setHit] = useState(0);
  const [finding, setFinding] = useState(false);
  const [find, setFind] = useState("");
  const [menu, setMenu] = useState(false);
  const [looking, setLooking] = useState(false);
  const [starredOpen, setStarredOpen] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const look = useChatLook(thread);
  const picture = useChatPhoto();
  const appDark = typeof document !== "undefined" && document.documentElement.dataset.theme === "dark";
  const paint = chatVars(look, appDark, look.wallpaper === "photo" ? picture : null);
  const starred = useLiveQuery(() => db.starred.where("thread").equals(thread).toArray(), [thread]);
  const starSet = useMemo(() => new Set((starred ?? []).map((x) => x.id)), [starred]);
  const docInput = useRef<HTMLInputElement>(null);
  const [docAsk, setDocAsk] = useState<File | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const channel = useRef<ReturnType<NonNullable<ReturnType<typeof getSupabase>>["channel"]> | null>(null);
  const lastTyped = useRef(0);
  // Where "new messages" begins: your read mark at the moment you opened it.
  const [openedAt] = useState(() => Date.now());
  const readAtOpen = useLiveQuery(async () => (await db.chatReads.get(thread))?.readAt ?? 0, [thread]);
  const [unreadFrom, setUnreadFrom] = useState<number | null>(null);
  if (unreadFrom === null && readAtOpen !== undefined) setUnreadFrom(readAtOpen || openedAt);

  // Presence (online) and typing — Supabase realtime in memory, no database rows.
  useEffect(() => {
    const sb = getSupabase();
    if (!sb || !me) return;
    const timers = new Map<string, number>();
    // Only while the chat is on screen — in the background you show as away.
    const live = whileVisible(() => {
      const ch = sb.channel(`here:${thread}`, { config: { presence: { key: me } } });
      channel.current = ch;
      ch.on("presence", { event: "sync" }, () => {
        setOnline(Object.keys(ch.presenceState()).filter((k) => k !== me).length);
      })
        .on("broadcast", { event: "typing" }, ({ payload }) => {
          const who = (payload as { user?: string })?.user;
          if (!who || who === me) return;
          setTyping((t) => (t.includes(who) ? t : [...t, who]));
          window.clearTimeout(timers.get(who));
          timers.set(
            who,
            window.setTimeout(() => setTyping((t) => t.filter((x) => x !== who)), 3500),
          );
        })
        .subscribe((status) => {
          if (status === "SUBSCRIBED") void ch.track({ at: Date.now() });
        });
      return () => {
        if (channel.current === ch) channel.current = null;
        setOnline(0);
        setTyping([]);
        return sb.removeChannel(ch);
      };
    }, 10_000);
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      live();
    };
  }, [thread, me]);

  // Seen: mark read on open and whenever something new arrives while open.
  const count = msgs?.length ?? 0;
  useEffect(() => {
    void markRead(thread);
  }, [thread, count]);

  /** How many of the newest messages are drawn. More come as you scroll up, so a year of chat opens as fast as a day. */
  const [room, setRoom] = useState(PAGE);
  const fromEnd = useRef<number | null>(null);
  function onScroll() {
    stick.onScroll();
    const el = stick.scroller.current;
    if (!el || el.scrollTop > 700 || room >= count || fromEnd.current !== null) return;
    fromEnd.current = el.scrollHeight - el.scrollTop;
    setRoom((n) => n + PAGE);
  }
  // The older ones go in above: what you were looking at stays where it is.
  useLayoutEffect(() => {
    const el = stick.scroller.current;
    if (el && fromEnd.current !== null) el.scrollTop = el.scrollHeight - fromEnd.current;
    fromEnd.current = null;
  }, [room, stick.scroller]);

  // Opened with more unread than fits: start where they start, not at the end.
  const landed = useRef(false);
  useLayoutEffect(() => {
    if (landed.current || msgs === undefined || unreadFrom === null) return;
    landed.current = true;
    const el = stick.scroller.current;
    const line = document.getElementById("chat-unread");
    if (!el || !line) return;
    const box = el.getBoundingClientRect();
    // Measured sizes are smaller than written ones where the app is drawn smaller (zoom).
    const y = (line.getBoundingClientRect().top - box.top) / (box.height / el.offsetHeight || 1) + el.scrollTop;
    if (el.scrollHeight - y < el.clientHeight) return;
    stick.letGo(unreadFrom);
    el.scrollTop = y - 70;
  }, [msgs, unreadFrom, stick]);

  /** Scroll to a message (a reply's original, a starred one) and make it glow. */
  function jumpTo(id: string, keepFind = false) {
    setView("chat");
    if (!keepFind) {
      setFind("");
      setFinding(false);
    }
    const i = (msgs ?? []).findIndex((m) => m.id === id);
    if (i >= 0) setRoom((n) => Math.max(n, count - i + 20));
    stick.letGo();
    window.setTimeout(() => {
      const el = document.getElementById(`msg-${id}`);
      if (!el) {
        toast.show("That message isn't loaded here anymore.");
        return;
      }
      el.scrollIntoView({ block: "center", behavior: "smooth" });
      setFlash(id);
      window.setTimeout(() => setFlash((f) => (f === id ? null : f)), 1500);
    }, 60);
  }

  function typed(v: string) {
    setText(v);
    if (!editing) setDraft(thread, v);
    const now = Date.now();
    if (v && now - lastTyped.current > 2000) {
      lastTyped.current = now;
      void channel.current?.send({ type: "broadcast", event: "typing", payload: { user: me } });
    }
  }
  // The box is as tall as what is in it, also when that came from a draft or an edit.
  useLayoutEffect(() => {
    const el = field.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [text, campus]);

  async function send() {
    const body = text.trim();
    if (!body) return;
    setText(editing ? draftOf(thread) : "");
    if (editing) {
      const m = editing;
      setEditing(null);
      await editMessage(m.id, body);
      return;
    }
    setDraft(thread, "");
    await say(body);
  }

  /** Sends words, and brings the chat to them. */
  async function say(body: string) {
    const quoted = replyTo;
    setReplyTo(null);
    setView("chat");
    setFinding(false);
    stick.toBottom();
    try {
      await sendMessage(thread, body, { replyTo: quoted?.id ?? null });
    } catch (e) {
      // Never lose what was typed.
      setText(body);
      if (quoted) setReplyTo(quoted);
      toast.show(e instanceof Error ? e.message : "Could not send.");
    }
  }

  async function sendMedia(go: (reply: string | null) => Promise<void>) {
    const quoted = replyTo;
    setReplyTo(null);
    setView("chat");
    stick.toBottom();
    try {
      await go(quoted?.id ?? null);
    } catch (e) {
      toast.show(e instanceof Error ? e.message : "Could not send.");
    }
  }
  const sendPhotos = (list: Photo[], words: string) => {
    setPhotos(null);
    void sendMedia(async (reply) => {
      for (const [i, p] of list.entries()) await sendPhoto(thread, p, i ? "" : words, i ? null : reply);
    });
  };
  /** Dropped on the chat from a laptop's desktop. */
  function dropped(files: File[]) {
    const pics = files.filter((f) => f.type.startsWith("image/"));
    if (pics.length) setPhotos(pics);
    else void sendDoc(files[0]);
  }

  function pickAdd(what: "Task" | "Poll" | "Document") {
    setAdding(false);
    if (what === "Task") setPicking(true);
    else if (what === "Poll") setPolling(true);
    else docInput.current?.click();
  }

  async function sendDoc(f: File | undefined) {
    if (!f) return;
    // A Word file or PDF might be someone's assignment solution: ask first.
    if (docKind(f.name, f.type)) {
      setDocAsk(f);
      return;
    }
    setUploading(true);
    stick.toBottom();
    try {
      const file = await uploadChatFile(thread, f);
      await sendMessage(thread, "", { file });
    } catch (e) {
      toast.show(e instanceof Error ? e.message : "Could not send that file.");
    }
    setUploading(false);
  }

  async function shareMine(t: Task) {
    setPicking(false);
    try {
      const subject = t.subjectId ? (await db.subjects.get(t.subjectId))?.name : null;
      // Sent here before: this brings their copy up to date instead of adding a second one.
      const again = !!t.sharedWith?.includes(thread);
      await sendTaskTo([thread], t, subject ?? (t.source === "lms" ? t.notes || null : null), again);
      toast.show(isGroup ? "Sent — it's in everyone's Tasks now" : "Sent — it's in their Tasks now");
    } catch (e) {
      toast.show(e instanceof Error ? e.message : "Could not share that.");
    }
  }

  const byId = useMemo(() => new Map((msgs ?? []).map((m) => [m.id, m])), [msgs]);
  const others = group ? Math.max(1, group.members - 1) : 1;
  /** ✓✓ turns orange once everyone else has read up to this message. */
  const seenAll = (m: ChatMessage) => {
    let n = 0;
    seenBy.forEach((at) => {
      if (at >= m.createdAt) n += 1;
    });
    return n >= others;
  };
  // ✓✓ grey: every other person's phone has it (WhatsApp waits for all of a group).
  const deliveredAll = (m: ChatMessage) => {
    let n = 0;
    deliveredTo.forEach((at) => {
      if (at >= m.createdAt) n += 1;
    });
    return n >= others;
  };
  const lastMine = useMemo(() => [...(msgs ?? [])].reverse().find((m) => m.author === me && !m.deleted), [msgs, me]);

  // The new look lights up what was searched for and steps through it; the old one leaves the rest out.
  const q = find.trim().toLowerCase();
  const hits = useMemo(() => (campus && q ? (msgs ?? []).filter((m) => !m.deleted && gist(m).toLowerCase().includes(q)).map((m) => m.id).reverse() : []), [campus, q, msgs]);
  const target = hits[Math.min(hit, hits.length - 1)];
  useEffect(() => {
    if (!finding || !target) return;
    const t = window.setTimeout(() => jumpTo(target, true));
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the match changes
  }, [target, finding]);

  const rows = useMemo(() => {
    const q = campus ? "" : find.trim().toLowerCase();
    const list = (msgs ?? []).filter(
      (m) =>
        (view === "chat" || (!m.deleted && m.kind === (view === "files" ? "file" : view === "tasks" ? "task" : "poll"))) &&
        (!q || gist(m).toLowerCase().includes(q)),
    ).slice(-Math.max(room, unreadFrom === null ? 0 : newSince(msgs, unreadFrom) + 30));
    const out: ({ day: string } | { unread: true } | { msg: ChatMessage; first: boolean; last: boolean })[] = [];
    let lastDay = "";
    let marked = false;
    const joins = (a?: ChatMessage, b?: ChatMessage) =>
      !!a && !!b && a.author === b.author && Math.abs(b.createdAt - a.createdAt) < 5 * 60_000 && dayLabel(a.createdAt) === dayLabel(b.createdAt);
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      const d = dayLabel(m.createdAt);
      if (d !== lastDay) {
        out.push({ day: d });
        lastDay = d;
      }
      if (!marked && view === "chat" && !q && unreadFrom !== null && m.author !== me && m.createdAt > unreadFrom && m.createdAt <= openedAt) {
        out.push({ unread: true });
        marked = true;
      }
      out.push({ msg: m, first: !joins(list[i - 1], m), last: !joins(m, list[i + 1]) });
    }
    return out;
  }, [msgs, view, find, unreadFrom, me, room, campus, openedAt]);

  const friendNow = useFriendNow(isGroup ? null : friendId);
  const status = typing.length
    ? isGroup
      ? `${typing.map((u) => people.get(u)?.name?.split(" ")[0] ?? "Someone").join(", ")} typing…`
      : "typing…"
    : isGroup
      ? `${subtitle ?? ""}${online > 0 ? ` · ${online} online` : ""}`
      : online > 0
        ? "online"
        : ((campus ? friendNow : null) ?? subtitle ?? "");

  const { leftAt } = stick;
  const missed = leftAt ? (msgs ?? []).filter((m) => m.createdAt > leftAt && m.author !== me).length : 0;
  // In a group, "@" opens a list of members to mention.
  const mentionAt = isGroup ? /(?:^|\s)@([\p{L}]*)$/u.exec(text) : null;
  const mentionList = mentionAt
    ? [...people.entries()]
        .filter(([id, p]) => id !== me && p.name.toLowerCase().startsWith(mentionAt[1].toLowerCase()))
        .slice(0, 5)
    : [];
  const TABS = [
    ["chat", "Chat"],
    ["files", "Files"],
    ["tasks", "Tasks"],
    ["polls", "Polls"],
  ] as const;

  return (
    <>
    <div
      className={cx("chat-root fixed inset-0 z-50 flex flex-col text-text", leaving ? "chat-out pointer-events-none" : "chat-in")}
      data-theme={paint.dark ? "dark" : "light"}
      {...paint.attrs}
      style={paint.style}
      role="dialog"
      aria-label={`Chat with ${title}`}
      onDragOver={campus ? (e) => e.preventDefault() : undefined}
      onDrop={
        campus
          ? (e) => {
              e.preventDefault();
              if (e.dataTransfer.files.length) dropped([...e.dataTransfer.files]);
            }
          : undefined
      }
    >
      {campus ? (
        <CampusChatHead
          title={title}
          avatar={avatar}
          emoji={emoji}
          isGroup={isGroup}
          friend={friendId ?? null}
          status={status}
          live={typing.length > 0 || (!isGroup && online > 0)}
          online={online > 0}
          muted={!!pref?.muted}
          part={view}
          setPart={setView}
          find={{
            on: finding,
            text: find,
            at: Math.min(hit, Math.max(0, hits.length - 1)),
            of: hits.length,
            set: (t) => {
              setFind(t);
              setHit(0);
            },
            step: (by) => setHit((Math.min(hit, hits.length - 1) + by + hits.length) % Math.max(1, hits.length)),
            open: () => {
              setView("chat");
              setFinding(true);
            },
            close: () => {
              setFinding(false);
              setFind("");
            },
          }}
          onClose={onClose}
          onPhoto={() => setPhoto(true)}
          onInfo={() => setInfo(true)}
          onMute={() => void setThreadPref(thread, { muted: !pref?.muted })}
          onLook={() => setLooking(true)}
          onStarred={() => setStarredOpen(true)}
        />
      ) : (
        <ChatHead TABS={TABS} avatar={avatar} emoji={emoji} find={find} finding={finding} isGroup={isGroup} me={me} onClose={onClose} online={online} pref={pref} setFind={setFind} setFinding={setFinding} setInfo={setInfo} setMenu={setMenu} setPhoto={setPhoto} setView={setView} status={status} thread={thread} title={title} typing={typing} view={view} />
      )}

      {campus && view === "files" && <Media msgs={msgs ?? []} me={me} people={people} />}
      <MessageList hidden={campus && view === "files"} byId={byId} deliveredAll={deliveredAll} inner={stick.inner} field={field} find={find} flash={flash} isGroup={isGroup} jumpTo={jumpTo} lastMine={lastMine} look={look} me={me} msgs={msgs} onScroll={onScroll} openedAt={openedAt} people={people} reactions={reactions} rows={rows} sayHi={campus && view === "chat" && !find ? <Hello name={title} avatar={avatar} emoji={emoji} isGroup={isGroup} onSay={(t) => void say(t)} /> : undefined} scroller={stick.scroller} seenAll={seenAll} setCanEdit={setCanEdit} setHolding={setHolding} setReplyTo={setReplyTo} starSet={starSet} status={status} title={title} typing={typing} view={view} />

      {!stick.atBottom && !(campus && view === "files") && (
        <button
          onClick={() => stick.toBottom(true)}
          aria-label="Jump to latest"
          className="chat-chip anim-pop absolute right-3 bottom-[calc(5rem+var(--sab))] z-10 grid size-11 place-items-center rounded-full"
        >
          <ArrowDown size={20} />
          {missed > 0 && (
            <span className="chat-accent-bg absolute -top-1.5 -right-1 grid h-5 min-w-5 place-items-center rounded-full px-1 text-[11px] font-bold">
              {missed > 99 ? "99+" : missed}
            </span>
          )}
        </button>
      )}

      {campus && view === "files" ? null : campus ? (
        <CampusComposer
          field={field}
          docInput={docInput}
          text={text}
          typed={typed}
          send={() => void send()}
          sendVoice={(v: Voice) => void sendMedia((reply) => sendVoice(thread, v, reply))}
          pickPhotos={setPhotos}
          pickDoc={(f) => void sendDoc(f)}
          onTask={() => setPicking(true)}
          onPoll={() => setPolling(true)}
          voice={voice}
          uploading={uploading}
          quote={editing ?? replyTo}
          editing={!!editing}
          quoteName={replyTo?.author === me ? "You" : (people.get(replyTo?.author ?? "")?.name ?? "Someone")}
          dropQuote={() => {
            setReplyTo(null);
            if (editing) setText(draftOf(thread));
            setEditing(null);
          }}
          mentions={mentionList}
          mention={(name) => {
            typed(text.replace(/@([\p{L}]*)$/u, `@${name} `));
            field.current?.focus();
          }}
        />
      ) : (
        <Composer docInput={docInput} editing={editing} field={field} me={me} mentionList={mentionList} people={people} replyTo={replyTo} send={send} sendDoc={sendDoc} setAdding={setAdding} setEditing={setEditing} setReplyTo={setReplyTo} setText={setText} text={text} typed={typed} uploading={uploading} />
      )}
      {photos && <SendPhotos files={photos} to={title} onSend={sendPhotos} onClose={() => setPhotos(null)} />}

      {/* The ⋮ menu: everything about this chat in one place. */}
      <Sheet open={menu} onClose={() => setMenu(false)} title={title}>
        <div className="overflow-hidden rounded-2xl bg-surface-2">
          <SheetRow icon={Palette} label="Chat theme & wallpaper" onClick={() => { setMenu(false); setLooking(true); }} />
          <SheetRow icon={Star} label={`Starred messages${starred?.length ? ` (${starred.length})` : ""}`} onClick={() => { setMenu(false); setStarredOpen(true); }} />
          <SheetRow icon={Search} label="Search" onClick={() => { setMenu(false); setFinding(true); }} />
          <SheetRow icon={Files} label="Files" onClick={() => { setMenu(false); setView("files"); }} />
          <SheetRow
            icon={pref?.muted ? Bell : BellOff}
            label={pref?.muted ? "Unmute" : "Mute notifications"}
            onClick={() => { setMenu(false); void setThreadPref(thread, { muted: !pref?.muted }); }}
          />
          <SheetRow icon={Info} label={isGroup ? "Group info" : "Contact info"} onClick={() => { setMenu(false); setInfo(true); }} />
        </div>
      </Sheet>

      {looking && <ChatLookSheet open onClose={() => setLooking(false)} appDark={appDark} thread={thread} />}

      <StarredSheet byId={byId} jumpTo={jumpTo} me={me} people={people} setStarredOpen={setStarredOpen} starred={starred} starredOpen={starredOpen} />

      {/* Hold a message: react, reply, copy, forward, star, edit, delete. */}
      {!campus ? (
        <MessageMenu canEdit={canEdit} field={field} holding={holding} isGroup={isGroup} me={me} people={people} seenBy={seenBy} setEditing={setEditing} setForwarding={setForwarding} setHolding={setHolding} setReplyTo={setReplyTo} setReporting={setReporting} setText={setText} starSet={starSet} thread={thread} toast={toast} />
      ) : (
        holding && (
          <Focus
            key={holding.id}
            m={holding}
            mine={holding.author === me}
            mineReact={reactions.get(holding.id)?.find((r) => r.userId === me)?.emoji}
            starred={starSet.has(holding.id)}
            canEdit={canEdit}
            seen={isGroup && holding.author === me && !holding.deleted ? [...seenBy].filter(([, at]) => at >= holding.createdAt).map(([id]) => people.get(id)?.name?.split(" ")[0] ?? "Someone").join(", ") : null}
            onReply={() => {
              setReplyTo(holding);
              field.current?.focus();
            }}
            onForward={() => setForwarding(holding)}
            onEdit={() => {
              setEditing(holding);
              setReplyTo(null);
              setText(holding.body);
              window.setTimeout(() => field.current?.focus(), 50);
            }}
            onReport={() => setReporting(holding)}
            onClose={() => setHolding(null)}
          />
        )
      )}

      <Sheet open={!!reporting} onClose={() => setReporting(null)} title="Report message">
        {reporting && <ReportMessage message={reporting} onDone={() => setReporting(null)} />}
      </Sheet>

      <Sheet open={!!forwarding} onClose={() => setForwarding(null)} title="Forward to">
        <ForwardList
          me={me}
          current={thread}
          onPick={async (to, label) => {
            const m = forwarding;
            setForwarding(null);
            if (!m) return;
            try {
              await forwardMessage(m, to);
              toast.show(`Forwarded to ${label}`);
            } catch (e) {
              toast.show(e instanceof Error ? e.message : "Could not forward.");
            }
          }}
        />
      </Sheet>

      <Sheet open={adding} onClose={() => setAdding(false)} title="Send">
        <div className="grid grid-cols-3 gap-2.5 pb-1">
          {(
            [
              [ListChecks, "Task"],
              [BarChart3, "Poll"],
              [Paperclip, "Document"],
            ] as const
          ).map(([Icon, label]) => (
            <button
              key={label}
              onClick={() => pickAdd(label)}
              className="flex flex-col items-center gap-2 rounded-2xl border-[1.5px] border-card-edge bg-card py-4 text-[13.5px] font-bold active:scale-95"
            >
              <span className="grid size-11 place-items-center rounded-full bg-mess-soft text-mess">
                <Icon size={20} />
              </span>
              {label}
            </button>
          ))}
        </div>
      </Sheet>

      {docAsk && <SendDocSheet key={docAsk.name + docAsk.size + docAsk.lastModified} file={docAsk} thread={thread} onClose={() => setDocAsk(null)} />}
      <Sheet open={polling} onClose={() => setPolling(false)} title="New poll">
        <PollForm
          onSend={async (poll) => {
            setPolling(false);
            try {
              await sendMessage(thread, "", { poll });
            } catch (e) {
              toast.show(e instanceof Error ? e.message : "Could not send the poll.");
            }
          }}
        />
      </Sheet>

      <Sheet open={picking} onClose={() => setPicking(false)} title="Share a task">
        <TaskPicker onPick={(t) => void shareMine(t)} />
      </Sheet>

      {photo && <PhotoViewer name={title} avatar={avatar ?? (isGroup ? null : undefined)} emoji={isGroup ? emoji : null} onClose={() => setPhoto(false)} />}
      {info && (
        <ChatInfo
          thread={thread}
          me={me}
          group={group}
          friendId={friendId}
          title={title}
          avatar={avatar}
          onClose={() => setInfo(false)}
          onShowFiles={() => {
            setInfo(false);
            setView("files");
          }}
          onLeft={() => {
            setInfo(false);
            (onLeft ?? onClose)();
          }}
        />
      )}
    </div>
      {comparing && <ComparePanel friends={acceptedFriends ?? []} startOnSharing onTop onClose={() => setComparing(false)} />}
    </>
  );
}
