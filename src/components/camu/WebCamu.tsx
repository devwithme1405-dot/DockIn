"use client";

/**
 * Connecting MyCamu on the web / iPhone. Once connected everything else is on
 * its own screen, the same as in the Android app: Attendance, Timetable, Mess,
 * Outpass. Mounted once; draws nothing until opened.
 */

import { createPortal } from "react-dom";
import { ChevronLeft, ShieldCheck } from "lucide-react";
import { CamuLoginForm, WHICH_LOGIN } from "@/components/camu/CamuLoginForm";
import { useBackClose } from "@/lib/backClose";
import { closeWebCamu, useWebCamuSheet } from "@/lib/camu/sheet";
import { camuWeb, CamuWebError, setLink } from "@/lib/camu/web";
import { syncWebCamu } from "@/lib/college";
import { goTab } from "@/lib/tabs";
import { track } from "@/lib/telemetry";
import { useToast } from "../ui";

export function WebCamu() {
  const open = useWebCamuSheet();
  const toast = useToast();
  useBackClose(!!open, closeWebCamu);

  async function connect(email: string, password: string): Promise<string | null> {
    try {
      const r = await camuWeb.link(email, password);
      track("camu.connect", { ok: true });
      setLink({ linked: true, name: r.name });
      void syncWebCamu(true);
      closeWebCamu();
      if (open !== "stay") goTab("/");
      toast.show(r.name ? `MyCamu connected, ${r.name.split(" ")[0]}` : "MyCamu connected");
      return null;
    } catch (e) {
      track("camu.connect", { ok: false });
      return e instanceof CamuWebError ? e.message : "Couldn't connect. Try again.";
    }
  }

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div className="paper-page fixed inset-0 z-[60] mx-auto flex w-full max-w-md flex-col bg-[var(--bg)]" role="dialog" aria-label="Connect MyCamu">
      <header className="flex items-center gap-1 px-3 pt-[calc(var(--sat,0px)+0.5rem)] pb-1">
        <button type="button" onClick={closeWebCamu} aria-label="Back" className="grid size-11 place-items-center rounded-full active:scale-95">
          <ChevronLeft size={24} />
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[calc(2rem+var(--sab,0px))]">
        <div className="mx-auto max-w-sm">
          <div className="mb-5 flex flex-col items-center text-center">
            <span className="grid size-16 place-items-center rounded-3xl bg-accent-soft text-accent">
              <ShieldCheck size={30} />
            </span>
            <h2 className="font-display mt-3 text-[20px] font-extrabold">Connect MyCamu</h2>
            <p className="mt-1 text-[13.5px] leading-relaxed text-muted">{WHICH_LOGIN} Attendance, timetable, mess and outpasses fill in by themselves after this.</p>
          </div>
          <CamuLoginForm action="Connect" busyLabel="Connecting…" onLogin={connect} />
        </div>
      </div>
    </div>,
    document.body,
  );
}
