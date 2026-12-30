import { db } from "@/lib/db";
import { callServer } from "@/lib/remote";
import { client, now, readable, SocialError } from "@/lib/social/rpc";
import type { RawReaction, ShareDraft } from "@/lib/social/types";
import { signedInId } from "@/lib/supabase";
import type { AttendanceState, Friend, Group, Priority, Share, TaskKind } from "@/lib/types";

// ---------------------------------------------------------------------------
// Refresh
// ---------------------------------------------------------------------------

let pulling: Promise<void> | null = null;

/**
 * Pulls everything the server will show you into the local tables. Safe to call
 * from several screens at once; the calls share one request.
 */
export function pullSocial(): Promise<void> {
  if (!pulling) {
    pulling = doPull().finally(() => {
      pulling = null;
    });
  }
  return pulling;
}

type Rows = { data: unknown[] | null; error: { message: string } | null };
type SocialRows = Record<"people" | "groupRows" | "memberRows" | "profileRows" | "shareRows" | "reactionRows" | "progressRows" | "blockRows", Rows>;

/** All of it in one question (migration 0039), or table by table on a server without it. */
async function readSocial(sb: ReturnType<typeof client>, me: string): Promise<SocialRows> {
  const one = await callServer<Record<string, unknown[]>>(sb, "social_pull");
  if (one !== "missing") {
    if ("error" in one) throw new SocialError(readable(one.error.message));
    const d = one.data;
    const part = (k: string): Rows => ({ data: d[k] ?? [], error: null });
    return { people: part("people"), groupRows: part("groups"), memberRows: part("members"), profileRows: part("profiles"), shareRows: part("shares"), reactionRows: part("reactions"), progressRows: part("progress"), blockRows: part("blocks") };
  }
  const [people, groupRows, memberRows, profileRows, shareRows, reactionRows, progressRows, blockRows] = await Promise.all([
    sb.rpc("my_people"),
    sb.from("groups").select("*").is("deleted_at", null),
    sb.from("group_members").select("group_id,user_id"),
    sb.from("profiles").select("user_id,name,avatar"),
    sb.from("shares").select("id,author,group_id,data,created_at,updated_at").is("deleted_at", null).order("created_at", { ascending: false }).limit(500),
    sb.from("share_reactions").select("share_id,user_id,emoji"),
    sb.from("share_progress").select("share_id,user_id,done,submitted"),
    sb.from("blocks").select("blocked").eq("blocker", me),
  ]);
  return { people, groupRows, memberRows, profileRows, shareRows, reactionRows, progressRows, blockRows };
}

async function doPull(): Promise<void> {
  const sb = client();
  const me = await signedInId();
  if (!me) throw new SocialError("You are not signed in.");

  const { people, groupRows, memberRows, profileRows, shareRows, reactionRows, progressRows, blockRows } = await readSocial(sb, me);
  const progressBy = new Map<string, { userId: string; done: boolean; submitted: boolean }[]>();
  for (const r of (progressRows.error ? [] : (progressRows.data ?? [])) as {
    share_id: string;
    user_id: string;
    done: boolean;
    submitted: boolean;
  }[]) {
    const list = progressBy.get(r.share_id) ?? [];
    list.push({ userId: r.user_id, done: r.done, submitted: r.submitted });
    progressBy.set(r.share_id, list);
  }

  const firstError =
    people.error || groupRows.error || memberRows.error || profileRows.error || shareRows.error;
  if (firstError) throw new SocialError(readable(firstError.message));
  // Reactions arrived later than the rest; a project without that table yet
  // should still show everything else rather than failing outright.
  const reactionList = reactionRows.error ? [] : ((reactionRows.data ?? []) as RawReaction[]);

  // --- friends
  const friends: Friend[] = (
    (people.data ?? []) as {
      user_id: string;
      name: string | null;
      avatar: string | null;
      branch: string | null;
      year: number | null;
      section: string | null;
      bio: string | null;
      attendance_state: AttendanceState | null;
      friend_status: "pending" | "accepted";
      requested_by: string;
      requested_at?: number | null;
      since?: number | null;
    }[]
  ).map((r) => ({
    id: r.user_id,
    name: r.name || "A student",
    avatar: r.avatar ?? undefined,
    branch: r.branch ?? undefined,
    year: r.year ?? undefined,
    section: r.section ?? undefined,
    bio: r.bio ?? undefined,
    attendanceState: r.attendance_state ?? null,
    status: r.friend_status,
    theyAsked: r.requested_by !== me,
    requestedAt: r.requested_at ? Number(r.requested_at) : undefined,
    since: r.since ? Number(r.since) : undefined,
    updatedAt: now(),
  }));

  // --- names for whoever posted or joined something
  const names = new Map<string, { name: string; avatar?: string }>();
  for (const p of (profileRows.data ?? []) as {
    user_id: string;
    name: string | null;
    avatar: string | null;
  }[]) {
    names.set(p.user_id, { name: p.name || "A student", avatar: p.avatar ?? undefined });
  }

  // --- groups, with how many people are in each and a few of their faces
  const counts = new Map<string, number>();
  const membersOf = new Map<string, string[]>();
  for (const m of (memberRows.data ?? []) as { group_id: string; user_id: string }[]) {
    counts.set(m.group_id, (counts.get(m.group_id) ?? 0) + 1);
    const list = membersOf.get(m.group_id) ?? [];
    if (list.length < 5) list.push(m.user_id);
    membersOf.set(m.group_id, list);
  }
  const groups: Group[] = (
    (groupRows.data ?? []) as {
      id: string;
      name: string;
      emoji: string | null;
      code: string;
      owner: string;
      updated_at: number;
      photo?: string | null;
      about?: string | null;
    }[]
  ).map((g) => ({
    id: g.id,
    name: g.name,
    emoji: g.emoji,
    photo: g.photo ?? null,
    about: g.about ?? "",
    code: g.code,
    owner: g.owner,
    members: counts.get(g.id) ?? 1,
    faces: (membersOf.get(g.id) ?? []).map((id) => ({
      id,
      name: id === me ? "You" : (names.get(id)?.name ?? "A student"),
      avatar: names.get(id)?.avatar,
    })),
    updatedAt: g.updated_at ?? now(),
  }));

  const groupName = new Map(groups.map((g) => [g.id, g.name]));

  const shares: Share[] = (
    (shareRows.data ?? []) as {
      id: string;
      author: string;
      group_id: string | null;
      data: Partial<ShareDraft>;
      created_at: number;
      updated_at: number;
    }[]
  ).map((r) => {
    const who = names.get(r.author);
    return {
      id: r.id,
      author: r.author,
      authorName: r.author === me ? "You" : (who?.name ?? "A student"),
      authorAvatar: who?.avatar,
      groupId: r.group_id,
      groupName: r.group_id ? (groupName.get(r.group_id) ?? null) : null,
      title: String(r.data?.title ?? "Untitled"),
      notes: String(r.data?.notes ?? ""),
      kind: (r.data?.kind ?? "assignment") as TaskKind,
      subjectName: r.data?.subjectName ?? null,
      dueDate: r.data?.dueDate ?? null,
      dueTime: r.data?.dueTime ?? null,
      room: String(r.data?.room ?? ""),
      priority: (r.data?.priority ?? "normal") as Priority,
      file: r.data?.file ?? null,
      lms: r.data?.lms ?? null,
      progress: (progressBy.get(r.id) ?? []).map((p) => ({
        ...p,
        name: p.userId === me ? "You" : (names.get(p.userId)?.name ?? "A student"),
      })),
      createdAt: r.created_at ?? now(),
      updatedAt: r.updated_at ?? now(),
    };
  });

  const reactions = reactionList.map((r) => ({
    id: `${r.share_id}:${r.user_id}`,
    shareId: r.share_id,
    userId: r.user_id,
    name: r.user_id === me ? "You" : (names.get(r.user_id)?.name ?? "A student"),
    avatar: names.get(r.user_id)?.avatar,
    emoji: r.emoji,
  }));

  // Replace wholesale: the server is the authority on all of these, so a row
  // that is gone from the server should disappear here too.
  await db.transaction("rw", [db.friends, db.groups, db.shares, db.reactions], async () => {
    await db.friends.clear();
    await db.groups.clear();
    await db.shares.clear();
    await db.reactions.clear();
    if (reactions.length) await db.reactions.bulkPut(reactions);
    if (friends.length) await db.friends.bulkPut(friends);
    if (groups.length) await db.groups.bulkPut(groups);
    if (shares.length) await db.shares.bulkPut(shares);
  });
  if (!blockRows.error) {
    const blocked = (blockRows.data ?? []) as { blocked: string }[];
    await db.blocks.clear();
    if (blocked.length)
      await db.blocks.bulkPut(blocked.map((b) => ({ id: b.blocked, name: names.get(b.blocked)?.name ?? "Someone" })));
  }
}

/** Everything local, for signing out. */
export async function clearSocial(): Promise<void> {
  await db.transaction("rw", [db.friends, db.groups, db.shares, db.blocks], async () => {
    await db.friends.clear();
    await db.groups.clear();
    await db.shares.clear();
    await db.blocks.clear();
  });
}
