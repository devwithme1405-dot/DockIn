import { beforeEach, describe, expect, it, vi } from "vitest";

const store = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
vi.stubGlobal("window", new EventTarget());

/** The phone: what it has saved, and which build it is. */
const phone = { user: "", pass: "", old: false, camuSays: "right" as string, calls: [] as string[] };
const no = (code: string, message = code) => Promise.reject(Object.assign(new Error(message), { code }));
vi.mock("@/lib/native", () => ({
  isNativeApp: () => true,
  onPhone: () => () => {},
  DockIn: {
    approverState: async () => ({ saved: false, taught: false, hasCreds: !!phone.user, user: phone.user }),
    signInApprover: ({ user, pass }: { user: string; pass: string }) => {
      if (phone.old) return no("UNIMPLEMENTED", "not implemented on android");
      if (pass !== phone.camuSays) return no("wrong");
      Object.assign(phone, { user, pass });
      return Promise.resolve();
    },
    saveApproverCreds: async ({ user, pass }: { user: string; pass: string }) => void Object.assign(phone, { user, pass }),
    forgetApprover: async () => void Object.assign(phone, { user: "", pass: "" }),
    openApprover: async () => void phone.calls.push("page"),
    approveSelf: ({ id }: { id: string }) => (phone.pass === phone.camuSays ? Promise.resolve({ approved: true, status: id }) : no("teach")),
  },
}));
const { approvePass, approverIsFor, approverState, signInApprover } = await import("@/lib/approver");

beforeEach(() => {
  store.clear();
  Object.assign(phone, { user: "", pass: "", old: false, camuSays: "right", calls: [] });
});

describe("the parents' approval login", () => {
  it("typed once, it approves the very first pass; MyCamu's page is never opened", async () => {
    expect(await approvePass("p1")).toEqual({ ok: false, why: "setup" });
    expect(await signInApprover("dad", "oops")).toMatch(/didn't accept/);
    expect((await approverState()).saved).toBe(false);
    expect(await signInApprover("dad", "right")).toBeNull();
    expect(await approvePass("p1")).toEqual({ ok: true, status: "p1" });
    expect(phone.calls).toEqual([]);
  });

  it("works the same on an app that cannot check it first", async () => {
    phone.old = true;
    expect(await signInApprover("dad", "right")).toBeNull();
    expect((await approvePass("p1")).ok).toBe(true);
    await signInApprover("dad", "oops");
    expect(await approvePass("p1")).toEqual({ ok: false, why: "login" });
  });

  it("stays for the same student through a logout, and is gone for the next one", async () => {
    await approverIsFor("me");
    await signInApprover("dad", "right");
    await approverIsFor("me");
    expect((await approverState()).saved).toBe(true);
    await approverIsFor("somebody else");
    expect((await approverState()).saved).toBe(false);
  });
});
