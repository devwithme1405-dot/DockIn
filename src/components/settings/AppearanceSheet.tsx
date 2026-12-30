"use client";

import { THEMES } from "@/components/settings/choices";
import { setSeasonOn } from "@/components/campus/Season";
import type { SheetName } from "@/components/settings/choices";
import { Sheet, cx } from "@/components/ui";
import { seasonOf } from "@/lib/campus/season";
import { toDateStr } from "@/lib/dates";
import { isNativeApp } from "@/lib/native";
import { TEXT_SCALES, TEXT_SCALE_LABELS, normTextScale, saveProfile } from "@/lib/repo";
import type { Profile, ThemePref } from "@/lib/types";

interface AppearanceSheetProps {
  campus: boolean;
  close: () => void;
  pickTextScale: (scale: number) => void;
  pickTheme: (t: ThemePref) => void;
  profile: Profile;
  seasonOn: boolean;
  sheet: SheetName;
}

export function AppearanceSheet({ campus, close, pickTextScale, pickTheme, profile, seasonOn, sheet }: AppearanceSheetProps) {
  return (
    <Sheet open={sheet === "appearance"} onClose={close} title="Appearance">
      {campus && seasonOf(toDateStr()) === "newyear" && (
        <label className="mb-5 flex items-center gap-3 rounded-2xl bg-surface-2 px-4 py-3">
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-bold">Snow and New Year lights</span>
            <span className="block text-[13px] text-muted">Until 5 January.</span>
          </span>
          <input type="checkbox" role="switch" checked={seasonOn} onChange={(e) => setSeasonOn(e.target.checked)} className="size-6 accent-[var(--safe)]" aria-label="Snow and New Year lights" />
        </label>
      )}
      <p className="mb-1.5 text-[13px] font-medium text-muted">Theme</p>
      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Theme">
        {THEMES.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            role="radio"
            aria-checked={profile.theme === id}
            onClick={() => pickTheme(id)}
            className={cx(
              "lip-sm flex h-11 items-center justify-center gap-1.5 rounded-full text-sm",
              profile.theme === id ? "btn-leather" : "btn-paper",
            )}
          >
            <Icon size={16} />
            {label}
          </button>
        ))}
      </div>
      <p className="mt-2 text-[12.5px] text-muted">System follows your phone and switches on its own.</p>

      {isNativeApp() && (
        <>
          <p className="mt-5 mb-1.5 text-[13px] font-medium text-muted">Home-screen widgets</p>
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Widget theme">
            {THEMES.map(({ id, label, icon: Icon }) => {
              const on = (profile.widgetTheme ?? "light") === id;
              return (
                <button
                  key={id}
                  role="radio"
                  aria-checked={on}
                  onClick={() => void saveProfile({ widgetTheme: id })}
                  className={cx("lip-sm flex h-11 items-center justify-center gap-1.5 rounded-full text-sm", on ? "btn-leather" : "btn-paper")}
                >
                  <Icon size={16} />
                  {label}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-[12.5px] text-muted">Light by default. System makes them dark when your phone is in dark mode.</p>
        </>
      )}

      <p className="mt-5 mb-1.5 text-[13px] font-medium text-muted">Text size</p>
      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Text size">
        {TEXT_SCALES.map((scale, i) => (
          <button
            key={scale}
            role="radio"
            aria-checked={normTextScale(profile.textScale) === scale}
            onClick={() => pickTextScale(scale)}
            className={cx(
              "lip-sm flex h-11 items-center justify-center rounded-full",
              normTextScale(profile.textScale) === scale ? "btn-leather" : "btn-paper",
            )}
            style={{ fontSize: 11 + i * 1.5 }}
          >
            {TEXT_SCALE_LABELS[i]}
          </button>
        ))}
      </div>
      <p className="mt-2 mb-2 text-[12.5px] text-muted">Changes every screen in DockIn, not your other apps.</p>
    </Sheet>
  );
}
