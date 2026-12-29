"use client";

import { CalendarDays, ChartNoAxesColumn, DoorOpen, House, ListTodo, MessageCircle, QrCode } from "lucide-react";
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
  ...(FRIENDS ? [{ href: "/circle", label: "Friends", icon: MessageCircle }] : []),
  { href: "/tasks", label: "Tasks", icon: ListTodo },
];
/** The two you open in a hurry, at a counter or a gate: a pill of their own. */
const KEYS = [
  { href: "/cafeteria", label: "Mess", icon: QrCode },
  { href: "/outpass", label: "Outpass", icon: DoorOpen },
];

/** The tab bar. Mess has a dot while a meal is being served. */
export function Dock({ pathname, tasks, chats }: { pathname: string; tasks: number; chats: number }) {
  const { state } = useCollege();
  const flags = useFlags();
  const t = useMinute();
  const serving = mealsOf(state.camu?.connected ? state.camu.cafeteria?.meals : undefined).some((m) => t >= m.from && t < m.to);
  const row = (list: typeof TABS, cls: string) => (
    <ul className={cls} style={{ gridTemplateColumns: `repeat(${list.length}, minmax(0, 1fr))` }}>
      {list.map(({ href, label, icon: Icon }) => {
        const on = href === "/" ? pathname === "/" : pathname.startsWith(href);
        const n = href === "/tasks" ? tasks : href === "/circle" ? chats : 0;
        const meal = href === "/cafeteria" && serving;
        return (
          <li key={href}>
            <a href={href} aria-current={on ? "page" : undefined} aria-label={n ? `${label}, ${n} new` : meal ? "Mess, serving now" : label} className={cx("cp-tab", on && "cp-tab-on")}>
              <span className="relative">
                <Icon size={21} strokeWidth={2.2} />
                {n > 0 && <span className="cp-badge">{n > 9 ? "9+" : n}</span>}
                {meal && <span className="cp-serving" aria-hidden />}
              </span>
              {label}
            </a>
          </li>
        );
      })}
    </ul>
  );
  return (
    <nav aria-label="Main" className="cp-dock lg:hidden">
      {row(TABS, "cp-dock-tabs")}
      {row(flags.outpass ? KEYS : KEYS.slice(0, 1), "cp-dock-keys")}
    </nav>
  );
}
