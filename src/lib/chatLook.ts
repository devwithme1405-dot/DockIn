"use client";

import { type CSSProperties, useSyncExternalStore } from "react";
import { isCampus } from "@/lib/campus/flag";
import type { ChatLook } from "@/lib/chatLookTypes";
import { CAMPUS_DAY, CAMPUS_NIGHT, type ChatThemeId, type Palette, PALETTES } from "@/lib/chatPalettes";
import { wallpaperOf } from "@/lib/chatWallpapers";

export const ACCENTS = ["#1f8f5f", "#2f86d0", "#13867f", "#d0612b", "#c4466c", "#b8601e", "#3a5f8f", "#7a5f2e", "#e0a21b", "#5eb5f7"];
export const BUBBLES = ["#d8f5c8", "#e3f6d4", "#d6ecff", "#c9ece6", "#ffe3b8", "#ffd9c2", "#ffdbe3", "#e6dccb", "#d2dbe6", "#2b5278", "#1d5c42", "#5a3a22"];

const DEFAULT_LOOK: ChatLook = {
  theme: "auto",
  wallpaper: "doodles",
  size: 15.5,
  corners: 18,
  accent: null,
  mine: null,
  pattern: 1,
  dim: 0.25,
  bubble: "soft",
  density: "cozy",
  avatars: true,
};
const KEY = "dockin-chat-look";
const PHOTO_KEY = "dockin-chat-wall-photo";

type Stored = { all: ChatLook; chats: Record<string, Partial<ChatLook>> };
let current: Stored | null = null;
let photo: string | null | undefined;
const listeners = new Set<() => void>();
const OLD_SIZE: Record<string, number> = { s: 14, m: 15.5, l: 17 };
const OLD_CORNERS: Record<string, number> = { round: 20, soft: 14, sharp: 8 };

function upgrade(raw: Record<string, unknown> | null | undefined): Partial<ChatLook> {
  if (!raw) return {};
  const out = { ...raw } as Record<string, unknown>;
  if (typeof out.size === "string") out.size = OLD_SIZE[out.size] ?? DEFAULT_LOOK.size;
  if (typeof out.corners === "string") out.corners = OLD_CORNERS[out.corners] ?? DEFAULT_LOOK.corners;
  return out as Partial<ChatLook>;
}

function read(): Stored {
  if (current) return current;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "null") as (Record<string, unknown> & { all?: Record<string, unknown>; chats?: Record<string, Record<string, unknown>> }) | null;
    if (raw && raw.all) {
      current = {
        all: { ...DEFAULT_LOOK, ...upgrade(raw.all) },
        chats: Object.fromEntries(Object.entries(raw.chats ?? {}).map(([k, v]) => [k, upgrade(v)])),
      };
    } else current = { all: { ...DEFAULT_LOOK, ...upgrade(raw) }, chats: {} };
  } catch {
    current = { all: DEFAULT_LOOK, chats: {} };
  }
  return current;
}

function write(next: Stored) {
  current = next;
  cache.clear();
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* fine: it just won't be remembered */
  }
  listeners.forEach((l) => l());
}

/** Change the look for every chat, or (with `thread`) only for that chat. */
export function setChatLook(patch: Partial<ChatLook>, thread?: string | null) {
  const s = read();
  if (thread) write({ ...s, chats: { ...s.chats, [thread]: { ...(s.chats[thread] ?? {}), ...patch } } });
  else write({ ...s, all: { ...s.all, ...patch } });
}

/** Back to the default look (everywhere, or just this chat's own settings). */
export function resetChatLook(thread?: string | null) {
  const s = read();
  if (thread) {
    const chats = { ...s.chats };
    delete chats[thread];
    write({ ...s, chats });
  } else write({ all: DEFAULT_LOOK, chats: s.chats });
}

export function hasOwnLook(thread: string): boolean {
  return !!read().chats[thread];
}

const cache = new Map<string, ChatLook>();
function lookFor(thread?: string | null): ChatLook {
  const key = thread ?? "";
  const hit = cache.get(key);
  if (hit) return hit;
  const s = read();
  const v = thread && s.chats[thread] ? { ...s.all, ...s.chats[thread] } : s.all;
  cache.set(key, v);
  return v;
}

/** The look for a chat (its own settings over the shared ones). */
export function useChatLook(thread?: string | null): ChatLook {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => lookFor(thread),
    () => DEFAULT_LOOK,
  );
}

/** The wallpaper photo (one, shared by every chat that uses "My photo"). */
export function useChatPhoto(): string | null {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => {
      if (photo === undefined) {
        try {
          photo = localStorage.getItem(PHOTO_KEY);
        } catch {
          photo = null;
        }
      }
      return photo;
    },
    () => null,
  );
}

/** Stores a phone photo as the wallpaper, shrunk so it never weighs much. */
export async function setChatPhoto(file: File): Promise<void> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1080 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext("2d")?.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  const url = c.toDataURL("image/jpeg", 0.72);
  try {
    localStorage.setItem(PHOTO_KEY, url);
  } catch {
    throw new Error("That photo is too big to keep on this phone.");
  }
  photo = url;
  listeners.forEach((l) => l());
}

/** "auto" follows the app: Mint by day, Night in dark mode. */
export function paletteOf(theme: ChatThemeId, appDark: boolean): Palette {
  if (theme === "auto" && isCampus()) return appDark ? CAMPUS_NIGHT : CAMPUS_DAY;
  if (theme === "auto") return appDark ? PALETTES.night : PALETTES.day;
  return PALETTES[theme];
}

/** Readable text on a given bubble colour. */
function inkOn(hex: string): { text: string; meta: string; dark: boolean } {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const dark = 0.299 * r + 0.587 * g + 0.114 * b < 140;
  return dark ? { text: "#f4f7fb", meta: "rgb(235 240 248 / 0.72)", dark } : { text: "#17201a", meta: "rgb(30 40 35 / 0.55)", dark };
}

/** The CSS variables a chat screen is painted with. */
export function chatVars(look: ChatLook, appDark: boolean, picture: string | null = null): { style: CSSProperties; dark: boolean; attrs: Record<string, string> } {
  const p = paletteOf(look.theme, appDark);
  const wall = wallpaperOf(look, p, picture);
  const accent = look.accent ?? p.accent;
  const mine = look.mine ? { bg: look.mine, ...inkOn(look.mine) } : null;
  return {
    dark: p.dark,
    attrs: { "data-bubble": look.bubble, "data-density": look.density },
    style: {
      "--chat-bg": p.bg,
      "--chat-wall": wall.image,
      "--chat-wall-size": wall.size,
      "--chat-head": p.head,
      "--out-bg": mine?.bg ?? p.out,
      "--out-text": mine?.text ?? p.outText,
      "--out-meta": mine?.meta ?? p.outMeta,
      "--out-card": mine ? (mine.dark ? "rgb(0 0 0 / 0.2)" : "rgb(255 255 255 / 0.55)") : p.outCard,
      "--out-tick": mine?.dark ? "#9fd4ff" : look.accent ?? p.tick,
      "--in-bg": p.in,
      "--in-text": p.inText,
      "--in-meta": p.inMeta,
      "--in-card": p.inCard,
      "--chat-accent": accent,
      "--chat-input": p.input,
      "--chat-chip": p.chip,
      "--chat-fs": `${look.size}px`,
      "--r": `${look.corners}px`,
      "--gap": look.density === "compact" ? "1px" : "3px",
      "--gap-first": look.density === "compact" ? "6px" : "10px",
    } as CSSProperties,
  };
}
