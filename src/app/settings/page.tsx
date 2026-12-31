"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { DoorOpen, LogOut, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { PhotoViewer } from "@/components/ChatInfo";
import { BackHeader } from "@/components/PageHeader";
import { phoneChecklist, PhoneSetup, usePhoneStatus } from "@/components/PhoneSetup";
import { SignIn } from "@/components/SignIn";
import { ProfileSkeleton } from "@/components/Skeleton";
import { UpdatesSheet } from "@/components/UpdatesSheet";
import { Mark } from "@/components/campus/Mark";
import { LookCard, RoomHead } from "@/components/campus/Room";
import { useSeasonOn } from "@/components/campus/Season";
import { AppearanceSheet } from "@/components/settings/AppearanceSheet";
import { AvatarPicker } from "@/components/settings/AvatarPicker";
import { BackupSheet } from "@/components/settings/BackupSheet";
import { DetailsSheet } from "@/components/settings/DetailsSheet";
import { PlainCard } from "@/components/settings/PlainCard";
import { SetPassword } from "@/components/settings/SetPassword";
import { SettingsMenu } from "@/components/settings/SettingsMenu";
import type { BackupCheck } from "@/components/settings/check";
import type { SheetName } from "@/components/settings/choices";
import { DeleteSheet, LogoutSheet } from "@/components/settings/leaving";
import { CollegeCard, MenuRow, ordinal } from "@/components/settings/rows";
import { readSeen, subscribeSeen } from "@/components/settings/seen";
import { Sheet } from "@/components/ui";
import { deleteAccount, signOutCloud, useAuth } from "@/lib/auth";
import { formatAvatar, parseAvatar, uploadAvatarPhoto } from "@/lib/avatars";
import { useCampus } from "@/lib/campus/flag";
import { LATEST } from "@/lib/changelog";
import { clearChat } from "@/lib/chat";
import { clearWebCamu, clearWebLms, disconnect } from "@/lib/college";
import { toDateStr } from "@/lib/dates";
import { FRIENDS } from "@/lib/features";
import { isNativeApp } from "@/lib/native";
import { forgetPushToken } from "@/lib/push";
import { applyTextScale, applyTheme, exportAll, getProfile, resetAll, saveProfile } from "@/lib/repo";
import { clearSocial, ensureProfile, publishProfile } from "@/lib/social";
import { getSupabase } from "@/lib/supabase";
import { clearSyncState, flushNow, getSyncStatus, resetSyncStatus, subscribeSync } from "@/lib/sync";
import type { ThemePref } from "@/lib/types";
import { usePreview } from "@/lib/v3/flags";
import { openOutpass } from "@/lib/v3/ui";

export default function ProfilePage() {
  const router = useRouter();
  const profile = useLiveQuery(() => getProfile(), []);
  const [viewPhoto, setViewPhoto] = useState(false);
  const { session, configured } = useAuth();
  const sync = useSyncExternalStore(subscribeSync, getSyncStatus, getSyncStatus);
  const seenUpdates = useSyncExternalStore(subscribeSeen, readSeen, () => LATEST);
  const preview = usePreview();
  const campus = useCampus();
  const seasonOn = useSeasonOn();

  const [sheet, setSheet] = useState<SheetName>(null);
  const phone = usePhoneStatus();
  const checks = phone.status ? phoneChecklist(phone.status) : [];
  const phoneOff = checks.filter((c) => !c.on).length;
  const phoneLine = !phone.status
    ? "Checking…"
    : phoneOff === 0
      ? "Everything is on"
      : `${phoneOff} of ${checks.length} still off — reminders may not reach you`;

  // /settings#phone opens the permissions straight away.
  useEffect(() => {
    if (typeof window !== "undefined" && window.location.hash === "#phone") void Promise.resolve().then(() => setSheet("phone"));
  }, []);
  const [details, setDetails] = useState<{
    name: string;
    branch: string;
    year: string;
    section: string;
    roll: string;
    bio: string;
  } | null>(null);
  const [backup, setBackup] = useState<BackupCheck>("idle");
  const [busy, setBusy] = useState(false);
  const [shareAttendance, setShareAttendanceLocal] = useState<boolean | null>(null);
  const [delPass, setDelPass] = useState("");
  const [delErr, setDelErr] = useState<string | null>(null);

  const signedInNow = !!session;
  useEffect(() => {
    if (!FRIENDS || !configured || !signedInNow) return;
    // Make sure the directory row exists and find out what it currently shares.
    void Promise.resolve().then(async () => {
      try {
        const mine = await ensureProfile();
        setShareAttendanceLocal(mine.shareAttendance);
      } catch {
        /* offline: the switch stays off until we can ask */
      }
    });
  }, [configured, signedInNow]);

  if (!profile)
    return (
      <>
        <BackHeader href="/" backLabel="Today" title="Profile" hideLargeTitle />
        <ProfileSkeleton />
      </>
    );

  const closePhone = () => {
    setSheet(null);
    phone.reload();
    if (typeof window !== "undefined" && window.location.hash === "#phone") history.replaceState(null, "", window.location.pathname);
  };
  const close = () => {
    if (busy) return;
    setSheet(null);
  };

  // ---------- actions ----------

  function pickTheme(t: ThemePref) {
    applyTheme(t);
    void saveProfile({ theme: t });
  }

  function openDetails() {
    setDetails({
      name: profile!.name,
      branch: profile!.branch ?? "",
      year: profile!.year ? String(profile!.year) : "",
      section: profile!.section ?? "",
      roll: profile!.roll ?? "",
      bio: profile!.bio ?? "",
    });
    setSheet("details");
  }

  async function saveDetails() {
    if (!details) return;
    const name = details.name.trim();
    if (!name) return;
    const year = Number(details.year);
    await saveProfile({
      name,
      branch: details.branch.trim().slice(0, 40),
      year: year >= 1 && year <= 5 ? year : undefined,
      section: details.section.trim().slice(0, 12),
      roll: details.roll.trim().slice(0, 30) || undefined,
      bio: details.bio.trim().slice(0, 120),
    });
    setSheet(null);
    setDetails(null);
    if (FRIENDS && session) {
      const fresh = await getProfile();
      if (fresh) void publishProfile(fresh, shareAttendance ?? false).catch(() => {});
    }
  }

  async function setAvatar(avatar: string) {
    await saveProfile({ avatar });
    // Friends see it everywhere (chats, requests, groups) from their next pull.
    if (FRIENDS && session) {
      const fresh = await getProfile();
      if (fresh) void publishProfile(fresh, shareAttendance ?? false).catch(() => {});
    }
  }

  function pickAvatar(next: { emoji: string | null; palette: number }) {
    void setAvatar(formatAvatar({ kind: next.emoji ? "emoji" : "initial", emoji: next.emoji, palette: next.palette }));
  }

  function pickTextScale(scale: number) {
    applyTextScale(scale);
    void saveProfile({ textScale: scale });
  }

  async function download() {
    const blob = new Blob([await exportAll()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `dockin-backup-${toDateStr()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function openLogout() {
    setSheet("logout");
    const sb = getSupabase();
    if (sb && session) {
      setBackup("checking");
      void flushNow(sb, session.user.id).then((ok) => setBackup(ok ? "ok" : "failed"));
    } else {
      setBackup("idle");
    }
  }

  // Everything that returns this phone to a blank slate: the college sign-ins
  // (so the next person to use this phone inherits nothing), the local data, and
  // the theme. Shared by logging out and by deleting the account.
  async function wipeDevice() {
    if (isNativeApp()) {
      await disconnect("camu").catch(() => {});
      await disconnect("lms").catch(() => {});
    } else {
      // The connection stays with the account; what it brought leaves this browser.
      clearWebCamu();
      clearWebLms();
    }
    await resetAll();
    await clearSocial();
    await clearChat();
    clearSyncState();
    resetSyncStatus();
    try {
      localStorage.removeItem("dockin-theme");
      localStorage.removeItem("dockin-camu-periods");
      localStorage.removeItem("dockin-camu-passes");
    } catch {}
    applyTheme("light", false);
    router.replace("/onboarding");
  }

  async function leave() {
    setBusy(true);
    // Before signing out: this phone must stop getting this account's pushes.
    await forgetPushToken().catch(() => {});
    if (session) await signOutCloud();
    await wipeDevice();
  }

  async function removeAccount() {
    setDelErr(null);
    setBusy(true);
    const err = await deleteAccount(delPass);
    if (err) {
      setDelErr(err);
      setBusy(false);
      return;
    }
    setDelPass("");
    await wipeDevice();
  }

  // ---------- derived ----------

  const since = new Date(profile.createdAt).toLocaleDateString("en-IN", { month: "short", year: "numeric" });
  const signedIn = !!session;
  const syncLine =
    sync.state === "syncing"
      ? "Syncing…"
      : sync.state === "error"
        ? `Could not sync: ${sync.error}`
        : sync.last
          ? `Backed up at ${new Date(sync.last).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}`
          : "Waiting to sync";

  return (
    <div className={campus ? "cd-page cd-room" : "contents"}>
      {campus ? (
        <>
          <RoomHead
            profile={profile}
            line={[profile.branch, profile.year ? `${ordinal(profile.year)} year` : null, profile.section].filter(Boolean).join(", ")}
            since={since}
            onPhoto={() => (parseAvatar(profile.avatar, profile.name).kind === "photo" ? setViewPhoto(true) : setSheet("avatar"))}
            onEdit={openDetails}
          />
          {viewPhoto && (
              <PhotoViewer
                name={profile.name}
                avatar={profile.avatar}
                onClose={() => setViewPhoto(false)}
                onChange={() => {
                  setViewPhoto(false);
                  setSheet("avatar");
                }}
              />
            )}
        </>
      ) : (
        <BackHeader href="/" backLabel="Today" title="Profile" hideLargeTitle />
      )}

      <div className={campus ? "cp-sheet space-y-3 px-5 pb-4" : "stagger space-y-4 px-5 pt-1"}>
        {campus ? (
          <LookCard profile={profile} />
        ) : <PlainCard openDetails={openDetails} profile={profile} setSheet={setSheet} setViewPhoto={setViewPhoto} since={since} viewPhoto={viewPhoto} />}

        {/* DockIn 3 preview build only: the outpass */}
        {preview && (
          <section className="space-y-2.5" aria-label="DockIn 3 preview">
            {!campus && <p className="px-1 text-[12px] font-bold tracking-[0.08em] text-muted uppercase">DockIn 3 · test build</p>}
            <MenuRow icon={DoorOpen} title="Outpass" sub="Day out & leave, and your history" onClick={() => openOutpass("new")} />
          </section>
        )}

        {/* everything else, one row per kind, each opening its own sheet */}
        <SettingsMenu configured={configured} phone={phone} phoneLine={phoneLine} phoneOff={phoneOff} profile={profile} seenUpdates={seenUpdates} setSheet={setSheet} signedIn={signedIn} sync={sync} syncLine={syncLine} />

        <button
          onClick={openLogout}
          className="flex h-13 w-full items-center justify-center gap-2 rounded-2xl border-[1.5px] border-danger text-[16px] font-semibold text-danger active:bg-danger-soft"
        >
          <LogOut size={19} /> Log out
        </button>

        {signedIn && (
          <button
            onClick={() => {
              setDelPass("");
              setDelErr(null);
              setSheet("delete");
            }}
            className="mt-1 flex h-11 w-full items-center justify-center gap-2 text-[14px] font-semibold text-muted active:text-danger"
          >
            <Trash2 size={17} /> Delete account permanently
          </button>
        )}

        {campus && <Mark size={56} className="mx-auto mt-6 block" />}
        <p className="pb-2 text-center text-[12px] text-muted">{campus ? "DockIn, made at Bennett" : "DockIn · made for students"}</p>
      </div>

      <AppearanceSheet campus={campus} close={close} pickTextScale={pickTextScale} pickTheme={pickTheme} profile={profile} seasonOn={seasonOn} sheet={sheet} />

      <Sheet open={sheet === "phone"} onClose={closePhone} title="Phone permissions">
        <PhoneSetup bare />
      </Sheet>

      <Sheet open={sheet === "college"} onClose={close} title="College accounts">
        <CollegeCard />
      </Sheet>

      <BackupSheet close={close} download={download} session={session} setSheet={setSheet} sheet={sheet} signedIn={signedIn} sync={sync} syncLine={syncLine} />

      <Sheet open={sheet === "updates"} onClose={close} title="Updates">
        <UpdatesSheet
          version={phone.status?.version}
          onUpdate={() => {
            close();
            // AppUpdate listens for this and opens its Update popup at once.
            window.dispatchEvent(new CustomEvent("dockin-open", { detail: "/?update=1" }));
          }}
        />
      </Sheet>

      <Sheet open={sheet === "about"} onClose={close} title="About DockIn">
        <p className="text-[14px] leading-relaxed text-muted">
          Attendance and assignments for college, in one place. Camu and the LMS are read on
          this phone and stay on it.
        </p>
        {campus && <p className="mt-3 text-[13px] text-muted">The drawings of the campus are made from map data © OpenStreetMap contributors.</p>}
        <p className="mt-3 mb-2 text-[13px] text-muted">
          {phone.status ? `App ${phone.status.version || "?"} · Android build ${phone.status.sdk}` : "Web version"}
        </p>
      </Sheet>

      <DetailsSheet close={close} details={details} saveDetails={saveDetails} setDetails={setDetails} sheet={sheet} />

      <Sheet open={sheet === "avatar"} onClose={close} title="Profile picture">
        <AvatarPicker
          name={profile.name}
          avatar={profile.avatar}
          onPick={pickAvatar}
          canUpload={!!session}
          onPhoto={async (file) => {
            const key = await uploadAvatarPhoto(file, profile.avatar);
            await setAvatar(key);
          }}
          onRemovePhoto={() => pickAvatar({ emoji: null, palette: parseAvatar(undefined, profile.name).palette })}
        />
      </Sheet>

      <Sheet open={sheet === "signin"} onClose={close} title="Sign in">
        <SignIn />
      </Sheet>

      <Sheet open={sheet === "password"} onClose={close} title="Password">
        <SetPassword onDone={close} />
      </Sheet>

      <LogoutSheet backup={backup} busy={busy} close={close} download={download} leave={leave} sheet={sheet} signedIn={signedIn} />

      <DeleteSheet busy={busy} close={close} delErr={delErr} delPass={delPass} removeAccount={removeAccount} setDelPass={setDelPass} sheet={sheet} />
    </div>
  );
}
