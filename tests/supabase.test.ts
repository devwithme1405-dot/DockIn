import { beforeEach, describe, expect, it, vi } from "vitest";

let answer: () => Promise<unknown>;
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ auth: { getSession: () => answer() } }) }));
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://x.supabase.co";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";

const saved = new Map<string, string>();
vi.stubGlobal("window", {});
vi.stubGlobal("localStorage", { get length() { return saved.size; }, key: (i: number) => [...saved.keys()][i] ?? null, getItem: (k: string) => saved.get(k) ?? null });
const { signedInId } = await import("@/lib/supabase");

describe("who is signed in", () => {
  beforeEach(() => saved.clear());

  it("is the session's own", async () => {
    answer = async () => ({ data: { session: { user: { id: "a" } } } });
    expect(await signedInId()).toBe("a");
  });
  it("is what the phone saved when the line is dead: a weak signal never looks like signed out", async () => {
    answer = async () => { throw new TypeError("Failed to fetch"); };
    saved.set("sb-x-auth-token", JSON.stringify({ user: { id: "b" } }));
    expect(await signedInId()).toBe("b");
  });
  it("is nobody when nothing is saved", async () => {
    answer = async () => ({ data: { session: null } });
    expect(await signedInId()).toBeNull();
  });
});
