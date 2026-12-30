"use client";

import type { SyncStatus } from "@/lib/sync";
import { Cloud, Info, Palette, School, ShieldCheck, Sparkles } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import { THEMES } from "@/components/settings/choices";
import type { SheetName } from "@/components/settings/choices";
import { MenuRow } from "@/components/settings/rows";
import { markUpdatesSeen } from "@/components/settings/seen";
import { LATEST, RELEASES } from "@/lib/changelog";
import type { PhoneStatus } from "@/lib/native";
import { TEXT_SCALES, TEXT_SCALE_LABELS, normTextScale } from "@/lib/repo";
import type { Profile } from "@/lib/types";

interface SettingsMenuProps {
  configured: boolean;
  phone: { status: PhoneStatus | null; native: boolean; reload: () => void; };
  phoneLine: string;
  phoneOff: number;
  profile: Profile;
  seenUpdates: string;
  setSheet: Dispatch<SetStateAction<SheetName>>;
  signedIn: boolean;
  sync: SyncStatus;
  syncLine: string;
}

export function SettingsMenu({ configured, phone, phoneLine, phoneOff, profile, seenUpdates, setSheet, signedIn, sync, syncLine }: SettingsMenuProps) {
  return (
    <nav className="space-y-2.5" aria-label="Settings">
      <MenuRow
        icon={Palette}
        title="Appearance"
        sub={`${THEMES.find((t) => t.id === profile.theme)?.label ?? "System"} theme · ${TEXT_SCALE_LABELS[(TEXT_SCALES as readonly number[]).indexOf(normTextScale(profile.textScale))] ?? "Normal"} text`}
        onClick={() => setSheet("appearance")}
      />
      {phone.native && (
        <MenuRow
          icon={ShieldCheck}
          title="Phone permissions"
          sub={phoneLine}
          alert={phoneOff > 0}
          onClick={() => setSheet("phone")}
        />
      )}
      {(phone.native || signedIn) && (
        <MenuRow icon={School} title="College accounts" sub="Camu and the LMS" onClick={() => setSheet("college")} />
      )}
      {configured && (
        <MenuRow
          icon={Cloud}
          title="Backup & Sync"
          sub={signedIn ? syncLine : "Not signed in — data is on this phone only"}
          alert={sync.state === "error"}
          onClick={() => setSheet("backup")}
        />
      )}
      <MenuRow
        icon={Sparkles}
        title="Updates"
        sub={seenUpdates === LATEST ? "What's new and what's coming" : `New: ${RELEASES[0].title}`}
        onClick={() => {
          markUpdatesSeen();
          setSheet("updates");
        }}
      />
      <MenuRow
        icon={Info}
        title="About DockIn"
        sub={phone.status?.version ? `Version ${phone.status.version}` : "Made for students"}
        onClick={() => setSheet("about")}
      />
    </nav>
  );
}
