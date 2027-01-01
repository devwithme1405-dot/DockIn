"use client";

import { type ComponentProps, useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useCampus } from "@/lib/campus/flag";
import { pullSnaps, useSnapUi } from "@/lib/campus/snaps";
import { FRIENDS } from "@/lib/features";
import { directThread, useChatMe } from "@/lib/chat";
import { openMap, useMapOpen } from "@/lib/campus/map/open";
import { useBackClose } from "@/lib/backClose";
import { useFriends } from "@/lib/hooks";
import { goTab, TAB_SHOWN } from "@/lib/tabs";
import { useFlags } from "@/lib/telemetry";
import { MapOpening } from "./MapOpening";
import { Snow, useSeason } from "./Season";

const CampusMap = dynamic(
  () => import("./CampusMap").then((m) => m.CampusMap),
  { ssr: false },
);
const SnapLayer = dynamic(() => import("./Snaps"), { ssr: false });

/** The map and the clouds over it, which are there from the tap on, also while the map itself is still being fetched. */
function MapScreen(props: Omit<ComponentProps<typeof CampusMap>, "shown" | "onDrawn">) {
  useBackClose(true, props.onClose);
  const [drawn, setDrawn] = useState(false);
  const [shown, setShown] = useState(false);
  return (
    <>
      <CampusMap {...props} shown={shown} onDrawn={useCallback(() => setDrawn(true), [])} />
      <MapOpening drawn={drawn} onPart={useCallback(() => setShown(true), [])} onClose={props.onClose} />
    </>
  );
}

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
    const came = () => void pullSnaps(me);
    window.addEventListener("dockin:snap", came);
    // The camera screen is fetched while nobody is waiting for it.
    const calm = window.setTimeout(() => void import("./Snaps"), 4000);
    return () => {
      window.clearTimeout(calm);
      window.removeEventListener("dockin:snap", came);
      document.removeEventListener("visibilitychange", ask);
      window.removeEventListener(TAB_SHOWN, ask);
    };
  }, [me]);
  useEffect(() => {
    const root = document.documentElement;
    if (season) root.dataset.season = season;
    return () => void delete root.dataset.season;
  }, [season]);
  const map = useMapOpen();
  const flags = useFlags();
  const friends = useFriends();
  return (
    <>
      {map && flags.map && me && FRIENDS && (
        <MapScreen
          friends={(friends ?? []).filter((f) => f.status === "accepted")}
          me={me}
          onClose={() => openMap(false)}
          onChat={(id) => {
            openMap(false);
            goTab(`/circle?chat=${encodeURIComponent(directThread(me, id))}`);
          }}
        />
      )}
      {season === "newyear" && onTab && !ui && !map && <Snow />}
      {ui && <SnapLayer />}
    </>
  );
}
