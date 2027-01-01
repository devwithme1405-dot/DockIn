"use client";

import { useEffect } from "react";
import { ChevronRight } from "lucide-react";
import { pullMap, useMap } from "@/lib/campus/map/people";
import { useFlags } from "@/lib/telemetry";

/** The way into the campus map, on top of Friends. */
export function MapCard({ me, onOpen }: { me: string | null; onOpen: () => void }) {
  const { rows, mine } = useMap();
  const { map } = useFlags();
  useEffect(() => {
    if (me) void pullMap(me, 120_000);
  }, [me]);
  // Friends is open and the phone is idle: get the campus ready, so the tap finds it built.
  useEffect(() => {
    const calm = window.requestIdleCallback ?? ((f: () => void) => window.setTimeout(f, 200));
    const id = window.setTimeout(() => calm(() => void import("@/lib/campus/map/engine").then((e) => e.warm(4)).catch(() => {})), 1500);
    return () => window.clearTimeout(id);
  }, []);
  // The server leaves out a place whose time is up.
  const seen = rows.filter((r) => r.place || r.x !== null).length;
  if (!map) return null;
  return (
    <button type="button" className="cm-card" onClick={onOpen}>
      <span>
        <b>Campus map</b>
        <small>{seen ? `${seen} ${seen === 1 ? "friend" : "friends"} on campus now` : mine ? "Tap a place and say you're here" : "See where your friends are"}</small>
      </span>
      <ChevronRight size={22} strokeWidth={2.4} />
    </button>
  );
}
