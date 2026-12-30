"use client";

import type { TextLook } from "@/lib/campus/snapArt";

export const LOOKS: TextLook[] = ["big", "label", "bar"];
export const SECS = [3, 5, 10, 0];

export type Tool = "" | "draw" | "text" | "stickers" | "send";
