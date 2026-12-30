import { describe, expect, it } from "vitest";
import { dayOff, holidayPic, longWeekend } from "@/lib/campus/dayoff";
import { moodAt, newYearLine, seasonOf } from "@/lib/campus/season";
import { waiting, type SnapState } from "@/lib/campus/snaps";

describe("the New Year look", () => {
  it("comes and goes by itself", () => {
    expect(["2026-12-23", "2026-12-24", "2026-12-31", "2027-01-05", "2027-01-06", "2027-07-01"].map(seasonOf)).toEqual([null, "newyear", "newyear", "newyear", null, null]);
  });
  it("counts down, turns, and stops", () => {
    expect(newYearLine("2026-12-29")).toEqual({ text: "2027 in 3 days", day: false });
    expect(newYearLine("2026-12-30")?.text).toBe("2027 in 2 days");
    expect(newYearLine("2026-12-31", 600)?.text).toBe("2027 begins tonight");
    expect(newYearLine("2026-12-31", 1240)?.text).toBe("2027 in 4 hours");
    expect(newYearLine("2026-12-31", 1425)?.text).toBe("2027 in 15 min");
    expect(newYearLine("2027-01-01")).toEqual({ text: "Happy New Year 2027", day: true });
    expect(newYearLine("2027-01-03")?.text).toBe("Welcome to 2027");
    expect(newYearLine("2027-02-01")).toBeNull();
  });
  it("has a picture for every minute", () => {
    expect([0, 354, 355, 460, 720, 1042, 1174, 1175, 1439].map(moodAt)).toEqual(["night", "night", "dusk", "day", "day", "dusk", "dusk", "night", "night"]);
  });
});

describe("why there is no class", () => {
  const brk = { name: "x", next: "Sem 4", from: "2026-12-04", back: "2027-01-04" };
  const sun = { name: "Sunday", kind: "weekend" };
  it("is the break, also on its Sundays, with the days left", () => {
    expect(dayOff({ date: "2026-12-29", closure: null, brk })).toMatchObject({ kind: "break", title: "Semester break", line: "Sem 4 starts Mon, 4 Jan", left: 6, pic: "mug" });
    expect(dayOff({ date: "2027-01-03", closure: sun, brk })).toMatchObject({ kind: "break", left: 1 });
  });
  it("keeps a holiday's own name inside the break", () => {
    expect(dayOff({ date: "2027-01-01", closure: { name: "New Year's Day", kind: "festival" }, brk })).toMatchObject({ title: "New Year's Day", pic: "party", left: 3 });
  });
  it("is over the day classes begin, and was not there while they ran", () => {
    expect(dayOff({ date: "2027-01-04", closure: null, brk })).toBeNull();
    expect(dayOff({ date: "2026-12-03", closure: null, brk })).toBeNull();
  });
  it("is a holiday or a weekend in between", () => {
    expect(dayOff({ date: "2027-03-26", closure: { name: "Good Friday", kind: "festival" }, brk })).toMatchObject({ kind: "holiday", line: "3 days off, Fri to Sun" });
    expect(dayOff({ date: "2027-02-14", closure: sun, brk: null })).toMatchObject({ kind: "weekend", title: "Sunday" });
  });
  it("knows long weekends", () => {
    expect(longWeekend("2027-01-26")).toBeNull();
    expect(longWeekend("2027-03-22")).toBe("3 days off, Sat to Mon");
  });
  it("picks a fitting picture", () => {
    expect(["Holi", "Republic Day", "Diwali / Deepavali", "Bakrid / Eid al Adha", "College foundation day"].map(holidayPic)).toEqual(["holi", "flag", "diya", "star", "sun"]);
  });
});

describe("snaps waiting for me", () => {
  const now = Date.now();
  const snap = (id: string, sender: string, at: number, more = {}) => ({ id, sender, receiver: "me", at, until: now + 1000, opened: false, ...more });
  const s: SnapState = { ready: new Set(), at: 0, problem: null, stories: [], streaks: new Map(), sending: [], plus: true, list: [snap("b", "x", 2), snap("a", "x", 1), snap("c", "y", 3), snap("d", "x", 0, { opened: true }), snap("e", "x", 0, { until: now - 1 }), snap("f", "me", 0, { receiver: "x" })] };
  it("leaves out opened, expired and my own, oldest first", () => {
    expect(waiting(s, "me").map((x) => x.id)).toEqual(["a", "b", "c"]);
    expect(waiting(s, "me", "y").map((x) => x.id)).toEqual(["c"]);
  });
});
