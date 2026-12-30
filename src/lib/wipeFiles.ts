import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Deleting an account takes its rows by itself (the database's cascade), but not
 * its files. These go first, while the login that owns them still exists:
 * snaps, shared assignments, documents sent in chats, and the profile photo.
 */
export async function wipeMyFiles(sb: SupabaseClient, me: string): Promise<void> {
  const box = (name: string) => sb.storage.from(name);

  /** Every file under a folder. A folder comes back from the server without an id. */
  async function under(bucket: string, folder: string, depth = 2): Promise<string[]> {
    const { data } = await box(bucket).list(folder, { limit: 1000 });
    const found = await Promise.all((data ?? []).map((f) => (f.id ? [`${folder}/${f.name}`] : depth > 1 ? under(bucket, `${folder}/${f.name}`, depth - 1) : [])));
    return found.flat();
  }

  async function sentInChats(): Promise<string[]> {
    const { data } = await sb.from("messages").select("data").eq("author", me).eq("kind", "file").limit(1000);
    return ((data ?? []) as { data: { path?: string } | null }[]).map((m) => m.data?.path).filter((p): p is string => !!p);
  }

  async function photo(): Promise<string[]> {
    const { data } = await sb.from("profiles").select("avatar").eq("user_id", me).maybeSingle();
    const key = (data as { avatar: string | null } | null)?.avatar?.match(/^p:([a-z0-9]{12})$/)?.[1];
    return key ? [`a/${key}.jpg`] : [];
  }

  const jobs: [string, () => Promise<string[]>][] = [
    ["snaps", () => under("snaps", me)],
    ["assignments", () => under("assignments", me)],
    ["chat-files", sentInChats],
    ["avatars", photo],
  ];
  // One that fails does not keep the account from being deleted.
  await Promise.all(
    jobs.map(async ([bucket, find]) => {
      try {
        const paths = await find();
        for (let i = 0; i < paths.length; i += 100) await box(bucket).remove(paths.slice(i, i + 100));
      } catch {
        /* the rows still go */
      }
    }),
  );
}
