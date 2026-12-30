import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { romanise } from "@/lib/v3/romanise";
import { passProblem, tidyPass } from "@/lib/v3/savePass";
import { parsePass } from "@/lib/outpass";

// Thursday 26 Nov 2026, 11:00
const NOW = new Date(2026, 10, 26, 11, 0);
const TODAY = "2026-11-26";

describe("Hindi", () => {
  it("reads a Hindi outpass through the same parser", () => {
    const p = parsePass(romanise("कल 3 बजे डे आउट पास"), NOW);
    expect(p).toMatchObject({ kind: "dayout", fromDate: "2026-11-27", fromTime: "15:00", toTime: "19:00" });
  });
});

describe("outpass rules", () => {
  it("a day out is one day, ends by 7 PM, and gets a default reason", () => {
    const p = tidyPass({ kind: "dayout", leaveType: "Leave", fromDate: TODAY, fromTime: "15:00", toDate: "2026-11-29", toTime: "21:00", reason: "." });
    expect(p).toMatchObject({ toDate: TODAY, toTime: "19:00", reason: "Personal work" });
  });

  it("says what is wrong before saving", () => {
    const base = { kind: "dayout" as const, leaveType: "Leave" as const, fromDate: TODAY, fromTime: "15:00", toDate: TODAY, toTime: "19:00", reason: "Market" };
    expect(passProblem(base, false, NOW)).toBeNull();
    expect(passProblem({ ...base, fromDate: "2026-11-25", toDate: "2026-11-25" }, false, NOW)).toMatch(/already gone/);
    expect(passProblem({ ...base, fromTime: "19:30", toTime: "19:00" }, false, NOW)).toMatch(/ends before/);
    const leave = { ...base, kind: "leave" as const, toDate: "2026-11-28" };
    expect(passProblem(leave, false, NOW)).toMatch(/screenshot/);
    expect(passProblem(leave, true, NOW)).toBeNull();
    expect(passProblem({ ...leave, leaveType: "On Duty" }, false, NOW)).toBeNull();
  });
});
