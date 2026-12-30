import { summarize, withBase } from "@/lib/attendance";
import { db } from "@/lib/db";
import { client, now, readable, rpc, SocialError } from "@/lib/social/rpc";
import { signedInId } from "@/lib/supabase";
import type { AttendanceState, MyProfile, Profile, Session } from "@/lib/types";

// ---------------------------------------------------------------------------
// Your own row in the directory
// ---------------------------------------------------------------------------

interface ProfileRow {
  user_id: string;
  code: string;
  name: string | null;
  avatar: string | null;
  branch: string | null;
  year: number | null;
  section: string | null;
  bio: string | null;
  attendance_state: AttendanceState | null;
  share_attendance: boolean;
}

/** Creates your directory row the first time, and hands back your code. */
export async function ensureProfile(): Promise<MyProfile> {
  const row = await rpc<ProfileRow | ProfileRow[]>("ensure_profile");
  const r = Array.isArray(row) ? row[0] : row;
  if (!r) throw new SocialError("Could not set up your profile.");
  return { code: r.code, shareAttendance: !!r.share_attendance };
}

/** Works out the one word friends are allowed to see about your attendance. */
async function myAttendanceState(target: number): Promise<AttendanceState> {
  const [subjects, sessions] = await Promise.all([
    db.subjects.filter((s) => !s.deletedAt).toArray(),
    db.sessions.toArray(),
  ]);
  const live = new Set(subjects.map((s) => s.id));
  let all: Pick<Session, "status" | "weight">[] = sessions.filter((s) => live.has(s.subjectId));
  for (const subject of subjects) all = withBase(all, subject);
  return summarize(all, target).state;
}

/**
 * Publishes the handful of things friends may see. Called after sign-in and
 * whenever you change your details, so nobody has to press a sync button.
 */
export async function publishProfile(profile: Profile, shareAttendance: boolean): Promise<void> {
  const sb = client();
  const uid = await signedInId();
  if (!uid) throw new SocialError("You are not signed in.");
  await ensureProfile();
  const { error } = await sb
    .from("profiles")
    .update({
      // Never blank out a name: an empty one falls back to the account's own.
      ...(profile.name?.trim() ? { name: profile.name.trim() } : {}),
      avatar: profile.avatar ?? null,
      branch: profile.branch ?? null,
      year: profile.year ?? null,
      section: profile.section ?? null,
      bio: profile.bio ?? null,
      share_attendance: shareAttendance,
      attendance_state: shareAttendance ? await myAttendanceState(profile.target) : null,
      updated_at: now(),
    })
    .eq("user_id", uid);
  if (error) throw new SocialError(readable(error.message));
}

export async function setShareAttendance(on: boolean, target: number): Promise<void> {
  const sb = client();
  const uid = await signedInId();
  if (!uid) throw new SocialError("You are not signed in.");
  const { error } = await sb
    .from("profiles")
    .update({
      share_attendance: on,
      attendance_state: on ? await myAttendanceState(target) : null,
      updated_at: now(),
    })
    .eq("user_id", uid);
  if (error) throw new SocialError(readable(error.message));
}
