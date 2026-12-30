"use client";

import type { ChatThemeId } from "@/lib/chatPalettes";

export type Wallpaper = "doodles" | "dots" | "grid" | "waves" | "stripes" | "circles" | "gradient" | "photo" | "plain";

export type BubbleStyle = "soft" | "flat" | "outline";
export type Density = "cozy" | "compact";

export interface ChatLook {
  theme: ChatThemeId;
  wallpaper: Wallpaper;
  /** Text size in px (13–19). */
  size: number;
  /** Bubble corner radius in px (4–24). */
  corners: number;
  /** Override the theme's accent (links, ticks, buttons); null = theme's. */
  accent: string | null;
  /** Override my bubble colour; null = theme's. */
  mine: string | null;
  /** Pattern strength, 0.3–2 (1 = normal). */
  pattern: number;
  /** How much a photo wallpaper is darkened, 0–0.7. */
  dim: number;
  bubble: BubbleStyle;
  density: Density;
  /** Show people's pictures next to their messages in groups. */
  avatars: boolean;
}

export function hexA(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255} / ${Math.min(1, a).toFixed(3)})`;
}
