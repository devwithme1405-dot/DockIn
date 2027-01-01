import { Activity, ChartNoAxesColumn, House, type LucideIcon, Radio, Send, ShieldCheck, SlidersHorizontal, TrendingUp, Users } from "lucide-react";
import type { Page } from "./route";

export interface NavItem {
  page: Page;
  label: string;
  icon: LucideIcon;
  /** Other words one might look for it by. */
  also: string;
}
export const NAV: [string, NavItem[]][] = [
  ["", [
    { page: "home", label: "Home", icon: House, also: "overview dashboard command numbers" },
    { page: "live", label: "Live", icon: Radio, also: "online now feed happening" },
  ]],
  ["People", [
    { page: "students", label: "Students", icon: Users, also: "users search list export csv" },
    { page: "safety", label: "Safety", icon: ShieldCheck, also: "reports trust fake suspicious disputes suspended ban" },
  ]],
  ["Reach", [{ page: "notify", label: "Notify", icon: Send, also: "push notification banner announcement message" }]],
  ["Product", [
    { page: "growth", label: "Growth", icon: TrendingUp, also: "retention funnel churn cohorts" },
    { page: "usage", label: "Usage", icon: ChartNoAxesColumn, also: "features outpass lms chat snaps map" },
  ]],
  ["System", [
    { page: "health", label: "Health", icon: Activity, also: "errors crashes versions server downloads links" },
    { page: "control", label: "Control", icon: SlidersHorizontal, also: "switches flags team moderators log settings" },
  ]],
];
export const ALL = NAV.flatMap(([, items]) => items);
/** What is one tap away on a phone; the rest is under More. */
export const THUMB: Page[] = ["home", "students", "safety", "notify"];
