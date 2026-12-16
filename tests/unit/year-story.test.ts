import { describe, expect, it } from "vitest";
import { CATCH_UP_DAY, splitYear, type StoryViewing } from "@/utils/yearStory";

const day = (watchedOn: string, n: number, prefix = "movie:") =>
  Array.from({ length: n }, (_, i) => ({ key: `${prefix}${watchedOn}-${i}`, watchedOn }));

describe("splitYear", () => {
  it("counts a day of six or more as catching up, and the rest as watched", () => {
    const viewings: StoryViewing[] = [
      ...day("2026-02-03", 50),
      ...day("2026-02-10", 1),
      ...day("2026-05-18", CATCH_UP_DAY),
      ...day("2026-05-20", CATCH_UP_DAY - 1),
      ...day("2026-12-07", 2),
    ];
    const s = splitYear(viewings);
    expect(s.catchUpDays).toBe(2);
    expect(s.caughtUp).toBe(50 + CATCH_UP_DAY);
    expect(s.asWatched).toBe(1 + (CATCH_UP_DAY - 1) + 2);
    expect(s.months[1]).toEqual({ live: 1, caughtUp: 50 });
    expect(s.months[4]).toEqual({ live: CATCH_UP_DAY - 1, caughtUp: CATCH_UP_DAY });
    expect(s.busiestLiveMonth).toEqual({ month: 4, count: CATCH_UP_DAY - 1 });
    expect(s.firstLive?.watchedOn).toBe("2026-02-10");
    expect(s.latestLive?.watchedOn).toBe("2026-12-07");
  });

  it("leaves a year with no catch-up days whole", () => {
    const s = splitYear([...day("2026-03-01", 2), ...day("2026-03-08", 3)]);
    expect(s.catchUpDays).toBe(0);
    expect(s.caughtUp).toBe(0);
    expect(s.asWatched).toBe(5);
  });

  it("lists each title logged as watched once, most recent first", () => {
    const s = splitYear([
      { key: "movie:1", watchedOn: "2026-01-05" },
      { key: "movie:2", watchedOn: "2026-02-05" },
      { key: "movie:1", watchedOn: "2026-03-05" },
    ]);
    expect(s.liveKeys).toEqual(["movie:1", "movie:2"]);
  });

  it("has nothing to say about an empty year", () => {
    const s = splitYear([]);
    expect(s.busiestLiveMonth).toBeNull();
    expect(s.firstLive).toBeNull();
    expect(s.liveKeys).toEqual([]);
  });
});
