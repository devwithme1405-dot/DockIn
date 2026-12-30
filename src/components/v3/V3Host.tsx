"use client";

import dynamic from "next/dynamic";
import { usePreview } from "@/lib/v3/flags";
import { useV3Screens } from "@/lib/v3/ui";

/** Its own file, fetched with the other tabs just after the start (TabHost). */
const Outpass = dynamic(() => import("./Outpass").then((m) => m.Outpass), { ssr: false });

/**
 * DockIn 3's screens over the tabs. The assistant (DockBot chat) is parked for
 * now; the Outpass screen opens from Today and Profile.
 */
export function V3Host() {
  const on = usePreview();
  const open = !!useV3Screens().pass;
  return on && open ? <Outpass /> : null;
}
