"use client";

import { useEffect } from "react";
import { ChevronRight, Map as MapIcon } from "lucide-react";
import { pullMap, useMap } from "@/lib/campus/map/people";
import { goTab } from "@/lib/tabs";

/** The way into the campus map, on top of Friends. */
export function MapCard({ me, onOpen }: { me: string | null; onOpen: () => void }) {
  const { rows, mine } = useMap();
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

/** The same, on Today. */
export function MapShort() {
  return (
    <button type="button" className="cp-short col-span-full bg-[#d8edc9] text-[#1c3a12]" onClick={() => goTab("/circle?map=1")}>
      <MapIcon size={26} strokeWidth={2.1} />
      <span>
        <b>Campus map</b>
        <small>See where your friends are</small>
      </span>
    </button>
  );
}
