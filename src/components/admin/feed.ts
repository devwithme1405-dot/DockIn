import { Bell, Bug, Check, CircleX, DoorOpen, FileUp, Flag, IdCard, type LucideIcon, Smartphone, UserPlus } from "lucide-react";
import { eventLabel, type FeedItem } from "@/lib/adminApi";
import type { Tone } from "./parts";

const IDENTITY: Record<string, string> = {
  verified: "confirmed with MyCamu",
  renamed_holder: "got their enrollment back from another account",
  conflict: "tried an enrollment that belongs to someone else",
  already_linked: "tried a MyCamu that another account uses",
  reset: "was asked to confirm with MyCamu again",
};
export const identityLine = (kind: string) => IDENTITY[kind] ?? kind;

/** One thing that happened, in words, with its mark. */
export function feedLook(f: FeedItem): { icon: LucideIcon; tone?: Tone; says: string } {
  const failed = f.detail?.ok === false || f.detail?.ok === "false";
  switch (f.kind) {
    case "signup":
      return { icon: UserPlus, tone: "good", says: "signed up" };
    case "open":
      return { icon: Smartphone, says: `opened DockIn${f.title === "android" ? ` ${f.detail?.version ?? ""}` : " on the web"}` };
    case "error":
      return { icon: Bug, tone: "bad", says: String(f.title ?? "hit an error") };
    case "report":
      return { icon: Flag, tone: "bad", says: `was reported: ${f.title ?? ""}` };
    case "identity":
      return { icon: f.title === "verified" ? Check : IdCard, tone: f.title === "verified" ? "good" : "warn", says: identityLine(String(f.title)) };
    case "broadcast":
      return { icon: Bell, tone: "accent", says: `sent "${f.title}" to ${Number(f.detail?.people) || 0} students` };
    default: {
      const name = String(f.title ?? "");
      const icon = failed ? CircleX : name.startsWith("lms") ? FileUp : name.startsWith("outpass") ? DoorOpen : name.startsWith("notif") ? Bell : Check;
      return { icon, tone: failed ? "bad" : "accent", says: eventLabel(name) + (failed ? ", did not work" : "") };
    }
  }
}
