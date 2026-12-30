"use client";

import { useEffect } from "react";
import dynamic from "next/dynamic";
import { useCampus } from "@/lib/campus/flag";
import { pullSnaps, useSnapUi } from "@/lib/campus/snaps";
import { FRIENDS } from "@/lib/features";
import { useChatMe } from "@/lib/chat";
import { TAB_SHOWN } from "@/lib/tabs";
import { Snow, useSeason } from "./Season";

const SnapLayer = dynamic(() => import("./Snaps"), { ssr: false });

/** What lies over every campus screen: the snow at New Year, the snap camera and viewer. Nothing at all in the everyday look. */
export function CampusLayer({ onTab }: { onTab: boolean }) {
  const campus = useCampus();
  return campus ? <Layer onTab={onTab} /> : null;
}

function Layer({ onTab }: { onTab: boolean }) {
  const season = useSeason();
  const ui = useSnapUi();
  const me = useChatMe();
  // Snaps are asked for when the app opens, comes back, or a tab is shown.
  useEffect(() => {
    if (!me || !FRIENDS) return;
    const ask = () => void (document.hidden || pullSnaps(me, 45_000));
    ask();
    document.addEventListener("visibilitychange", ask);
    window.addEventListener(TAB_SHOWN, ask);
    return () => {
      document.removeEventListener("visibilitychange", ask);
      window.removeEventListener(TAB_SHOWN, ask);
    };
  }, [me]);
  useEffect(() => {
    const root = document.documentElement;
    if (season) root.dataset.season = season;
    return () => void delete root.dataset.season;
  }, [season]);
  return (
    <>
      {season === "newyear" && onTab && !ui && <Snow />}
      {ui && <SnapLayer />}
    </>
  );
}
