"use client";

import { Bell, ScanLine, Search } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import { cx } from "@/components/ui";
import type { Friend } from "@/lib/types";

interface PlainHeadProps {
  requests: Friend[];
  scrolledFar: boolean;
  searching: boolean;
  setBell: Dispatch<SetStateAction<boolean>>;
  setScanning: Dispatch<SetStateAction<boolean>>;
  setSearching: Dispatch<SetStateAction<boolean>>;
}

export function PlainHead({ requests, scrolledFar, searching, setBell, setScanning, setSearching }: PlainHeadProps) {
  return (
    <>
  {/* Scrolled down: a slim frosted bar with the title and the same buttons,
      like Cafeteria and Tasks — nothing slides under the status bar. */}
  <div className="sticky top-0 z-30 h-0">
    <div
      aria-hidden={!scrolledFar}
      className={cx(
        "absolute inset-x-0 top-0 flex items-center gap-1 border-b border-line bg-bg/80 px-3 pt-[max(0.5rem,var(--sat))] pb-1.5 backdrop-blur-xl backdrop-saturate-150 transition-[opacity,transform] duration-200",
        scrolledFar ? "translate-y-0 opacity-100" : "pointer-events-none -translate-y-2 opacity-0",
      )}
    >
      <p className="min-w-0 flex-1 truncate pl-2 text-[17px] leading-10 font-bold">Friends</p>
      {/* Only while shown (the same buttons are in the header at the top). */}
      {scrolledFar && (
        <>
      <button onClick={() => setBell(true)} aria-label="Friend requests" tabIndex={scrolledFar ? 0 : -1} className="relative grid size-10 place-items-center rounded-full active:bg-surface-2">
        <Bell size={19} />
        {requests.length > 0 && <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-orange" />}
      </button>
      <button
        onClick={() => {
          window.scrollTo({ top: 0, behavior: "smooth" });
          setSearching(true);
        }}
        aria-label="Search chats and people"
        tabIndex={scrolledFar ? 0 : -1}
        className="grid size-10 place-items-center rounded-full active:bg-surface-2"
      >
        <Search size={19} />
      </button>
      <button onClick={() => setScanning(true)} aria-label="Scan a QR" tabIndex={scrolledFar ? 0 : -1} className="grid size-10 place-items-center rounded-full active:bg-surface-2">
        <ScanLine size={19} />
      </button>
        </>
      )}
    </div>
  </div>
  <header className="flex items-center gap-2 px-4 pt-[calc(var(--sat)+1.5rem)] pb-1">
    <div className="min-w-0 flex-1">
      <h1 className="font-display text-[28px] leading-none font-extrabold tracking-[-0.03em]">Friends</h1>
      <svg viewBox="0 0 120 10" className="mt-1 h-2 w-[104px] text-orange" aria-hidden>
        <path d="M2 7 C 30 2, 70 2, 118 5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      </svg>
    </div>
    <button onClick={() => setBell(true)} aria-label="Friend requests" className="btn-paper relative grid size-11 place-items-center rounded-2xl">
      <Bell size={20} />
      {requests.length > 0 && (
        <span className="absolute -top-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full bg-orange px-1 text-[11px] font-bold text-white ring-2 ring-bg">
          {requests.length}
        </span>
      )}
    </button>
    <button
      onClick={() => setSearching((v) => !v)}
      aria-label="Search chats and people"
      className={cx("btn-paper grid size-11 place-items-center rounded-2xl", searching && "text-mess")}
    >
      <Search size={20} />
    </button>
    <button onClick={() => setScanning(true)} aria-label="Scan a QR" className="btn-leather grid size-11 place-items-center rounded-2xl">
      <ScanLine size={20} />
    </button>
  </header>

    </>
  );
}
