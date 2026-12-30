import { groupThread, sendMessage } from "@/lib/chat";
import { db } from "@/lib/db";
import { notifyPush } from "@/lib/push";
import { dropAssignment } from "@/lib/social/files";
import { pullSocial } from "@/lib/social/pull";
import { client, now, readable, SocialError } from "@/lib/social/rpc";
import type { ShareDraft } from "@/lib/social/types";
import { signedInId } from "@/lib/supabase";

/** Posts an assignment to a group, or sends it to the friends you picked. */
export async function shareTask(
  draft: ShareDraft,
  to: { groupId: string } | { friendIds: string[] },
): Promise<void> {
  const sb = client();
  const me = await signedInId();
  if (!me) throw new SocialError("You are not signed in.");

  const groupId = "groupId" in to ? to.groupId : null;
  const { data, error } = await sb
    .from("shares")
    .insert({
      author: me,
      group_id: groupId,
      kind: "task",
      data: draft,
      created_at: now(),
      updated_at: now(),
    })
    .select("id")
    .single();
  if (error) {
    // The file was uploaded before the post; with no post it can never be read,
    // so it goes rather than sitting there forever.
    if (draft.file) await dropAssignment(draft.file.path);
    throw new SocialError(readable(error.message));
  }

  if ("friendIds" in to && to.friendIds.length > 0) {
    const { error: tErr } = await sb
      .from("share_targets")
      .insert(to.friendIds.map((user_id) => ({ share_id: data.id, user_id })));
    if (tErr) {
      // Nobody can see a share with no audience, so take it back rather than
      // leaving a post that reached no one. Deleting the row takes its file with
      // it, through the trigger in migration 7.
      await sb.from("shares").delete().eq("id", data.id);
      if (draft.file) await dropAssignment(draft.file.path);
      throw new SocialError(readable(tErr.message));
    }
  }
  notifyPush({ type: "share", id: data.id });
  // In a group, the task also lands in the group chat as a card, so the
  // conversation shows who added what (the push above already told everyone).
  if (groupId) {
    void sendMessage(groupThread(groupId), "", {
      silent: true,
      task: {
        title: draft.title,
        kind: draft.kind,
        dueDate: draft.dueDate ?? null,
        dueTime: draft.dueTime ?? null,
        subject: draft.subjectName ?? null,
        shareId: data.id,
      },
    }).catch(() => {});
  }
  await pullSocial();
}

/** Withdraws something you posted, for everyone. */
export async function unshare(shareId: string): Promise<void> {
  const local = await db.shares.get(shareId);
  const { error } = await client().from("shares").delete().eq("id", shareId);
  if (error) throw new SocialError(readable(error.message));
  // The trigger on `shares` clears the object as well; this is the belt to its
  // braces, and the only path that runs when the trigger is not installed yet.
  if (local?.file) await dropAssignment(local.file.path);
  await db.shares.delete(shareId);
}

// ---------------------------------------------------------------------------
// Your own reaction to a shared item (synced with the rest of your data)
// ---------------------------------------------------------------------------

export async function setShareDone(shareId: string, done: boolean): Promise<void> {
  const t = now();
  const existing = await db.shareState.get(shareId);
  await db.shareState.put({
    ...(existing ?? { createdAt: t, submitted: false, submittedAt: null }),
    id: shareId,
    done,
    doneAt: done ? t : null,
    hidden: existing?.hidden ?? false,
    updatedAt: t,
    deletedAt: null,
  });
  void shareProgress(shareId, { done, submitted: done ? (existing?.submitted ?? false) : false });
}

/** Tells the group how far you have got. Best-effort: your own state is already saved. */
async function shareProgress(shareId: string, p: { done: boolean; submitted: boolean }): Promise<void> {
  try {
    const sb = client();
    const me = await signedInId();
    if (!me) return;
    await sb.from("share_progress").upsert({
      share_id: shareId,
      user_id: me,
      done: p.done,
      submitted: p.submitted,
      updated_at: new Date().toISOString(),
    });
    const local = await db.shares.get(shareId);
    if (local) {
      const others = (local.progress ?? []).filter((x) => x.userId !== me);
      await db.shares.update(shareId, { progress: [...others, { userId: me, name: "You", ...p }] });
    }
  } catch {
    /* offline: the next change or pull carries it */
  }
}

/** The faces a student actually reaches for. Six is plenty; a palette is noise. */
export const REACTIONS = ["👍", "🔥", "😂", "🙏", "😭", "🎉"] as const;

/**
 * React to a shared assignment, or change your mind, or take it back.
 *
 * One reaction per person: tapping the same face again removes it, tapping
 * another replaces it. A post cannot fill up with twenty tiny pictures, which
 * is the only way this stays readable on a phone.
 */
export async function react(shareId: string, emoji: string | null): Promise<void> {
  const sb = client();
  const me = await signedInId();
  if (!me) throw new SocialError("You are not signed in.");

  if (emoji === null) {
    const { error } = await sb
      .from("share_reactions")
      .delete()
      .eq("share_id", shareId)
      .eq("user_id", me);
    if (error) throw new SocialError(readable(error.message));
    await db.reactions.delete(`${shareId}:${me}`);
    return;
  }

  const { error } = await sb
    .from("share_reactions")
    .upsert({ share_id: shareId, user_id: me, emoji }, { onConflict: "share_id,user_id" });
  if (error) throw new SocialError(readable(error.message));

  // Put it on screen now rather than after a round trip: a reaction that waits
  // half a second to appear feels broken, and the pull will correct it anyway.
  const mine = await db.profile.get("me");
  await db.reactions.put({
    id: `${shareId}:${me}`,
    shareId,
    userId: me,
    name: "You",
    avatar: mine?.avatar,
    emoji,
  });
}

export async function setShareSubmitted(shareId: string, submitted: boolean): Promise<void> {
  const t = now();
  const existing = await db.shareState.get(shareId);
  await db.shareState.put({
    id: shareId,
    done: submitted ? true : (existing?.done ?? false),
    doneAt: submitted ? (existing?.doneAt ?? t) : (existing?.doneAt ?? null),
    hidden: existing?.hidden ?? false,
    submitted,
    submittedAt: submitted ? t : null,
    createdAt: existing?.createdAt ?? t,
    updatedAt: t,
    deletedAt: null,
  });
  void shareProgress(shareId, { done: submitted ? true : (existing?.done ?? false), submitted });
}

export async function hideShare(shareId: string, hidden = true): Promise<void> {
  const t = now();
  const existing = await db.shareState.get(shareId);
  await db.shareState.put({
    id: shareId,
    done: existing?.done ?? false,
    doneAt: existing?.doneAt ?? null,
    submitted: existing?.submitted ?? false,
    submittedAt: existing?.submittedAt ?? null,
    hidden,
    createdAt: existing?.createdAt ?? t,
    updatedAt: t,
    deletedAt: null,
  });
}
