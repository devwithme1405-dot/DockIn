import { db } from "@/lib/db";
import { notifyPush } from "@/lib/push";
import { pullSocial } from "@/lib/social/pull";
import { client, now, readable, rpc, SocialError } from "@/lib/social/rpc";
import { signedInId } from "@/lib/supabase";

// ---------------------------------------------------------------------------
// Friends
// ---------------------------------------------------------------------------

export interface CodePreview {
  userId: string;
  name: string;
  avatar?: string;
  branch?: string;
  year?: number;
}

export const cleanCode = (raw: string) => raw.toUpperCase().replace(/[^A-Z0-9]/g, "");

/** Who a code belongs to, so you can check the name before sending a request. */
export async function peekCode(code: string): Promise<CodePreview | null> {
  const rows = await rpc<
    { user_id: string; name: string; avatar: string | null; branch: string | null; year: number | null }[]
  >("peek_code", { wanted: cleanCode(code) });
  const r = rows?.[0];
  if (!r) return null;
  return {
    userId: r.user_id,
    name: r.name || "A student",
    avatar: r.avatar ?? undefined,
    branch: r.branch ?? undefined,
    year: r.year ?? undefined,
  };
}

/** Sends a request, or accepts theirs if they already sent you one. */
export async function addFriend(code: string): Promise<"pending" | "accepted"> {
  const row = await rpc<{ status: "pending" | "accepted" } | { status: "pending" | "accepted" }[]>(
    "add_friend",
    { wanted: cleanCode(code) },
  );
  const r = Array.isArray(row) ? row[0] : row;
  notifyPush({ type: "friend", code: cleanCode(code) });
  return r?.status ?? "pending";
}

/** Someone on a friend's list, and where I stand with them. */
export interface FriendOfFriend {
  userId: string;
  name: string;
  avatar?: string;
  branch?: string;
  year?: number;
  relation: "me" | "friend" | "sent" | "received" | null;
}

/** Who a friend of mine is friends with (only friends can see this). */
export async function friendsOf(userId: string): Promise<FriendOfFriend[]> {
  const rows = await rpc<
    { user_id: string; name: string | null; avatar: string | null; branch: string | null; year: number | null; relation: FriendOfFriend["relation"] }[]
  >("friends_of", { target: userId });
  const order = { received: 0, null: 1, sent: 2, friend: 3, me: 4 } as Record<string, number>;
  return (rows ?? [])
    .map((r) => ({
      userId: r.user_id,
      name: r.name || "A student",
      avatar: r.avatar ?? undefined,
      branch: r.branch ?? undefined,
      year: r.year ?? undefined,
      relation: r.relation ?? null,
    }))
    .sort((a, b) => order[String(a.relation)] - order[String(b.relation)] || a.name.localeCompare(b.name));
}

/** A friend request to someone on a friend's list (or accepts theirs). */
export async function requestFriend(userId: string): Promise<"pending" | "accepted"> {
  const row = await rpc<{ status: "pending" | "accepted" } | { status: "pending" | "accepted" }[]>("request_friend", { them: userId });
  const r = Array.isArray(row) ? row[0] : row;
  notifyPush({ type: "friend", to: userId });
  void pullSocial().catch(() => {});
  return r?.status ?? "pending";
}

export async function acceptFriend(userId: string): Promise<void> {
  const sb = client();
  const me = await signedInId();
  if (!me) throw new SocialError("You are not signed in.");
  const [a, b] = me < userId ? [me, userId] : [userId, me];
  const { error } = await sb
    .from("friends")
    .update({ status: "accepted", updated_at: now() })
    .eq("a", a)
    .eq("b", b);
  if (error) throw new SocialError(readable(error.message));
  await db.friends.update(userId, { status: "accepted", theyAsked: false });
  notifyPush({ type: "friend", to: userId });
}

/** Blocks someone: no requests either way, no one-to-one chat; any friendship ends. */
export async function blockUser(userId: string, name: string): Promise<void> {
  const sb = client();
  const me = await signedInId();
  if (!me) throw new SocialError("You are not signed in.");
  const { error } = await sb.from("blocks").upsert({ blocker: me, blocked: userId });
  if (error) throw new SocialError(readable(error.message));
  const [a, b] = me < userId ? [me, userId] : [userId, me];
  await sb.from("friends").delete().eq("a", a).eq("b", b);
  await db.friends.delete(userId);
  await db.blocks.put({ id: userId, name });
}

export async function unblockUser(userId: string): Promise<void> {
  const sb = client();
  const me = await signedInId();
  if (!me) throw new SocialError("You are not signed in.");
  const { error } = await sb.from("blocks").delete().eq("blocker", me).eq("blocked", userId);
  if (error) throw new SocialError(readable(error.message));
  await db.blocks.delete(userId);
}

export async function removeFriend(userId: string): Promise<void> {
  const sb = client();
  const me = await signedInId();
  if (!me) throw new SocialError("You are not signed in.");
  const [a, b] = me < userId ? [me, userId] : [userId, me];
  const { error } = await sb.from("friends").delete().eq("a", a).eq("b", b);
  if (error) throw new SocialError(readable(error.message));
  await db.friends.delete(userId);
}
