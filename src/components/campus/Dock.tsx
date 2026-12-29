"use client";

import { CalendarDays, Grip, House, MessageCircle, ListTodo, QrCode } from "lucide-react";
import { useCollege } from "@/lib/college";
import { mealsOf } from "@/lib/meals";
import { FRIENDS } from "@/lib/features";
import { cx } from "@/components/ui";
import { useMinute } from "./Scene";

const TABS = [
  { href: "/", label: "Today", icon: House },
  { href: "/timetable", label: "Classes", icon: CalendarDays },
  { href: "/attendance", label: "Attend", icon: Grip },
  ...(FRIENDS ? [{ href: "/circle", label: "Friends", icon: MessageCircle }] : []),
  { href: "/tasks", label: "Tasks", icon: ListTodo },
];

/**
 * The tab bar. The mess pass has a button of its own, because at the counter
 * nobody should have to look for it; it lights up while a meal is on.
 */
export function Dock({ pathname, tasks, chats }: { pathname: string; tasks: number; chats: number }) {
  const { state } = useCollege();
  const t = useMinute();
  const serving = mealsOf(state.camu?.connected ? state.camu.cafeteria?.meals : undefined).some((m) => t >= m.from && t < m.to);
  const mess = pathname.startsWith("/cafeteria");
  return (
    <nav aria-label="Main" className="cp-dock lg:hidden">
      <ul className="cp-dock-tabs" style={{ gridTemplateColumns: `repeat(${TABS.length}, minmax(0, 1fr))` }}>
        {TABS.map(({ href, label, icon: Icon }) => {
          const on = href === "/" ? pathname === "/" : pathname.startsWith(href);
          const n = href === "/tasks" ? tasks : href === "/circle" ? chats : 0;
          return (
            <li key={href}>
              <a href={href} aria-current={on ? "page" : undefined} aria-label={n ? `${label}, ${n} new` : label} className={cx("cp-tab", on && "cp-tab-on")}>
                <span className="relative">
                  <Icon size={21} strokeWidth={2.2} />
                  {n > 0 && <span className="cp-badge">{n > 9 ? "9+" : n}</span>}
                </span>
                {label}
              </a>
            </li>
          );
        })}
      </ul>
      <a href="/cafeteria" aria-current={mess ? "page" : undefined} aria-label="Mess pass and menu" className={cx("cp-key", mess ? "cp-tab-on" : serving && "cp-key-now")}>
        <QrCode size={23} strokeWidth={2.2} />
        Mess
      </a>
    </nav>
  );
}
