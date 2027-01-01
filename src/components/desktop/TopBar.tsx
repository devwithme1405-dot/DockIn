"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, CalendarDays, ChartNoAxesColumn, DoorOpen, House, ListTodo, MapPin, MessageCircle, QrCode, RefreshCw, Search, Settings } from "lucide-react";
import { Avatar, cx, useToast } from "@/components/ui";
import { openMap } from "@/lib/campus/map/open";
import { searchPlaces } from "@/lib/campus/map/places";
import { directThread, useChatMe } from "@/lib/chat";
import { syncCollege, useAttendanceData, useCollege } from "@/lib/college";
import { fmtDay, toDateStr } from "@/lib/dates";
import { FRIENDS } from "@/lib/features";
import { useFriends, useTasks } from "@/lib/hooks";
import { leaveLayers } from "@/lib/backClose";
import { goTab } from "@/lib/tabs";
import { flagsNow } from "@/lib/telemetry";

/** To another page, out of whatever is open now. */
const leaveFor = (url: string) => leaveLayers(() => goTab(url));
const PAGES = [
  { href: "/", name: "Today", also: "home", icon: House },
  { href: "/timetable", name: "Classes", also: "timetable calendar trips holidays", icon: CalendarDays },
  { href: "/attendance", name: "Attendance", also: "skips semester subjects", icon: ChartNoAxesColumn },
  { href: "/circle", name: "Friends", also: "chat groups", icon: MessageCircle },
  { href: "/tasks", name: "Tasks", also: "to-do assignments exams lms", icon: ListTodo },
  { href: "/cafeteria", name: "Mess", also: "food menu qr pass cafeteria", icon: QrCode },
  { href: "/outpass", name: "Outpass", also: "leave day out", icon: DoorOpen },
  { href: "/settings", name: "Profile", also: "settings theme account log out", icon: Settings },
];

interface Hit {
  id: string;
  name: string;
  what: string;
  icon: React.ReactNode;
  go: () => void;
}

/** The laptop's top bar: where you are, one box that finds anything, and a fresh look at MyCamu. */
export function TopBar({ pathname }: { pathname: string }) {
  const page = PAGES.find((p) => (p.href === "/" ? pathname === "/" : pathname.startsWith(p.href)));
  const toast = useToast();
  const { state } = useCollege();
  const [busy, setBusy] = useState(false);
  async function refresh() {
    setBusy(true);
    await syncCollege(true).catch(() => {});
    setBusy(false);
    toast.show("Checked MyCamu");
  }
  return (
    <header className="cd-top">
      <div className="min-w-0 flex-1">
        <p className="truncate text-[21px] leading-tight font-bold tracking-[-0.025em]">{page?.name ?? "DockIn"}</p>
        <p className="truncate text-[13.5px] text-muted">{fmtDay(toDateStr())}</p>
      </div>
      <Finder />
      <div className="flex flex-1 justify-end gap-2">
        {state.camu?.connected && (
          <button type="button" className="cd-round" onClick={() => void refresh()} disabled={busy} aria-label="Refresh from MyCamu" title="Refresh from MyCamu">
            <RefreshCw size={19} strokeWidth={2.2} className={busy ? "animate-spin" : ""} />
          </button>
        )}
      </div>
    </header>
  );
}

function Finder() {
  const me = useChatMe();
  const friends = useFriends();
  const tasks = useTasks();
  const { data } = useAttendanceData(75);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const box = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLDivElement>(null);

  // Ctrl K, Cmd K or "/" from anywhere.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const typing = (e.target as Element | null)?.matches?.("input, textarea, select, [contenteditable='true']");
      if ((e.key.toLowerCase() === "k" && (e.ctrlKey || e.metaKey)) || (e.key === "/" && !typing)) {
        e.preventDefault();
        box.current?.focus();
        box.current?.select();
      }
    };
    const away = (e: PointerEvent) => {
      if (root.current?.contains(e.target as Node)) return;
      setOpen(false);
      setQ("");
    };
    window.addEventListener("keydown", key);
    window.addEventListener("pointerdown", away);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("pointerdown", away);
    };
  }, []);

  const hits = useMemo<Hit[]>(() => {
    const w = q.trim().toLowerCase();
    const has = (s: string) => s.toLowerCase().includes(w);
    const pages = PAGES.filter((p) => (FRIENDS || p.href !== "/circle") && (!w || has(p.name) || has(p.also))).map((p): Hit => ({ id: p.href, name: p.name, what: "Page", icon: <p.icon size={18} />, go: () => leaveFor(p.href) }));
    if (!w) return pages;
    const people = me && FRIENDS ? (friends ?? []).filter((f) => f.status === "accepted" && has(f.name)).slice(0, 5).map((f): Hit => ({ id: f.id, name: f.name, what: "Open chat", icon: <Avatar name={f.name} avatar={f.avatar} size={26} />, go: () => leaveFor(`/circle?chat=${encodeURIComponent(directThread(me, f.id))}`) })) : [];
    const subs = (data?.stats ?? []).filter((s) => has(s.subject.name) || has(s.subject.code)).slice(0, 4).map((s): Hit => ({ id: s.subject.id, name: s.subject.name, what: s.summary.pct === null ? "Subject" : `${Math.floor(s.summary.pct)}% attendance`, icon: <BookOpen size={18} />, go: () => leaveFor("/attendance") }));
    const todo = (tasks ?? []).filter((t) => !t.done && has(t.title)).slice(0, 4).map((t): Hit => ({ id: t.id, name: t.title, what: t.dueDate ? `Due ${fmtDay(t.dueDate)}` : "Task", icon: <ListTodo size={18} />, go: () => leaveFor("/tasks") }));
    const places = FRIENDS && flagsNow().map ? searchPlaces(w).slice(0, 5).map((p): Hit => ({ id: `at-${p.id}`, name: p.name, what: "On the map", icon: <MapPin size={18} />, go: () => openMap(true, p.id) })) : [];
    return [...pages, ...people, ...subs, ...todo, ...places].slice(0, 12);
  }, [q, me, friends, data, tasks]);

  const pick = (h: Hit | undefined) => {
    if (!h) return;
    setOpen(false);
    setQ("");
    box.current?.blur();
    h.go();
  };
  return (
    <div ref={root} className="cd-find" role="search">
      <Search size={18} strokeWidth={2.4} className="shrink-0 text-muted" />
      <input
        ref={box}
        value={q}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQ(e.target.value);
          setAt(0);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setAt((n) => (n + (e.key === "ArrowDown" ? 1 : hits.length - 1)) % Math.max(1, hits.length));
          } else if (e.key === "Enter") pick(hits[at]);
          else if (e.key === "Escape") {
            setOpen(false);
            setQ("");
            e.currentTarget.blur();
          }
        }}
        placeholder="Search friends, tasks, subjects, places"
        aria-label="Search DockIn"
        autoComplete="off"
      />
      <kbd>Ctrl K</kbd>
      {open && (
        <ul className="cd-hits" role="listbox" aria-label="Results">
          {hits.map((h, i) => (
            <li key={h.id} role="option" aria-selected={i === at}>
              <button type="button" className={cx(i === at && "on")} onPointerEnter={() => setAt(i)} onClick={() => pick(h)}>
                <i>{h.icon}</i>
                <span className="min-w-0 flex-1 truncate">{h.name}</span>
                <small>{h.what}</small>
              </button>
            </li>
          ))}
          {!hits.length && <li className="px-4 py-3.5 text-muted">Nothing by that name</li>}
        </ul>
      )}
    </div>
  );
}
