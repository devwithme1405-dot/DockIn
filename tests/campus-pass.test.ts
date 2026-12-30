import { describe, expect, it } from "vitest";
import { passTotals, howLong } from "@/lib/campus/passStats";
import { backChoices, understand } from "@/lib/campus/passWords";
import { pickHeard } from "@/lib/campus/voicePick";
import { term, termsBefore } from "@/lib/campus/semester";
import { readTime } from "@/components/campus/TimeBox";
import { placeSemesters } from "@/components/campus/useSem";
import type { PassDraft } from "@/lib/outpass";
import type { CamuPass } from "@/lib/v3/camuPass";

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
    ["abhi nikalna hai 1 ghante me aa jaunga", "dayout | 12-29 | 10:45 | 12-29 | 11:45 | "],
    ["4 ghante bahar jana hai 2 baje se", "dayout | 12-29 | 14:00 | 12-29 | 18:00 | "],
    ["kal lunch ke baad bahar jana hai", "dayout | 12-30 | 14:00 | 12-30 | 19:00 | "],
    ["kal pura din bahar rahunga", "dayout | 12-30 | 09:00 | 12-30 | 19:00 | "],
    ["kal 10 se 1 tak hospital", "dayout | 12-30 | 10:00 | 12-30 | 13:00 | Doctor visit"],
    ["aaj nahi kal 3 baje market jana hai", "dayout | 12-30 | 15:00 | 12-30 | 19:00 | Market"],
    ["i want to go out tomorrow from 3pm to 6pm to meet my friend", "dayout | 12-30 | 15:00 | 12-30 | 18:00 | Meeting a friend"],
    ["leave from 5th jan to 8th jan for brother's wedding", "leave | 01-05 | 08:00 | 01-08 | 19:00 | Family function"],
    ["interview hai 3 jan ko noida me 9 baje", "dayout | 01-03 | 09:00 | 01-03 | 19:00 | Interview"],
    ["passport office kal 9:30", "dayout | 12-30 | 09:30 | 12-30 | 19:00 | Passport office"],
    ["parso subah 9 baje se shaam 6 baje tak delhi jana hai", "dayout | 12-31 | 09:00 | 12-31 | 18:00 | Going to Delhi"],
    ["bimar hu 2 din ki leave chahiye", "leave | 12-29 | 10:45 | 12-30 | 19:00 | Medical"],
    ["कल 4 बजे मार्केट जाना है", "dayout | 12-30 | 16:00 | 12-30 | 19:00 | Market"],
    ["kal mummy papa se milne 11 baje 3 baje tak", "dayout | 12-30 | 11:00 | 12-30 | 15:00 | Meeting parents"],
    ["i want to go out today at 4", "dayout | 12-29 | 16:00 | 12-29 | 19:00 | "],
    ["going out at 5 pm today, will be back by 7", "dayout | 12-29 | 17:00 | 12-29 | 19:00 | "],
    ["can you make a day out for tomorrow 2 to 6", "dayout | 12-30 | 14:00 | 12-30 | 18:00 | "],
    ["i need a pass for tomorrow morning 9 to 12 for bank work", "dayout | 12-30 | 09:00 | 12-30 | 12:00 | Bank work"],
    ["book a day out for saturday 11 am to 5 pm for a movie", "dayout | 01-02 | 11:00 | 01-02 | 17:00 | Movie"],
    ["i'm going home on friday and coming back on monday", "leave | 01-01 | 08:00 | 01-04 | 19:00 | Going home"],
    ["going home this friday, back on sunday evening", "leave | 01-01 | 08:00 | 01-03 | 19:00 | Going home"],
    ["going home this friday at 4 pm, back on sunday by 6", "leave | 01-01 | 16:00 | 01-03 | 18:00 | Going home"],
    ["i need leave from tomorrow till sunday", "leave | 12-30 | 08:00 | 01-03 | 19:00 | "],
    ["leave for 3 days starting tomorrow because of fever", "leave | 12-30 | 08:00 | 01-01 | 19:00 | Fever"],
    ["i will leave at quarter past four and return at half past six", "dayout | 12-29 | 16:15 | 12-29 | 18:30 | "],
    ["out for two hours from 3", "dayout | 12-29 | 15:00 | 12-29 | 17:00 | "],
    ["stepping out for an hour at 4", "dayout | 12-29 | 16:00 | 12-29 | 17:00 | "],
    ["out in 20 minutes, back by 5", "dayout | 12-29 | 11:00 | 12-29 | 17:00 | "],
    ["back by 6 today, leaving at 3", "dayout | 12-29 | 15:00 | 12-29 | 18:00 | "],
    ["i want to go home tomorrow and return after 4 days", "leave | 12-30 | 08:00 | 01-03 | 19:00 | Going home"],
    ["i wanna go to grand venice tomorrow around 3 and come back around 6:30", "dayout | 12-30 | 15:00 | 12-30 | 18:30 | Going to Grand Venice Mall"],
    ["let me out on the 3rd from 10 till 4 for my passport", "dayout | 01-03 | 10:00 | 01-03 | 16:00 | Passport office"],
    ["i have a wedding on 2 january, going home from 1 to 4", "leave | 01-01 | 08:00 | 01-04 | 19:00 | Family function"],
    ["tomorrow 1530 to 1800 market", "dayout | 12-30 | 15:30 | 12-30 | 18:00 | Market"],
    ["4 to 6 pm tomorrow, movie", "dayout | 12-30 | 16:00 | 12-30 | 18:00 | Movie"],
    ["for photography club shoot tomorrow 2 to 5", "dayout | 12-30 | 14:00 | 12-30 | 17:00 | Photography club shoot"],
    ["going to hospitl tommorow at 10", "dayout | 12-30 | 10:00 | 12-30 | 19:00 | Doctor visit"],
    ["wensday 2 to 5 grosery shoping", "dayout | 12-30 | 14:00 | 12-30 | 17:00 | Shopping"],
    ["they out tomorrow 4 to 7", "dayout | 12-30 | 16:00 | 12-30 | 19:00 | "],
    ["on duty leave for hackathon 8 to 10 january", "leave | 01-08 | 08:00 | 01-10 | 19:00 | Event"],
    ["kal dopahar 2 baje nikalna hai aur 5 baje tak wapas aana hai", "dayout | 12-30 | 14:00 | 12-30 | 17:00 | "],
    ["wapas 6 baje tak aana hai, 2 baje nikalna hai kal market", "dayout | 12-30 | 14:00 | 12-30 | 18:00 | Market"],
    ["parso ghar ja raha hu aur 5 tareekh ko wapas aaunga", "leave | 12-31 | 08:00 | 01-05 | 19:00 | Going home"],
    ["friday ko 4 baje ghar jaunga aur sunday ko 6 baje tak wapas aa jaunga", "leave | 01-01 | 16:00 | 01-03 | 18:00 | Going home"],
    ["ghar jana hai kal, 3 din baad wapas", "leave | 12-30 | 08:00 | 01-02 | 19:00 | Going home"],
    ["mausi ke ghar jana hai sunday 11 se 4", "dayout | 01-03 | 11:00 | 01-03 | 16:00 | Meeting family"],
    ["sector 62 jana hai kal 3 baje", "dayout | 12-30 | 15:00 | 12-30 | 19:00 | Going to Sector 62"],
    ["paune chaar baje se sawa chhe baje tak", "dayout | 12-29 | 15:45 | 12-29 | 18:15 | "],
    ["kal subah das baje se shaam paanch baje tak bahar rahunga", "dayout | 12-30 | 10:00 | 12-30 | 17:00 | "],
    ["half an hour me nikal raha hu market", "dayout | 12-29 | 11:10 | 12-29 | 19:00 | Market"],
    ["kl 2-5 mkt", "dayout | 12-30 | 14:00 | 12-30 | 17:00 | Market"],
    ["tomorow mrng 9 30 bank", "dayout | 12-30 | 09:30 | 12-30 | 19:00 | Bank work"],
    ["didi ki shaadi hai 2 se 6 january tak ghar jana hai", "leave | 01-02 | 08:00 | 01-06 | 19:00 | Family function"],
    ["मुझे कल दोपहर दो बजे से छह बजे तक बाहर जाना है", "dayout | 12-30 | 14:00 | 12-30 | 18:00 | "],
    ["शुक्रवार को घर जाना है रविवार को वापस आऊंगा", "leave | 01-01 | 08:00 | 01-03 | 19:00 | Going home"],
    ["शनिवार को ग्यारह बजे से चार बजे तक दोस्त से मिलने जाना है", "dayout | 01-02 | 11:00 | 01-02 | 16:00 | Meeting a friend"],
    ["दो जनवरी से पांच जनवरी तक घर जाना है", "leave | 01-02 | 08:00 | 01-05 | 19:00 | Going home"],
    ["कल साढ़े चार बजे से साढ़े छह बजे तक शॉपिंग", "dayout | 12-30 | 16:30 | 12-30 | 18:30 | Shopping"],
    ["आई नीड आउटपास फॉर टुमारो थ्री टू सिक्स पीएम फॉर शॉपिंग", "dayout | 12-30 | 15:00 | 12-30 | 18:00 | Shopping"],
    ["टुमारो मॉर्निंग नाइन टू ट्वेल्व बैंक", "dayout | 12-30 | 09:00 | 12-30 | 12:00 | Bank work"],
    ["आधे घंटे में निकलना है छह बजे तक वापस", "dayout | 12-29 | 11:10 | 12-29 | 18:00 | "],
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
    ["change the time to 4:30", "dayout | 12-30 | 16:30 | 12-30 | 18:00 | Market"],
    ["friday instead", "dayout | 01-01 | 16:00 | 01-01 | 18:00 | Market"],
    ["back at 5:30", "dayout | 12-30 | 16:00 | 12-30 | 17:30 | Market"],
    ["add one more hour", "dayout | 12-30 | 16:00 | 12-30 | 19:00 | Market"],
    ["half an hour late", "dayout | 12-30 | 16:30 | 12-30 | 18:00 | Market"],
    ["movie ke liye", "dayout | 12-30 | 16:00 | 12-30 | 18:00 | Movie"],
    ["पांच बजे कर दो", "dayout | 12-30 | 17:00 | 12-30 | 18:00 | Market"],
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

describe("the mic", () => {
  it("takes the guess that makes a pass, and the first one on a tie", () => {
    expect(pickHeard(["they are kal chaar baj", "day out kal 4 baje market", "the out call"], NOW)).toBe("day out kal 4 baje market");
    expect(pickHeard(["कल चार बजे मार्केट", "कल चार मार्केट"], NOW)).toBe("कल चार बजे मार्केट");
    expect(pickHeard(["kal 4 baje bank", "kal 5 baje bank"], NOW)).toBe("kal 4 baje bank");
  });
});

describe("a time typed by hand", () => {
  it.each([
    ["4", true, "16:00"], ["430", true, "16:30"], ["4:30", false, "04:30"], ["4.30 pm", false, "16:30"], ["1630", false, "16:30"], ["9am", true, "09:00"], ["12", true, "12:00"], ["1030", false, "10:30"], ["10 15", false, "10:15"],
  ])("%s", (raw, pm, want) => expect(readTime(raw, pm)?.hm).toBe(want));
  it("waits when it is not a time yet", () => {
    for (const t of ["", "4:3", "75", "99", "abc", "0"]) expect(readTime(t, true)).toBeNull();
  });
});

describe("semesters MyCamu names", () => {
  const before = termsBefore(term(2027, false), { roll: "S25CSEU0001" }, "2026-12-29");
  it("puts each in its own term and leaves out what it cannot place", () => {
    const raw = JSON.stringify([
      { sem: "a", name: "Semester I", n: 1, present: 212, total: 260, subjects: [{ id: "x", name: "Maths", code: "M1", present: 40, total: 50 }] },
      { sem: "b", name: "?", n: 0, present: 10, total: 20, subjects: [] },
      { sem: "c", name: "Semester 2", n: 2, present: 0, total: 0, subjects: [] },
    ]);
    expect(placeSemesters(raw, before)).toEqual([{ key: "2025-odd", label: "Sem 1", present: 212, total: 260, last: "2025-12-03", subjects: [{ name: "Maths", code: "M1", present: 40, total: 50 }] }]);
    expect(placeSemesters("not json", before)).toEqual([]);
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
