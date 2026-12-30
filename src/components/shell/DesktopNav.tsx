"use client";

import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { House, Menu, Settings } from "lucide-react";
import { useNeedsAttention } from "@/components/shell/useNeedsAttention";
import { TABS_V3 } from "@/components/shell/tabs";
import { TABS } from "@/components/shell/tabs";
import { cx } from "@/components/ui";
import { useUnreadChats } from "@/lib/chat";
import { db } from "@/lib/db";
import { usePreview } from "@/lib/v3/flags";

/**
 * Desktop/laptop navigation: a proper left sidebar (≥ lg only — phones and
 * tablets keep the bottom TabBar untouched). The hamburger collapses it to an
 * icon rail; the choice is remembered. Same tabs, badges and Settings the app
 * has, so everything is one click from any screen on a big screen.
 */
export function DesktopNav({ pathname }: { pathname: string }) {
  const attention = useNeedsAttention();
  const chats = useUnreadChats();
  const asks = useLiveQuery(() => db.friends.filter((f) => f.status === "pending" && f.theyAsked).count(), []) ?? 0;
  const unread = chats + asks;
  const v3 = usePreview();
  const tabs: { href: string; label: string; icon: typeof House }[] = v3 ? TABS_V3 : TABS;
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem("dockin-nav-collapsed") === "1";
    } catch {
      return false;
    }
  });
  const toggle = () =>
    setCollapsed((c) => {
      const n = !c;
      try {
        localStorage.setItem("dockin-nav-collapsed", n ? "1" : "0");
      } catch {
        /* private mode */
      }
      return n;
    });

  const item = (href: string, label: string, Icon: typeof House, badge: number) => {
    const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
    return (
      <li key={href}>
        <a
          href={href}
          aria-current={active ? "page" : undefined}
          title={collapsed ? label : undefined}
          className={cx(
            "flex items-center gap-3 rounded-xl px-3 py-2.5 text-[14.5px] font-bold transition active:scale-[0.98]",
            collapsed && "justify-center",
            active ? "bg-accent text-white shadow-sm" : "text-muted hover:bg-black/5 dark:hover:bg-white/5",
          )}
        >
          <span className="relative shrink-0">
            <Icon size={21} strokeWidth={active ? 2.4 : 2} />
            {badge > 0 && (
              <span className="absolute -top-1.5 -right-2 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-bold text-white tabular-nums">
                {badge > 9 ? "9+" : badge}
              </span>
            )}
          </span>
          {!collapsed && <span className="truncate">{label}</span>}
        </a>
      </li>
    );
  };

  return (
    <aside
      className={cx(
        "sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-surface-2/60 backdrop-blur lg:flex",
        collapsed ? "w-[4.75rem]" : "w-64",
      )}
    >
      <div className={cx("flex items-center gap-2 px-3 pt-4 pb-2", collapsed && "justify-center")}>
        <button
          onClick={toggle}
          aria-label={collapsed ? "Expand menu" : "Collapse menu"}
          className="grid size-10 shrink-0 place-items-center rounded-xl text-muted transition hover:bg-black/5 active:scale-95 dark:hover:bg-white/5"
        >
          <Menu size={22} />
        </button>
        {!collapsed && <span className="font-display text-[20px] font-extrabold tracking-tight">DockIn</span>}
      </div>
      <nav aria-label="Main" className="flex-1 overflow-y-auto px-2 py-2">
        <ul className="flex flex-col gap-1">
          {tabs.map(({ href, label, icon }) => item(href, label, icon, href === "/tasks" ? attention : href === "/circle" ? unread : 0))}
        </ul>
      </nav>
      <div className="border-t border-line px-2 py-3">
        <ul className="flex flex-col gap-1">{item("/settings", "Settings", Settings, 0)}</ul>
      </div>
    </aside>
  );
}
