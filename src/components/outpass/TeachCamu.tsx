"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ExternalLink, GraduationCap, Share2 } from "lucide-react";
import { cx, useToast } from "@/components/ui";
import { isNativeApp, onPhone } from "@/lib/native";
import { type CamuNotes, camuNotes, clearCamuNotes, isWrite, notePath, notesParts, openCamuToTeach } from "@/lib/v3/passNotes";
import { shareText } from "@/lib/v3/passSend";

// ------------------------------------------------------------------ teach DockIn

/** Hidden developer tool: on only when `dockin-dev` is set in this browser. */
function devCaptureOn(): boolean {
  try {
    return localStorage.getItem("dockin-dev") === "1";
  } catch {
    return false;
  }
}

/**
 * Developer-only capture tool (hidden from students). Make a pass in MyCamu
 * through DockIn so DockIn can note how MyCamu sends it (never a password),
 * then share those notes with the DockIn team — used to re-learn the MyCamu
 * API if the college ever changes it. Students never see this; outpass and
 * approval are built in and work on their own.
 */
export function TeachCamu() {
  const toast = useToast();
  const [notes, setNotes] = useState<CamuNotes | null>(null);
  const [open, setOpen] = useState(false);
  const [dev] = useState(devCaptureOn);

  useEffect(() => {
    if (!dev) return;
    let gone = false;
    const load = () =>
      void camuNotes().then((n) => {
        if (!gone) setNotes(n);
      });
    load();
    const off = onPhone("resume", load);
    return () => {
      gone = true;
      off();
    };
  }, [dev]);

  if (!isNativeApp() || !dev) return null;
  const picked = notes?.picked ?? [];
  const sent = notes ? [...notes.writes, ...notes.picked].filter(isWrite) : [];
  const anything = !!notes && (picked.length > 0 || notes.recent.length > 0 || notes.writes.length > 0);
  const parts = notes && anything ? notesParts(notes) : [];
  return (
    <section className="mt-6 w-full rounded-2xl border-[1.5px] border-dashed border-line bg-surface p-3.5 text-left">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center gap-3 text-left">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent">
          <GraduationCap size={19} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-extrabold">Teach DockIn to submit for you</span>
          <span className={cx("block text-[12px]", sent.length ? "font-bold text-safe" : "text-muted")}>
            {sent.length ? `MyCamu submit noted ✓ — share it` : picked.length ? "Pass page seen · now submit a pass" : "One-time · takes a minute"}
          </span>
        </span>
        <ChevronLeft size={18} className={cx("text-muted transition", open ? "rotate-90" : "-rotate-90")} />
      </button>
      {open && (
        <div className="ask-in mt-3 space-y-3">
          <ol className="list-decimal space-y-1 pl-5 text-[12.5px] text-muted">
            <li>Tap “Open MyCamu” and make one Day Out pass and one Leave pass, exactly as you always do.</li>
            <li>DockIn notes how MyCamu sends the form — never your password.</li>
            <li>Tap “Share with DockIn team”. The next version then submits straight from here.</li>
          </ol>
          {picked.length > 0 && (
            <p className="text-[12px] font-semibold text-muted">Newest first. A pass is learned when a non-“get” line shows up.</p>
          )}
          {picked.length > 0 && (
            <ul className="max-h-40 space-y-1 overflow-y-auto rounded-xl bg-card p-2 text-[11.5px]">
              {[...picked].reverse().slice(0, 8).map((n) => (
                <li key={`${n.at}-${n.url}`} className="flex items-center gap-2">
                  <span className={cx("rounded px-1.5 py-0.5 font-bold", n.status >= 200 && n.status < 300 ? "bg-safe-soft text-safe" : "bg-warn-soft text-warn")}>{n.status || "…"}</span>
                  <span className="truncate font-mono">
                    {n.method} {notePath(n)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => void openCamuToTeach()} className="btn-leather inline-flex h-10 items-center justify-center gap-1.5 rounded-xl text-[13px]">
              <ExternalLink size={15} /> Open MyCamu
            </button>
            <button
              type="button"
              disabled={!anything}
              onClick={() => notes && void shareText(notesParts(notes)[0], "Share with DockIn team")}
              className="btn-paper lip-sm inline-flex h-10 items-center justify-center gap-1.5 rounded-xl text-[13px] disabled:opacity-50"
            >
              <Share2 size={15} /> {parts.length > 1 ? "Share part 1" : "Share with team"}
            </button>
          </div>
          {parts.length > 1 && (
            <div className="grid grid-cols-3 gap-2">
              {parts.slice(1).map((t, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => void shareText(t, "Share with DockIn team")}
                  className="btn-paper lip-sm inline-flex h-9 items-center justify-center gap-1 rounded-xl text-[12.5px]"
                >
                  <Share2 size={13} /> Part {i + 2}
                </button>
              ))}
            </div>
          )}
          {parts.length > 1 && <p className="text-[12px] text-muted">Send every part — {parts.length} in all.</p>}
          {anything && (
            <button
              type="button"
              onClick={() =>
                void clearCamuNotes().then(() => {
                  setNotes({ writes: [], picked: [], recent: [] });
                  toast.show("Cleared");
                })
              }
              className="w-full py-1 text-center text-[12.5px] font-bold text-muted"
            >
              Clear the notes
            </button>
          )}
        </div>
      )}
    </section>
  );
}
