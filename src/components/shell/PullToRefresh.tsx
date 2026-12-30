"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDown, RefreshCw } from "lucide-react";
import { cx, useToast } from "@/components/ui";
import { getSupabase } from "@/lib/supabase";
import { pullChat } from "@/lib/chat";
import { syncCollege } from "@/lib/college";
import { isOffline } from "@/lib/net";
import { pullSocial } from "@/lib/social";
import { flushNow } from "@/lib/sync";
import { checkVersion, takeNewVersion } from "@/lib/webApp";
import { linkNow } from "@/lib/camu/web";
import { fetchHistory } from "@/lib/v3/passHistory";

/** Pulled this far (after the drag's resistance) it refreshes on letting go. */
const ENOUGH = 64;
const FAR = 96;

/** Everything a student could mean by "refresh", together. One failing does not stop the rest. */
async function refreshAll(userId: string | null): Promise<void> {
  const sb = getSupabase();
  const all: (Promise<unknown> | null)[] = [checkVersion()];
  if (sb && userId) all.push(syncCollege(), flushNow(sb, userId), pullChat(), pullSocial(), linkNow()?.linked ? fetchHistory() : null);
  // Never spin for ever on a dead line.
  await Promise.race([Promise.allSettled(all), new Promise((r) => setTimeout(r, 25_000))]);
}

/**
 * Web / iPhone: pull the page down to refresh. A web app on the home screen has
 * no browser bar, so without this there was no way to ask for fresh data. Only
 * the small round sign moves; the page itself stays where it is.
 */
export function PullToRefresh({ userId }: { userId: string | null }) {
  const toast = useToast();
  const [pull, setPull] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const at = useRef({ pull: 0, spinning: false });

  useEffect(() => {
    let from: { x: number; y: number } | null = null;
    const show = (v: number) => {
      at.current.pull = v;
      setPull(v);
    };
    const start = (e: TouchEvent) => {
      const t = e.target as Element | null;
      from = e.touches.length === 1 && window.scrollY <= 0 && !at.current.spinning && !t?.closest('[role="dialog"], input, textarea, [data-nopull]') ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
    };
    const move = (e: TouchEvent) => {
      if (!from) return;
      const dy = e.touches[0].clientY - from.y;
      // Sideways, upwards or already scrolling: not a pull.
      if (e.touches.length > 1 || window.scrollY > 0 || (at.current.pull === 0 && (dy < 0 || Math.abs(e.touches[0].clientX - from.x) > dy))) {
        from = null;
        if (at.current.pull) show(0);
        return;
      }
      show(dy < 10 ? 0 : Math.min(FAR, (dy - 10) * 0.45));
    };
    const end = () => {
      if (!from) return;
      from = null;
      if (at.current.pull < ENOUGH) return show(0);
      if (isOffline()) {
        show(0);
        toast.show("You're offline. This needs internet.");
        return;
      }
      show(ENOUGH);
      at.current.spinning = true;
      setSpinning(true);
      void refreshAll(userId).then(() => {
        at.current.spinning = false;
        setSpinning(false);
        show(0);
        takeNewVersion();
      });
    };
    const cancel = () => {
      from = null;
      if (!at.current.spinning) show(0);
    };
    document.addEventListener("touchstart", start, { passive: true });
    document.addEventListener("touchmove", move, { passive: true });
    document.addEventListener("touchend", end);
    document.addEventListener("touchcancel", cancel);
    return () => {
      document.removeEventListener("touchstart", start);
      document.removeEventListener("touchmove", move);
      document.removeEventListener("touchend", end);
      document.removeEventListener("touchcancel", cancel);
    };
  }, [userId, toast]);

  if (!pull && !spinning) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[var(--sat-real,0px)] z-[45] flex justify-center" role="status" aria-label={spinning ? "Refreshing" : undefined}>
      <span className={cx("grid size-10 place-items-center rounded-full bg-card text-accent shadow-[0_4px_14px_-4px_rgb(0_0_0/0.35)] ring-1 ring-line", (spinning || !pull) && "transition-transform duration-200")} style={{ transform: `translateY(${pull - 40}px)`, opacity: Math.min(1, pull / 30) }}>
        {spinning ? <RefreshCw size={18} className="animate-spin" /> : <ArrowDown size={18} className="transition-transform duration-150" style={{ transform: pull >= ENOUGH ? "rotate(180deg)" : "none" }} />}
      </span>
    </div>
  );
}
