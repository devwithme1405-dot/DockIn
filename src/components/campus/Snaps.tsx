"use client";

import { useCallback } from "react";
import { snapUi, useSnapUi } from "@/lib/campus/snaps";
import { SnapCamera } from "./SnapCamera";
import { SnapViewer, StoryViewer } from "./SnapViewer";

/** The camera and the viewers, above everything. Loaded the first time any is asked for. */
export default function SnapLayer() {
  const ui = useSnapUi();
  const close = useCallback(() => snapUi(null), []);
  if (!ui) return null;
  if (ui.kind === "camera") return <SnapCamera to={ui.to} onClose={close} />;
  if (ui.kind === "story") return <StoryViewer key={ui.of} of={ui.of} onClose={close} />;
  return <SnapViewer key={ui.ids.join()} ids={ui.ids} onClose={close} />;
}
