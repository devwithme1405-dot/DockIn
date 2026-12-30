import { db } from "@/lib/db";
import { cleanCode } from "@/lib/social/friends";
import { client, now, readable, rpc, SocialError } from "@/lib/social/rpc";
import { signedInId } from "@/lib/supabase";
import type { Group } from "@/lib/types";

// ---------------------------------------------------------------------------
// Groups
// ---------------------------------------------------------------------------

export async function createGroup(name: string, emoji: string | null): Promise<Group> {
  const row = await rpc<Record<string, unknown> | Record<string, unknown>[]>("create_group", {
    group_name: name.trim().slice(0, 50),
    group_emoji: emoji,
  });
  const r = (Array.isArray(row) ? row[0] : row) as {
    id: string;
    name: string;
    emoji: string | null;
    code: string;
    owner: string;
  } | null;
  // A wrong code comes back empty (the server counts misses, see migration 0024).
  if (!r?.id) throw new SocialError("No group has that code.");
  const group: Group = { ...r, members: 1, updatedAt: now() };
  await db.groups.put(group);
  return group;
}

/** Owner adds friends to a group (new group flow, or later from group info). Returns how many joined. */
export async function addGroupMembers(groupId: string, people: string[]): Promise<number> {
  if (!people.length) return 0;
  const n = await rpc<number>("add_group_members", { gid: groupId, people });
  const added = Number(n) || 0;
  const g = await db.groups.get(groupId);
  if (g) await db.groups.update(groupId, { members: (g.members ?? 1) + added });
  return added;
}

export async function joinGroup(code: string): Promise<Group> {
  const row = await rpc<Record<string, unknown> | Record<string, unknown>[]>("join_group", {
    wanted: cleanCode(code),
  });
  const r = (Array.isArray(row) ? row[0] : row) as {
    id: string;
    name: string;
    emoji: string | null;
    code: string;
    owner: string;
  } | null;
  // A wrong code comes back empty (the server counts misses, see migration 0024).
  if (!r?.id) throw new SocialError("No group has that code.");
  const group: Group = { ...r, members: 1, updatedAt: now() };
  await db.groups.put(group);
  return group;
}

/** Owner only (RLS): rename, describe, or set the group photo ('p:<key>' or null). */
export async function updateGroup(groupId: string, patch: { name?: string; about?: string; photo?: string | null; emoji?: string | null }): Promise<void> {
  const { error } = await client().from("groups").update({ ...patch, updated_at: now() }).eq("id", groupId);
  if (error) throw new SocialError(readable(error.message));
  await db.groups.update(groupId, patch);
}

export async function leaveGroup(groupId: string): Promise<void> {
  const sb = client();
  const me = await signedInId();
  if (!me) throw new SocialError("You are not signed in.");
  const { error } = await sb.from("group_members").delete().eq("group_id", groupId).eq("user_id", me);
  if (error) throw new SocialError(readable(error.message));
  await db.groups.delete(groupId);
  await db.shares.where("groupId").equals(groupId).delete();
}

export interface GroupPerson {
  userId: string;
  name: string;
  avatar?: string;
  branch?: string;
  year?: number;
  role: "owner" | "member";
}

export async function groupPeople(groupId: string): Promise<GroupPerson[]> {
  const rows = await rpc<
    {
      user_id: string;
      name: string | null;
      avatar: string | null;
      branch: string | null;
      year: number | null;
      role: "owner" | "member";
    }[]
  >("group_people", { gid: groupId });
  return (rows ?? []).map((r) => ({
    userId: r.user_id,
    name: r.name || "A student",
    avatar: r.avatar ?? undefined,
    branch: r.branch ?? undefined,
    year: r.year ?? undefined,
    role: r.role,
  }));
}
