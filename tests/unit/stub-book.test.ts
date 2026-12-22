import { describe, expect, it } from "vitest";
import {
  byMonth,
  daysBetween,
  earlierLabel,
  hasCompany,
  keepStub,
  monthName,
  monthRange,
  planBook,
  runLabel,
  splitMonths,
  stubCount,
  stubLine,
  stubPeople,
  stubStamp,
} from "@/lib/profile/stubBook";
import { diaryOpenTo } from "@/lib/profile/access";
import { readyYear } from "@/lib/profile/yearWindow";
import { CATCH_UP_DAY, catchUpDays, splitYear } from "@/utils/yearStory";
import type { Companion } from "@/utils/viewings";

const on = (day: string, n: number) => Array.from({ length: n }, () => day);

const person = (over: Partial<Companion>): Companion => ({ id: 1, userId: null, name: null, username: null, avatarUrl: null, linkedViewingId: null, ...over });

describe("planBook", () => {
  const dates = [
    ...on("2026-12-07", 2),
    ...on("2026-11-25", 3),
    ...on("2026-11-24", 1),
    // A run of catching up across two days, and a lone one.
    ...on("2026-08-13", 57),
    ...on("2026-08-14", 106),
    ...on("2026-05-18", CATCH_UP_DAY),
    ...on("2026-05-20", CATCH_UP_DAY - 1),
    ...on("2026-02-27", 27),
    ...on("2025-12-31", 4),
  ];
  const plan = planBook(2026, dates);

  it("counts the year's months from the days logged as watched, newest first", () => {
    expect(plan.months).toEqual([
      { month: "2026-12", live: 2 },
      { month: "2026-11", live: 4 },
      { month: "2026-05", live: CATCH_UP_DAY - 1 },
    ]);
    expect(plan.live).toBe(2 + 4 + CATCH_UP_DAY - 1);
  });

  it("keeps the days of catching up apart, by the story's own rule", () => {
    expect(plan.caughtUp).toBe(57 + 106 + CATCH_UP_DAY + 27);
    expect(plan.catchUp).toEqual(["2026-02-27", "2026-05-18", "2026-08-13", "2026-08-14"]);
    // The same days splitYear calls catching up.
    const split = splitYear(dates.filter((d) => d.startsWith("2026")).map((watchedOn, i) => ({ key: `movie:${i}`, watchedOn })));
    expect(split.catchUpDays).toBe(plan.catchUp.length);
    expect(split.caughtUp).toBe(plan.caughtUp);
  });

  it("joins consecutive days of catching up into one run, newest first", () => {
    expect(plan.runs).toEqual([
      { from: "2026-08-13", to: "2026-08-14", days: ["2026-08-13", "2026-08-14"], count: 163 },
      { from: "2026-05-18", to: "2026-05-18", days: ["2026-05-18"], count: CATCH_UP_DAY },
      { from: "2026-02-27", to: "2026-02-27", days: ["2026-02-27"], count: 27 },
    ]);
  });

  it("runs across a month's end", () => {
    const p = planBook(2026, [...on("2026-07-31", 8), ...on("2026-08-01", 9)]);
    expect(p.runs).toHaveLength(1);
    expect(runLabel(p.runs[0])).toBe("Brought in 31 July to 1 August");
  });

  it("has an empty plan for an empty year", () => {
    expect(planBook(2026, [])).toEqual({ year: 2026, months: [], runs: [], catchUp: [], live: 0, caughtUp: 0 });
  });
});

describe("catchUpDays", () => {
  it("names a date with six or more titles", () => {
    expect([...catchUpDays([...on("2026-01-01", 6), ...on("2026-01-02", 5)])]).toEqual(["2026-01-01"]);
  });
});

describe("the words on the book", () => {
  it("labels runs of catching up", () => {
    expect(runLabel({ from: "2026-08-18", to: "2026-08-18" })).toBe("Brought in 18 August");
    expect(runLabel({ from: "2026-08-13", to: "2026-08-18" })).toBe("Brought in 13 to 18 August");
  });

  it("names months and the earlier row", () => {
    expect(monthName("2026-09")).toBe("September");
    expect(earlierLabel(["2026-09", "2026-06", "2026-01"])).toBe("September back to January");
    expect(earlierLabel(["2026-03"])).toBe("March");
    expect(earlierLabel([])).toBe("");
  });

  it("stamps a stub with its day", () => {
    expect(stubStamp("2026-12-07")).toBe("Mon 7 Dec");
  });

  it("counts stubs in words", () => {
    expect(stubCount(1)).toBe("1 stub");
    expect(stubCount(1200)).toBe("1,200 stubs");
  });

  it("knows a month's first and last day", () => {
    expect(monthRange("2024-02")).toEqual({ from: "2024-02-01", to: "2024-02-29" });
    expect(monthRange("2026-12")).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(daysBetween(["2026-01-31", "2026-02-01", "2026-02-28", "2026-03-01"], "2026-02-01", "2026-02-28")).toEqual(["2026-02-01", "2026-02-28"]);
  });
});

describe("a stub's line", () => {
  const home = { itemType: "movie" as const, place: "home" as const, companions: [] };

  it("says what it was and where", () => {
    expect(stubLine(home)).toBe("Film · at home");
    expect(stubLine({ ...home, itemType: "tv", place: "cinema" })).toBe("Series · at the cinema");
    expect(stubLine({ ...home, place: "other" })).toBe("Film · out");
  });

  it("prints a name that isn't on letsee, and leaves people on letsee to their faces", () => {
    const companions = [person({ name: "Ana" }), person({ id: 2, userId: "u1", username: "sam", avatarUrl: null })];
    expect(stubLine({ ...home, companions })).toBe("Film · at home · with Ana");
    expect(stubPeople({ companions })).toEqual([{ username: "sam", avatarUrl: null }]);
  });

  it("leaves out someone whose account is gone", () => {
    const companions = [person({ userId: "gone" })];
    expect(stubLine({ ...home, companions })).toBe("Film · at home");
    expect(hasCompany({ companions })).toBe(false);
  });
});

describe("filters", () => {
  const film = { itemType: "movie" as const, place: "home" as const, companions: [] };
  const show = { ...film, itemType: "tv" as const };
  const together = { ...film, companions: [person({ name: "Ana" })] };

  it("keeps what each filter asks for", () => {
    expect([film, show, together].filter((e) => keepStub(e, "all"))).toHaveLength(3);
    expect([film, show, together].filter((e) => keepStub(e, "films"))).toEqual([film, together]);
    expect([film, show, together].filter((e) => keepStub(e, "series"))).toEqual([show]);
    expect([film, show, together].filter((e) => keepStub(e, "with"))).toEqual([together]);
  });
});

describe("splitMonths", () => {
  const months = ["2026-12", "2026-11", "2026-10", "2026-09", "2026-06", "2026-01"];

  it("opens the latest three and folds the rest", () => {
    expect(splitMonths(months, null)).toEqual({ recent: ["2026-12", "2026-11", "2026-10"], earlier: ["2026-09", "2026-06", "2026-01"] });
  });

  it("opens as far back as the month someone came for", () => {
    expect(splitMonths(months, "2026-06")).toEqual({ recent: ["2026-12", "2026-11", "2026-10", "2026-09", "2026-06"], earlier: ["2026-01"] });
    expect(splitMonths(months, "2026-11").earlier).toEqual(["2026-09", "2026-06", "2026-01"]);
    expect(splitMonths(months, "2026-03").recent).toHaveLength(3);
  });
});

describe("byMonth", () => {
  it("groups entries in date order without reordering them", () => {
    const groups = byMonth([{ watchedOn: "2026-12-07" }, { watchedOn: "2026-12-01" }, { watchedOn: "2026-11-30" }]);
    expect(groups.map((g) => [g.month, g.items.length])).toEqual([
      ["2026-12", 2],
      ["2026-11", 1],
    ]);
  });
});

describe("diaryOpenTo", () => {
  it("opens a diary as the profile does", () => {
    expect(diaryOpenTo("private", true, false, true)).toBe(true);
    expect(diaryOpenTo("public", false, false, true)).toBe(true);
    expect(diaryOpenTo(null, false, false, true)).toBe(true);
    expect(diaryOpenTo("followers", false, true, true)).toBe(true);
    expect(diaryOpenTo("followers", false, false, true)).toBe(false);
    expect(diaryOpenTo("private", false, true, true)).toBe(false);
  });

  it("answers to the diary switch for everyone but its owner", () => {
    expect(diaryOpenTo("public", false, false, false)).toBe(false);
    expect(diaryOpenTo("followers", false, true, false)).toBe(false);
    expect(diaryOpenTo("public", true, false, false)).toBe(true);
    // Never set is on: that's what every account starts with.
    expect(diaryOpenTo("public", false, false, null)).toBe(true);
  });
});

describe("readyYear", () => {
  it("offers the year from 15 December to 15 January only", () => {
    expect(readyYear(new Date(2026, 11, 14))).toBeNull();
    expect(readyYear(new Date(2026, 11, 15))).toBe(2026);
    expect(readyYear(new Date(2026, 11, 31))).toBe(2026);
    expect(readyYear(new Date(2027, 0, 15))).toBe(2026);
    expect(readyYear(new Date(2027, 0, 16))).toBeNull();
    expect(readyYear(new Date(2026, 6, 1))).toBeNull();
  });
});
