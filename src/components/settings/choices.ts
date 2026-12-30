"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import type { ThemePref } from "@/lib/types";

export type SheetName =
  | "details"
  | "avatar"
  | "signin"
  | "password"
  | "logout"
  | "delete"
  | "appearance"
  | "phone"
  | "college"
  | "backup"
  | "about"
  | "updates"
  | null;

export const THEMES: { id: ThemePref; label: string; icon: typeof Sun }[] = [
  { id: "system", label: "System", icon: Monitor },
  { id: "light", label: "Light", icon: Sun },
  { id: "dark", label: "Dark", icon: Moon },
];
