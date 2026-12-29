"use client";

import { CalendarDays, ChartNoAxesColumn, DoorOpen, House, ListTodo, MessageCircle, Utensils } from "lucide-react";
import { useCollege } from "@/lib/college";
import { mealsOf } from "@/lib/meals";
import { FRIENDS } from "@/lib/features";
import { useFlags } from "@/lib/telemetry";
import { cx } from "@/components/ui";
import { useMinute } from "./Scene";

const TABS = [
  { href: "/", label: "Today", icon: House },
  { href: "/timetable", label: "Classes", icon: CalendarDays },
  { href: "/attendance", label: "Attend", icon: ChartNoAxesColumn },
  { href: "/cafeteria", label: "Mess", icon: Utensils },
  ...(FRIENDS ? [{ href: "/circle", label: "Friends", icon: MessageCircle }] : []),
  { href: "/tasks", label: "Tasks", icon: ListTodo },
  { href: "/outpass", label: "Outpass", icon: DoorOpen },
];

/** The tab bar: every section one tap away. Mess has a dot while a meal is being served. */
export function Dock({ pathname, tasks, chats }: { pathname: string; tasks: number; chats: number }) {
  const { state } = useCollege();
  const flags = useFlags();
  const t = useMinute();
  const serving = mealsOf(state.camu?.connected ? state.camu.cafeteria?.meals : undefined).some((m) => t >= m.from && t < m.to);
  const tabs = flags.outpass ? TABS : TABS.filter((x) => x.href !== "/outpass");
  return (
    <nav aria-label="Main" className="cp-dock lg:hidden">
      <ul style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
        {tabs.map(({ href, label, icon: Icon }) => {
          const on = href === "/" ? pathname === "/" : pathname.startsWith(href);
          const n = href === "/tasks" ? tasks : href === "/circle" ? chats : 0;
          const meal = href === "/cafeteria" && serving;
          return (
            <li key={href}>
              <a href={href} aria-current={on ? "page" : undefined} aria-label={n ? `${label}, ${n} new` : meal ? "Mess, serving now" : label} className={cx("cp-tab", on && "cp-tab-on")}>
                <span className="cp-tab-pill">
                  <Icon size={21} strokeWidth={on ? 2.5 : 2.1} />
                  {n > 0 && <span className="cp-badge">{n > 9 ? "9+" : n}</span>}
                  {meal && <span className="cp-serving" aria-hidden />}
                </span>
                {label}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
