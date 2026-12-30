import { db } from "@/lib/db";
import { now } from "@/lib/repo/base";
import type { Profile } from "@/lib/types";

// ---------- profile ----------

export async function getProfile(): Promise<Profile | null> {
  return (await db.profile.get("me")) ?? null;
}

export async function saveProfile(
  patch: Partial<
    Pick<
      Profile,
      | "name"
      | "target"
      | "theme"
      | "onboarded"
      | "budget"
      | "avatar"
      | "textScale"
      | "grid"
      | "branch"
      | "year"
      | "section"
      | "bio"
      | "roll"
      | "upi"
      | "friends"
      | "messQr"
      | "messMenu"
      | "shareStats"
      | "widgetTheme"
      | "look"
      | "semesters"
      | "semEnds"
    >
  >,
): Promise<void> {
  const existing = await db.profile.get("me");
  const t = now();
  const next: Profile = {
    id: "me",
    name: "",
    target: 75,
    theme: "light",
    onboarded: false,
    createdAt: existing?.createdAt ?? t,
    ...existing,
    ...patch,
    ...(patch.target !== undefined ? { targetSetAt: t } : {}),
    updatedAt: t,
  };
  await db.profile.put(next);
}
