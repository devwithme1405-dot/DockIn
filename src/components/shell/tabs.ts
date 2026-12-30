"use client";

import { CalendarDays, ChartNoAxesColumn, House, MessagesSquare, SquareCheckBig, UsersRound, UtensilsCrossed } from "lucide-react";
import { FRIENDS } from "@/lib/features";

export const TABS = [
  { href: "/", label: "Today", icon: House },
  { href: "/attendance", label: "Attendance", icon: ChartNoAxesColumn },
  { href: "/timetable", label: "Timetable", icon: CalendarDays },
  { href: "/cafeteria", label: "Cafeteria", icon: UtensilsCrossed },
  { href: "/tasks", label: "Tasks", icon: SquareCheckBig },
  ...(FRIENDS ? [{ href: "/circle", label: "Friends", icon: UsersRound }] : []),
];

/** DockIn 3 (preview): Friends moves to the middle as a raised chat button. */
export const TABS_V3 = [
  { href: "/", label: "Today", icon: House },
  { href: "/attendance", label: "Attendance", icon: ChartNoAxesColumn },
  { href: "/timetable", label: "Timetable", icon: CalendarDays },
  ...(FRIENDS ? [{ href: "/circle", label: "Friends", icon: MessagesSquare, raised: true }] : []),
  { href: "/cafeteria", label: "Cafeteria", icon: UtensilsCrossed },
  { href: "/tasks", label: "Tasks", icon: SquareCheckBig },
];
