"use client";

import { useSyncExternalStore } from "react";

/** One voice message plays at a time, and it goes on while the chat is scrolled. */
export interface Playing {
  id: string | null;
  on: boolean;
  /** Seconds in. */
  at: number;
  speed: number;
}
const IDLE: Playing = { id: null, on: false, at: 0, speed: 1 };
let now = IDLE;
let sound: HTMLAudioElement | null = null;
let url: string | null = null;
const subs = new Set<() => void>();
const set = (p: Partial<Playing>) => {
  now = { ...now, ...p };
  subs.forEach((f) => f());
};

function drop() {
  sound?.pause();
  sound = null;
  if (url) URL.revokeObjectURL(url);
  url = null;
}

/** Starts one, or goes on with the one that is paused. */
export async function play(id: string, blob: Blob, from = 0): Promise<void> {
  if (now.id !== id || !sound) {
    drop();
    url = URL.createObjectURL(blob);
    const a = new Audio(url);
    sound = a;
    a.ontimeupdate = () => set({ at: a.currentTime });
    a.onended = () => {
      if (sound !== a) return;
      drop();
      set({ id: null, on: false, at: 0 });
    };
    set({ id, at: from });
    if (from) a.currentTime = from;
  }
  sound.playbackRate = now.speed;
  try {
    await sound.play();
    set({ on: true });
  } catch (e) {
    drop();
    set({ id: null, on: false, at: 0 });
    if (e instanceof DOMException && e.name === "AbortError") return;
    throw new Error("This phone could not play that voice message.");
  }
}

export function pause(): void {
  sound?.pause();
  set({ on: false });
}
export function stopPlaying(): void {
  drop();
  set({ id: null, on: false, at: 0 });
}
export function seek(at: number): void {
  if (!sound) return;
  sound.currentTime = at;
  set({ at });
}
export function faster(): void {
  const speed = now.speed === 1 ? 1.5 : now.speed === 1.5 ? 2 : 1;
  if (sound) sound.playbackRate = speed;
  set({ speed });
}

/** How this message is doing; the same quiet answer for all the others, so they do not redraw. */
export const usePlaying = (id: string): Playing =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => void subs.delete(f);
    },
    () => (now.id === id ? now : IDLE),
    () => IDLE,
  );
