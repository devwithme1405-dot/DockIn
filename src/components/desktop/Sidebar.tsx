"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { CalendarDays, Camera, ChartNoAxesColumn, DoorOpen, House, ListTodo, Map as MapIcon, Menu, MessageCircle, Moon, QrCode, Sun } from "lucide-react";
import { useNeedsAttention } from "@/components/shell/useNeedsAttention";
import { Avatar, cx } from "@/components/ui";
import { openMap, useMapOpen } from "@/lib/campus/map/open";
import { snapUi, useSnaps, waiting } from "@/lib/campus/snaps";
import { useChatMe, useUnreadChats } from "@/lib/chat";
import { useCollege } from "@/lib/college";
import { db } from "@/lib/db";
import { FRIENDS } from "@/lib/features";
import { mealsOf } from "@/lib/meals";
import { applyTheme, getProfile, saveProfile } from "@/lib/repo";
import { TAB_SHOWN } from "@/lib/tabs";
import { useFlags } from "@/lib/telemetry";
import { useMinute } from "@/components/campus/Scene";

const SLIM = "dockin-menu";
/** As it was left. Until it is folded or opened by hand, a small laptop starts with the icons. */
const kept = () => {
  try {
    const v = localStorage.getItem(SLIM);
    if (v) return v === "slim";
  } catch {
    /* private mode */
  }
  return window.innerWidth < 1240;
};

/** The laptop's menu: every page one click away, its news on it. The three lines fold it down to icons. */
export function Sidebar({ pathname }: { pathname: string }) {
  const me = useChatMe();
  const tasks = useNeedsAttention();
  const chats = useUnreadChats();
  const asks = useLiveQuery(() => db.friends.filter((f) => f.status === "pending" && f.theyAsked).count(), []) ?? 0;
  const profile = useLiveQuery(() => getProfile(), []);
  const snaps = useSnaps();
  const flags = useFlags();
  const { state } = useCollege();
  const t = useMinute();
  const map = useMapOpen();
  const [slim, setSlim] = useState(kept);
  const dark = profile?.theme === "dark" || (profile?.theme === "system" && typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches);

  useEffect(() => {
    document.documentElement.dataset.rail = slim ? "slim" : "full";
  }, [slim]);
  const fold = () => {
    setSlim(!slim);
    try {
      localStorage.setItem(SLIM, slim ? "full" : "slim");
    } catch {
      /* private mode */
    }
  };
  // Another page was asked for: the map makes way.
  useEffect(() => {
    const away = () => openMap(false);
    window.addEventListener(TAB_SHOWN, away);
    return () => window.removeEventListener(TAB_SHOWN, away);
  }, []);

  const serving = mealsOf(state.camu?.connected ? state.camu.cafeteria?.meals : undefined).some((m) => t >= m.from && t < m.to);
  const fresh = me ? waiting(snaps, me).length : 0;
  const inside = (label: string, Icon: typeof House, n: number, note?: string) => (
    <>
      <span className="relative shrink-0">
        <Icon size={21} strokeWidth={2.2} />
        {slim && n > 0 && <span className="cp-badge">{n > 9 ? "9+" : n}</span>}
      </span>
      {!slim && <span className="min-w-0 flex-1 truncate text-left">{label}</span>}
      {!slim && n > 0 && <span className="cd-count">{n > 99 ? "99+" : n}</span>}
      {!slim && !n && note && <span className="cd-note">{note}</span>}
    </>
  );
  const page = (href: string, label: string, icon: typeof House, n = 0, note?: string) => {
    const on = !map && (href === "/" ? pathname === "/" : pathname.startsWith(href));
    return (
      <li>
        <a href={href} title={slim ? label : undefined} aria-label={n ? `${label}, ${n} new` : label} aria-current={on ? "page" : undefined} className={cx("cd-link", on && "cd-link-on")} onClick={() => openMap(false)}>
          {inside(label, icon, n, note)}
        </a>
      </li>
    );
  };
  const act = (label: string, icon: typeof House, go: () => void, on = false, n = 0): ReactNode => (
    <li>
      <button type="button" title={slim ? label : undefined} aria-label={label} aria-pressed={on} className={cx("cd-link", on && "cd-link-on")} onClick={go}>
        {inside(label, icon, n)}
      </button>
    </li>
  );

  return (
    <aside className="cd-rail">
      <div className="cd-brand">
        <button type="button" onClick={fold} aria-label={slim ? "Open the menu" : "Fold the menu"} aria-expanded={!slim} className="cd-burger">
          <Menu size={22} />
        </button>
        {!slim && <b>DockIn</b>}
      </div>
      <nav aria-label="Main" className="cd-nav">
        <ul>
          {page("/", "Today", House)}
          {page("/timetable", "Classes", CalendarDays)}
          {page("/attendance", "Attendance", ChartNoAxesColumn)}
          {FRIENDS && page("/circle", "Friends", MessageCircle, chats + asks)}
          {page("/tasks", "Tasks", ListTodo, tasks)}
          {page("/cafeteria", "Mess", QrCode, 0, serving ? "Open" : undefined)}
          {flags.outpass && page("/outpass", "Outpass", DoorOpen)}
        </ul>
        {FRIENDS && (
          <ul>
            {flags.map && act("Campus map", MapIcon, () => openMap(true), map)}
            {me && snaps.problem !== "setup" && act("Snap", Camera, () => (fresh ? snapUi({ kind: "view", ids: waiting(snaps, me).map((s) => s.id) }) : snapUi({ kind: "camera" })), false, fresh)}
          </ul>
        )}
      </nav>
      <div className="cd-foot">
        <button
          type="button"
          className="cd-link"
          title={slim ? (dark ? "Light mode" : "Dark mode") : undefined}
          aria-label={dark ? "Light mode" : "Dark mode"}
          onClick={() => {
            const next = dark ? "light" : "dark";
            applyTheme(next);
            void saveProfile({ theme: next });
          }}
        >
          {inside(dark ? "Light mode" : "Dark mode", dark ? Sun : Moon, 0)}
        </button>
        <a href="/settings" title={slim ? "Profile and settings" : undefined} aria-label="Profile and settings" aria-current={pathname.startsWith("/settings") ? "page" : undefined} className={cx("cd-link cd-me", pathname.startsWith("/settings") && !map && "cd-link-on")} onClick={() => openMap(false)}>
          <Avatar name={profile?.name || "You"} avatar={profile?.avatar} size={36} />
          {!slim && (
            <span className="min-w-0 flex-1 text-left">
              <b className="block truncate">{profile?.name || "You"}</b>
              <small className="block truncate">{profile?.roll || "Profile and settings"}</small>
            </span>
          )}
        </a>
      </div>
    </aside>
  );
}
