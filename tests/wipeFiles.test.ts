import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { wipeMyFiles } from "@/lib/wipeFiles";

const tree: Record<string, { id: string | null; name: string }[]> = {
  "snaps:me": [{ id: "1", name: "a.bin" }],
  "assignments:me": [{ id: null, name: "f1" }],
  "assignments:me/f1": [{ id: "2", name: "work.pdf" }],
};

describe("deleting an account", () => {
  it("takes the files too, and one bucket failing does not stop the others", async () => {
    const gone: string[] = [];
    const rows = (table: string) => {
      const q = { select: () => q, eq: () => q, limit: async () => ({ data: [{ data: { path: "g_1/x/notes.pdf" } }, { data: null }] }), maybeSingle: async () => ({ data: { avatar: "p:abcdefghijkl" } }) };
      if (table === "messages" || table === "profiles") return q;
      throw new Error(table);
    };
    const sb = {
      from: rows,
      storage: {
        from: (bucket: string) => ({
          list: async (folder: string) => {
            if (bucket === "snaps") throw new Error("down");
            return { data: tree[`${bucket}:${folder}`] ?? [] };
          },
          remove: async (paths: string[]) => void gone.push(...paths.map((p) => `${bucket}/${p}`)),
        }),
      },
    } as unknown as SupabaseClient;
    await wipeMyFiles(sb, "me");
    expect(gone.sort()).toEqual(["assignments/me/f1/work.pdf", "avatars/a/abcdefghijkl.jpg", "chat-files/g_1/x/notes.pdf"]);
  });
});
