import { describe, expect, it } from "vitest";
import { after, classesLeft, keepSemester, nextTerm, outlook, outlookLine, phaseOf, seatsOf, term, termName, termOf, termsBefore, termsNow } from "@/lib/campus/semester";
import { joinLabs, moment, type DayClassInfo, type MomentInput } from "@/lib/campus/day";
import { skyAt } from "@/lib/campus/sky";
import { mealsOf } from "@/lib/meals";
import type { CamuPeriod, CamuState } from "@/lib/native";

describe("which semester", () => {
  it("knows Sem 3 ended on 3 Dec 2026 and Sem 4 starts on 4 Jan 2027", () => {
    expect(termOf("2026-12-29").key).toBe("2026-odd");
    expect(termOf("2027-01-03").key).toBe("2026-odd");
    expect(termOf("2027-01-04").key).toBe("2027-even");
    expect(termOf("2027-07-20").key).toBe("2027-odd");
    expect(term(2026, true).end).toBe("2026-12-03");
    expect(term(2026, true).estimated).toBe(false);
    expect(term(2027, false).estimated).toBe(true);
    expect(nextTerm(termOf("2026-12-29")).start).toBe("2027-01-04");
  });
  it("uses the end date the student set", () => {
    const t = termOf("2027-02-01", { "2027-even": "2027-05-07" });
    expect(t.end).toBe("2027-05-07");
    expect(t.estimated).toBe(false);
  });
  it("names it from the enrolment number, the year, or the months", () => {
    expect(termName(termOf("2026-12-29"), { roll: "S25CSEU0000" }, "2026-12-29")).toBe("Sem 3");
    expect(termName(termOf("2027-01-04"), { roll: "S25CSEU0000" }, "2027-01-04")).toBe("Sem 4");
    expect(termName(termOf("2027-01-04"), { year: 2 }, "2026-12-29")).toBe("Sem 4");
    expect(termName(termOf("2026-10-01"), {}, "2026-12-29")).toBe("Jul–Dec 2026");
  });
  it("tells live, over and fresh apart", () => {
    const at = (today: string, last: string | null, days: string[]) => phaseOf(today, last, termsNow(today, days.map((date) => ({ date, subId: "x" }))).now);
    expect(at("2026-11-10", "2026-11-09", ["2026-11-14"]).phase).toBe("live");
    expect(at("2026-12-29", "2026-12-02", ["2026-12-03"]).phase).toBe("over");
    // The first day of the new semester while Camu still answers with the old one.
    const jan = at("2027-01-04", "2026-12-02", ["2026-12-03"]);
    expect(jan.phase).toBe("fresh");
    expect(jan.data.key).toBe("2026-odd");
    expect(jan.now.key).toBe("2027-even");
    expect(at("2027-01-05", "2027-01-05", ["2027-01-08"]).phase).toBe("live");
    // Teaching ran longer than expected: still live.
    expect(at("2027-05-03", "2027-05-01", ["2027-04-29", "2027-04-30", "2027-05-03", "2027-05-07"]).phase).toBe("live");
  });
  it("believes MyCamu's timetable over the calendar", () => {
    const old = ["2026-12-01", "2026-12-02", "2026-12-03"].map((date) => ({ date, subId: "old" }));
    const now = (today: string, days: string[], subId = "new", more = old) => termsNow(today, [...more, ...days.map((date) => ({ date, subId }))]);
    // Sem 4 classes from 31 Dec: that day is Sem 4, with or without last semester's timetable.
    for (const more of [old, []]) {
      expect(now("2026-12-31", ["2026-12-31", "2027-01-04"], "new", more).now).toMatchObject({ key: "2027-even", start: "2026-12-31", end: "2027-04-30" });
      expect(now("2027-01-02", ["2026-12-31", "2027-01-04"], "new", more).now.start).toBe("2026-12-31");
      expect(now("2027-01-20", ["2026-12-31", "2027-01-04", "2027-01-20"], "new", more).now.start).toBe("2026-12-31");
    }
    // Posted, not begun.
    const eve = now("2026-12-29", ["2026-12-31"]);
    expect([eve.now.key, eve.next.key, eve.next.start]).toEqual(["2026-odd", "2027-even", "2026-12-31"]);
    // Late instead of early.
    expect(now("2027-01-05", ["2027-01-11"]).now).toMatchObject({ key: "2027-even", start: "2027-01-11" });
    // A phone connected in the middle of a semester sees two weeks of it: the usual dates stand.
    expect(now("2027-03-10", ["2027-03-03", "2027-03-15"], "new", []).now.start).toBe("2027-01-04");
    // Extra classes and exams after the last teaching day are still the old semester.
    expect(now("2026-12-07", ["2026-12-04", "2026-12-07"]).now).toMatchObject({ key: "2026-odd", end: "2026-12-07" });
    expect(now("2026-12-15", ["2026-12-15"], "old").now.key).toBe("2026-odd");
    // Marked on its first day: this semester's, though the calendar says December.
    expect(phaseOf("2026-12-31", "2026-12-31", now("2026-12-31", ["2026-12-31"]).now).phase).toBe("live");
  });
});

describe("skips are never more than the classes left", () => {
  it("bounds them", () => {
    // 176 of 245 is 71.8%: below 75, with 4 classes left it cannot be reached.
    const o = outlook(176, 245, 4, 75);
    expect(o.skips).toBe(0);
    expect(o.reachable).toBe(false);
    expect(o.back).toBe(null);
    expect(outlookLine(o, 75)).toBe("Even attending all, 72% at most");
    // 95 of 100, only 3 left: the old sum said 26.
    expect(outlook(95, 100, 3, 75).skips).toBe(3);
    expect(outlook(95, 100, null, 75).skips).toBe(26);
  });
  it("agrees with a brute-force count for every small case", () => {
    for (let held = 0; held <= 14; held++)
      for (let att = 0; att <= held; att++)
        for (let left = 0; left <= 12; left++)
          for (const target of [50, 65, 75, 80, 100]) {
            const o = outlook(att, held, left, target);
            const ok = (skip: number) => held + left === 0 || (att + left - skip) * 100 >= target * (held + left);
            let best = 0;
            for (let s = 0; s <= left; s++) if (ok(s)) best = s;
            expect(o.skips).toBe(ok(0) ? best : 0);
            expect(o.reachable).toBe(ok(0));
            expect(o.skips).toBeLessThanOrEqual(left);
            if (ok(0)) expect(o.need).toBe(left - best);
          }
  });
  it("a semester that has not begun is zero, not 100%", () => {
    const o = outlook(0, 0, 40, 75);
    expect(o.pct).toBe(null);
    expect(o.skips).toBe(10);
    expect(outlookLine(o, 75)).toBe("No classes marked yet");
  });
  it("what one more miss or class does", () => {
    expect(after(71, 87, 1, "skip")!.toFixed(1)).toBe("80.7");
    expect(after(71, 87, 1, "attend")!.toFixed(1)).toBe("81.8");
  });
});

const p = (date: string, from: string, subId: string): CamuPeriod => ({ date, from, to: "", name: subId, code: subId, subId, room: "", teacher: "", kind: "", status: "" });

describe("classes left", () => {
  const id = (x: { subId: string }) => x.subId;
  const jan = term(2027, false, { "2027-even": "2027-01-22" });
  it("repeats the usual week, skips closed days, and never borrows last semester's", () => {
    const camu = { connected: true, periods: [p("2026-11-30", "09:00", "old"), p("2027-01-04", "09:00", "a"), p("2027-01-05", "09:00", "b"), p("2027-01-05", "10:00", "a")] } as CamuState;
    const r = classesLeft({ camu, subjectId: id, closed: (d) => d === "2027-01-12", from: "2027-01-04", hm: "08:00", term: jan })!;
    // Mondays 4, 11, 18 → a; Tuesdays 5, (12 closed), 19 → a + b
    expect(r.by.get("a")).toBe(5);
    expect(r.by.get("b")).toBe(2);
    expect(r.by.has("old")).toBe(false);
    expect(r.total).toBe(7);
  });
  it("today counts only what has not started", () => {
    const camu = { connected: true, periods: [p("2027-01-05", "09:00", "b"), p("2027-01-05", "14:00", "a")] } as CamuState;
    expect(classesLeft({ camu, subjectId: id, closed: () => false, from: "2027-01-05", hm: "10:00", term: { ...jan, end: "2027-01-05" } })!.total).toBe(1);
  });
  it("says nothing when this semester has no timetable yet", () => {
    const camu = { connected: true, periods: [p("2026-11-30", "09:00", "old")] } as CamuState;
    expect(classesLeft({ camu, subjectId: id, closed: () => false, from: "2027-01-04", hm: "08:00", term: jan })).toBe(null);
  });
});

describe("finished semesters are kept", () => {
  const sem = { key: "2026-odd", label: "Sem 3", present: 71, total: 87, last: "2026-12-02", subjects: [] };
  it("once, updated only by a fuller copy", () => {
    const one = keepSemester(undefined, sem);
    expect(one).toHaveLength(1);
    expect(keepSemester(one, sem)).toBe(one);
    expect(keepSemester(one, { ...sem, total: 20, present: 10 })).toBe(one);
    expect(keepSemester(one, { ...sem, total: 88, present: 72 })[0].total).toBe(88);
    expect(keepSemester(one, { ...sem, key: "x", total: 0 })).toBe(one);
  });
});

describe("seats", () => {
  const m = (date: string, status: string) => ({ date, start: "09:00", status });
  it("one per class in order, plus the ones to come", () => {
    expect(seatsOf([m("2027-01-05", "absent"), m("2027-01-04", "present"), m("2027-01-06", "unmarked")], 1, 2, 3).join("")).toBe("pauuu");
  });
  it("trusts the totals when the list is short or ahead", () => {
    expect(seatsOf([m("2027-01-05", "absent")], 2, 3, 0).join("")).toBe("ppa");
    expect(seatsOf([m("2027-01-05", "absent"), m("2027-01-06", "absent")], 2, 3, 0).join("")).toBe("ppa");
  });
});

const c = (from: number, to: number, room: string, name = room, status: DayClassInfo["status"] = null): DayClassInfo => ({ from, to, room, name, short: name.slice(0, 6), status });
const MEALS = mealsOf([
  { meal: "Breakfast", label: "Breakfast 07:30 AM - 09:30 AM", items: "INDORI POHA\nTea / Coffee", color: "" },
  { meal: "Lunch", label: "Lunch 12:00 PM - 03:00 PM", items: "Kadai Paneer\nRoti", color: "" },
  { meal: "Snack", label: "Snack 5:00 PM - 06:00 PM", items: "Tea", color: "" },
  { meal: "Dinner", label: "Dinner 08:00 PM - 10:00 PM", items: "", color: "" },
]);

describe("labs", () => {
  it("joins back-to-back periods of one class in one room", () => {
    expect(joinLabs([c(565, 625, "P-LA-203"), c(630, 690, "P-CC-315"), c(690, 750, "P-CC-315")]).map((x) => [x.from, x.to])).toEqual([
      [565, 625],
      [630, 750],
    ]);
    expect(joinLabs([c(1, 2, "A", "x"), c(3, 4, "A", "y")])).toHaveLength(2);
  });
});

describe("semesters from before DockIn", () => {
  it("lists every one done, newest first", () => {
    const now = term(2027, false);
    expect(termsBefore(now, { roll: "S25CSEU0001" }, "2026-12-29").map((x) => [x.term.key, x.label])).toEqual([
      ["2026-odd", "Sem 3"],
      ["2026-even", "Sem 2"],
      ["2025-odd", "Sem 1"],
    ]);
    expect(termsBefore(term(2026, true), { roll: "S26CSEU0001" }, "2026-08-01")).toEqual([]);
    expect(termsBefore(now, {}, "2026-12-29")).toEqual([]);
  });
  it("lets the real figures replace typed ones", () => {
    const typed = { key: "2026-odd", label: "Sem 3", present: 300, total: 400, last: "2026-12-03", subjects: [], typed: true };
    const real = { key: "2026-odd", label: "Sem 3", present: 240, total: 338, last: "2026-12-03", subjects: [] };
    expect(keepSemester([typed], real)).toEqual([real]);
    expect(keepSemester([{ ...real, total: 340 }], real)[0].total).toBe(340);
  });
});

describe("what Today leads with", () => {
  const base: MomentInput = { t: 600, name: "Asha", classes: [c(565, 625, "P-LA-203", "DBMS"), c(860, 920, "N-204", "OS")], meals: MEALS, free: [], holiday: null, semOver: false, nextSem: null, hasTimetable: true, dueToday: null, exam: null, tomorrow: null, outpass: true };
  const at = (t: number, more: Partial<MomentInput> = {}) => moment({ ...base, t, ...more });
  it("follows the day", () => {
    expect(at(545).title).toBe("P-LA-203");
    expect(at(545).over).toBe("Starts in 20 min");
    expect(at(600).progress).toBeCloseTo(35 / 60);
    expect(at(700, { free: ["Aman"] }).line).toBe("Aman is free too");
    expect(at(745).title).toBe("Kadai Paneer");
    expect(at(1000).title).toBe("Step out?");
    expect(at(1100, { dueToday: { title: "OS assignment", time: 1439 } }).title).toBe("OS assignment");
    expect(at(1390, { tomorrow: { from: 500, room: "X", name: "DBMS" } }).title).toBe("First class 8:20");
  });
  it("holidays, breaks and an empty phone", () => {
    expect(at(660, { classes: [], holiday: "Republic Day" }).title).toBe("Republic Day");
    expect(at(660, { classes: [], semOver: true, nextSem: "Mon, 4 Jan" }).line).toContain("Mon, 4 Jan");
    expect(at(660, { classes: [], meals: [], hasTimetable: false }).action?.go).toBe("connect");
  });
  it("never throws or shows nothing, any minute", () => {
    for (let t = 0; t < 1440; t += 7) for (const cl of [base.classes, []]) expect(at(t, { classes: cl }).title.length).toBeGreaterThan(0);
  });
});

describe("sky", () => {
  it("is a real colour every minute, dark at night", () => {
    for (let t = 0; t < 1440; t++) for (const v of [skyAt(t).top, skyAt(t).low, skyAt(t).far, skyAt(t).wall]) expect(v).toMatch(/^#[0-9a-f]{6}$/);
    expect(skyAt(1380).night).toBe(true);
    expect(skyAt(1380).on).toBe("#ffffff");
    expect(skyAt(720).on).toBe("#15171c");
  });
});
