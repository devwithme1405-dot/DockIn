"use client";

import { useMemo } from "react";
import { useMinute } from "@/components/campus/Scene";
import { dayClosure } from "@/lib/calendar";
import { clock } from "@/lib/campus/day";
import { termsNow } from "@/lib/campus/semester";
import { useCollege } from "@/lib/college";
import { toDateStr } from "@/lib/dates";
import { freeNow } from "@/lib/freeNow";
import { type FriendStatsData, useFriendStats } from "@/lib/friendStats";
import { useEvents } from "@/lib/hooks";

/** "In class till 3:15 pm", for a friend who shares their day; nothing outside college hours, when it says nothing. */
export function useFriendNow(id: string | null | undefined): string | null {
  const t = useMinute();
  const s = useFriendStats()?.get(id ?? "") ?? null;
  const events = useEvents();
  const { state } = useCollege();
  const today = toDateStr();
  return useMemo(() => {
    if (!s || t < 480 || t >= 1080 || dayClosure(events ?? [], today) || today > termsNow(today, state.camu?.periods).now.end) return null;
    const r = freeNow<{ s: FriendStatsData | null }>([{ s }], today, t).rows[0];
    if (!r?.slots?.length) return null;
    return r.current ? `In class till ${clock(r.current.b)}` : r.next ? `Free till ${clock(r.next.a)}` : "Done with classes";
  }, [s, t, events, today, state.camu?.periods]);
}
