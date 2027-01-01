"use client";

import { type RefObject, useCallback, useEffect, useRef, useState } from "react";

export interface Stick {
  scroller: RefObject<HTMLDivElement | null>;
  /** What is scrolled; its growing is what moves the chat. */
  inner: RefObject<HTMLDivElement | null>;
  atBottom: boolean;
  /** When you left the end, to count what came since. */
  leftAt: number | null;
  onScroll: () => void;
  toBottom: (smooth?: boolean) => void;
  /** Somewhere else on purpose (an unread line, a message that was searched). `since`: count new ones from then. */
  letGo: (since?: number) => void;
}

/**
 * Keeps a chat at its newest message. Whatever grows (a new message, a picture
 * that loaded, the box you type in) or shrinks (the keyboard opening) while you
 * are at the end, you stay at the end. Only your own finger scrolling up leaves
 * it, and sending something always brings you back.
 *
 * It watches sizes instead of messages: counting messages missed the keyboard
 * and every picture, and then the chat believed you had scrolled away.
 */
export function useStick(): Stick {
  const scroller = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const held = useRef(true);
  const was = useRef({ top: 0, full: 0, view: 0 });
  const [leftAt, setLeftAt] = useState<number | null>(null);

  const note = (el: HTMLElement) => {
    was.current = { top: el.scrollTop, full: el.scrollHeight, view: el.clientHeight };
  };
  const toBottom = useCallback((smooth = false) => {
    const el = scroller.current;
    held.current = true;
    setLeftAt(null);
    el?.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "instant" });
  }, []);
  const letGo = useCallback((since?: number) => {
    held.current = false;
    queueMicrotask(() => setLeftAt((t) => since ?? t ?? Date.now()));
  }, []);

  useEffect(() => {
    const el = scroller.current;
    const box = inner.current;
    if (!el || !box) return;
    const watch = new ResizeObserver(() => {
      if (held.current) el.scrollTop = el.scrollHeight;
      // Reading further up when the keyboard opens: the line above the box stays above the box.
      else if (el.clientHeight < was.current.view) el.scrollTop += was.current.view - el.clientHeight;
      note(el);
    });
    watch.observe(el);
    watch.observe(box);
    return () => watch.disconnect();
  }, []);

  const onScroll = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const { top, full, view } = was.current;
    const end = el.scrollHeight - el.scrollTop - el.clientHeight < 90;
    const moved = el.scrollHeight === full && el.clientHeight === view;
    if (end) held.current = true;
    else if (moved && el.scrollTop < top - 1) held.current = false;
    note(el);
    const away = !held.current;
    setLeftAt((t) => (away ? (t ?? Date.now()) : null));
  }, []);

  return { scroller, inner, atBottom: leftAt === null, leftAt, onScroll, toBottom, letGo };
}
