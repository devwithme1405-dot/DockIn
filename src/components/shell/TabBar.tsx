"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { House } from "lucide-react";
import { useNeedsAttention } from "@/components/shell/useNeedsAttention";
import { Dock } from "@/components/campus/Dock";
import { TABS } from "@/components/shell/tabs";
import { TABS_V3 } from "@/components/shell/tabs";
import { cx } from "@/components/ui";
import { useCampus } from "@/lib/campus/flag";
import { useUnreadChats } from "@/lib/chat";
import { db } from "@/lib/db";
import { usePreview } from "@/lib/v3/flags";

export function TabBar({ pathname }: { pathname: string }) {
  const attention = useNeedsAttention();
  const chats = useUnreadChats();
  const asks = useLiveQuery(() => db.friends.filter((f) => f.status === "pending" && f.theyAsked).count(), []) ?? 0;
  const unread = chats + asks;
  const v3 = usePreview();
  const campus = useCampus();
  const tabs: { href: string; label: string; icon: typeof House; raised?: boolean }[] = v3 ? TABS_V3 : TABS;
  if (campus) return <Dock pathname={pathname} tasks={attention} chats={unread} />;
  return (
    // A strip of stitched leather floating over the page; the current tab is a
    // glowing orange tile, the way a lit key looks on a desk.
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-md px-3 pb-[max(0.625rem,var(--sab))] lg:hidden"
    >
      <ul
        className={cx(
          "glass-nav grid h-[70px] items-center gap-0.5 rounded-[26px] px-1.5",
          tabs.length > 5 ? "grid-cols-6" : "grid-cols-5",
        )}
      >
        {tabs.map(({ href, label, icon: Icon, raised }) => {
          const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
          if (raised) {
            const badge = unread;
            return (
              <li key={href} className="relative z-[2] flex justify-center">
                <a href={href} aria-current={active ? "page" : undefined} aria-label={badge ? `${label}, ${badge} new` : label} className="nav-raised-wrap">
                  <span className={cx("nav-raised", active && "nav-raised-on")}>
                    <Icon size={24} strokeWidth={2.3} />
                    {badge > 0 && (
                      <span className="absolute -top-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full border-2 border-[#6c3416] bg-danger px-1 text-[10.5px] font-bold text-white tabular-nums">
                        {badge > 9 ? "9+" : badge}
                      </span>
                    )}
                  </span>
                  <span className={cx("mt-0.5 text-[9.5px] font-bold tracking-[0.01em]", active ? "text-white" : "text-[#f6dcbd]/85")}>{label}</span>
                </a>
              </li>
            );
          }
          return (
            <li key={href} className="relative z-[1]">
              {/* A plain link: the shell turns the tap into an instant tab switch. */}
              <a
                href={href}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "flex h-[54px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-[16px] text-[9.5px] font-bold tracking-[0.01em] transition-[color,transform] duration-200 active:scale-95",
                  active ? "tab-glow" : "text-[#f6dcbd]/85",
                )}
              >
                <Tab label={label} icon={Icon} active={active} badge={href === "/tasks" ? attention : href === "/circle" ? unread : 0} />
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/**
 * The inside of a tab. There is no "loading" state any more, and no timer that
 * reloads the page if a tab is slow — a tab switch has nothing to wait for.
 */
function Tab({
  label,
  icon: Icon,
  active,
  badge,
}: {
  label: string;
  icon: typeof House;
  active: boolean;
  badge: number;
}) {
  return (
    <>
      <span className="relative">
        <Icon size={21} strokeWidth={active ? 2.4 : 2} />
        {badge > 0 && (
          <span
            className="absolute -top-1.5 -right-2.5 grid h-4 min-w-4 place-items-center rounded-full border border-[#6c3416] bg-danger px-1 text-[10px] font-bold text-white tabular-nums"
            aria-label={`${badge} need attention`}
          >
            {badge > 9 ? "9+" : badge}
          </span>
        )}
      </span>
      <span className="max-w-full truncate px-0.5">{label}</span>
    </>
  );
}
