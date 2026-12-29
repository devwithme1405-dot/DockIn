import { describe, expect, it } from "vitest";
import { passTotals, howLong } from "@/lib/campus/passStats";
import { backChoices, understand } from "@/lib/campus/passWords";
import type { PassDraft } from "@/lib/outpass";
import type { CamuPass } from "@/lib/v3/pass";

// Tuesday 29 Dec 2026, 10:40 am.
const NOW = new Date("2026-12-29T10:40:00");
const say = (t: string, prev?: PassDraft) => {
  const r = understand(t, NOW, prev);
  const d = r.draft;
  return [d.kind, d.fromDate.slice(5), d.fromTime, d.toDate.slice(5), d.toTime, d.reason].join(" | ");
};

describe("the outpass robot", () => {
  it.each([
    ["kal 4 baje market jaana hai", "dayout | 12-30 | 16:00 | 12-30 | 19:00 | Market"],
    ["kal shaam ko bahar jana hai 7 tak", "dayout | 12-30 | 17:00 | 12-30 | 19:00 | "],
    ["friday ko ghar jana hai sunday wapas aaunga", "leave | 01-01 | 08:00 | 01-03 | 19:00 | Going home"],
    ["shukravar ko ghar jana hai ravivar ko wapas", "leave | 01-01 | 08:00 | 01-03 | 19:00 | Going home"],
    ["is weekend ghar jana hai", "leave | 01-02 | 08:00 | 01-03 | 19:00 | Going home"],
    ["ek hafte ke liye ghar jana hai friday se", "leave | 01-01 | 08:00 | 01-07 | 19:00 | Going home"],
    ["kal ghar jana hai 3 din ke liye", "leave | 12-30 | 08:00 | 01-01 | 19:00 | Going home"],
    ["5 ko ghar jana hai 8 ko wapas", "leave | 01-05 | 08:00 | 01-08 | 19:00 | Going home"],
    ["15 min me nikal raha hu dinner ke liye", "dayout | 12-29 | 10:55 | 12-29 | 19:00 | Food outside"],
    ["aadhe ghante me nikalna hai market", "dayout | 12-29 | 11:10 | 12-29 | 19:00 | Market"],
    ["abhi nikalna hai 1 ghante me aa jaunga", "dayout | 12-29 | 10:50 | 12-29 | 11:50 | "],
    ["4 ghante bahar jana hai 2 baje se", "dayout | 12-29 | 14:00 | 12-29 | 18:00 | "],
    ["kal lunch ke baad bahar jana hai", "dayout | 12-30 | 14:00 | 12-30 | 19:00 | "],
    ["kal pura din bahar rahunga", "dayout | 12-30 | 09:00 | 12-30 | 19:00 | "],
    ["kal 10 se 1 tak hospital", "dayout | 12-30 | 10:00 | 12-30 | 13:00 | Doctor visit"],
    ["aaj nahi kal 3 baje market jana hai", "dayout | 12-30 | 15:00 | 12-30 | 19:00 | Market"],
    ["i want to go out tomorrow from 3pm to 6pm to meet my friend", "dayout | 12-30 | 15:00 | 12-30 | 18:00 | Meeting a friend"],
    ["leave from 5th jan to 8th jan for brother's wedding", "leave | 01-05 | 08:00 | 01-08 | 19:00 | Brother wedding"],
    ["interview hai 3 jan ko noida me 9 baje", "dayout | 01-03 | 09:00 | 01-03 | 19:00 | Interview"],
    ["passport office kal 9:30", "dayout | 12-30 | 09:30 | 12-30 | 19:00 | Passport office"],
    ["parso subah 9 baje se shaam 6 baje tak delhi jana hai", "dayout | 12-31 | 09:00 | 12-31 | 18:00 | Going to Delhi"],
    ["bimar hu 2 din ki leave chahiye", "leave | 12-29 | 10:45 | 12-30 | 19:00 | Medical"],
    ["कल 4 बजे मार्केट जाना है", "dayout | 12-30 | 16:00 | 12-30 | 19:00 | Market"],
    ["kal mummy papa se milne 11 baje 3 baje tak", "dayout | 12-30 | 11:00 | 12-30 | 15:00 | Meeting parents"],
  ])("%s", (words, want) => expect(say(words)).toBe(want));

  const now: PassDraft = { kind: "dayout", leaveType: "Leave", fromDate: "2026-12-30", fromTime: "16:00", toDate: "2026-12-30", toTime: "18:00", reason: "Market" };
  it.each([
    ["5 baje kar do", "dayout | 12-30 | 17:00 | 12-30 | 18:00 | Market"],
    ["wapas 7 baje kar do", "dayout | 12-30 | 16:00 | 12-30 | 19:00 | Market"],
    ["ek ghanta aur", "dayout | 12-30 | 16:00 | 12-30 | 19:00 | Market"],
    ["parso kar do", "dayout | 12-31 | 16:00 | 12-31 | 18:00 | Market"],
    ["kal nahi parso", "dayout | 12-31 | 16:00 | 12-31 | 18:00 | Market"],
    ["reason movie kar do", "dayout | 12-30 | 16:00 | 12-30 | 18:00 | Movie"],
    ["3 baje se 5 baje kar do", "dayout | 12-30 | 15:00 | 12-30 | 17:00 | Market"],
    ["leave kar do", "leave | 12-30 | 16:00 | 12-31 | 18:00 | Market"],
  ])("changes the pass on the form: %s", (words, want) => {
    expect(understand(words, NOW, now).edited).toBe(true);
    expect(say(words, now)).toBe(want);
  });

  it("starts a new pass when the words are a new request", () => {
    expect(understand("friday ko 3 baje movie dekhne jana hai doston ke saath aur khana", NOW, now).edited).toBe(false);
  });

  it("asks when a trip home has no return day", () => {
    const r = understand("friday ko ghar jana hai", NOW);
    expect(r.needBack).toBe(true);
    expect(backChoices(r.draft.fromDate).map((c) => c.date)).toEqual(["2027-01-02", "2027-01-03", "2027-01-04"]);
  });

  it("never leaves a pass outside MyCamu's hours", () => {
    for (const t of ["aaj 9 baje raat", "kal subah 4 baje", "kal 8 pm tak", "kal 5 ghante 5 baje se"]) {
      const d = understand(t, NOW).draft;
      expect(d.fromTime >= "06:00" && d.toTime <= "19:00", t).toBe(true);
    }
  });
});

describe("pass totals", () => {
  const p = (o: Partial<CamuPass>): CamuPass => ({ id: "x", kind: "dayout", type: "Day Out Pass", fromDate: "2026-12-05", fromTime: "15:00", toDate: "2026-12-05", toTime: "19:00", reason: "", state: "back", parent: "approved", files: 0, ...o });
  const list = [
    p({ outAt: "2026-12-05T10:00:00Z", inAt: "2026-12-05T13:00:00Z" }),
    p({ outAt: "2026-12-06T10:00:00Z", inAt: "2026-12-06T11:00:00Z" }),
    p({ state: "cancelled", outAt: "2026-12-06T10:00:00Z", inAt: "2026-12-06T18:00:00Z" }),
    p({ fromDate: "2026-11-05", toDate: "2026-11-05" }),
    p({ kind: "leave", fromDate: "2026-12-10", toDate: "2026-12-13" }),
    p({ kind: "leave", fromDate: "2026-10-10", toDate: "2026-10-11" }),
  ];
  it("counts what really happened", () => {
    expect(passTotals(list, "2026-12")).toEqual({ dayouts: 2, leaves: 1, nights: 3, avgOut: 120, timed: 2, longest: 180 });
    expect(passTotals(list)).toMatchObject({ dayouts: 3, leaves: 2, nights: 4 });
    expect(passTotals([]).avgOut).toBeNull();
    expect(howLong(200)).toBe("3h 20m");
  });
});
