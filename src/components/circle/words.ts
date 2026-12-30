"use client";

export const ATTENDANCE_WORD = {
  safe: "Safe",
  warn: "Cutting it close",
  danger: "Below target",
  none: "Not tracking yet",
} as const;


// Only the new look has it, so nobody else downloads it.

export type Tab = "chats" | "friends" | "groups" | "work";
export const TABS = [
  ["chats", "Chats"],
  ["groups", "Groups"],
] as const;
export type SheetName = "add" | "confirm" | "joinGroup" | "me" | "share" | null;
