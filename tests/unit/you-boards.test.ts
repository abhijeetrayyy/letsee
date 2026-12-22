import { describe, expect, it } from "vitest";
import { episodesLine, keepLater, laterFilters, seasonProgress, setPicks, setWords } from "@components/profile/v2/profileLogic";
import { knownByLine, seenLine, type SeenFilm } from "@components/person/youAndThem";

describe("watching now: how far through the season", () => {
  const seasons = [
    { season_number: 0, episode_count: 3 },
    { season_number: 1, episode_count: 6 },
    { season_number: 2, episode_count: 8 },
  ];
  it("counts against the season's own episodes", () => {
    expect(seasonProgress({ season: 1, seen: 3, next: { s: 1, e: 4 } }, seasons)).toEqual({ seen: 3, of: 6, next: { s: 1, e: 4 } });
  });
  it("goes on to the next season, and nowhere when there isn't one", () => {
    expect(seasonProgress({ season: 1, seen: 6, next: { s: 1, e: 7 } }, seasons)?.next).toEqual({ s: 2, e: 1 });
    expect(seasonProgress({ season: 2, seen: 8, next: { s: 2, e: 9 } }, seasons)?.next).toBeNull();
  });
  it("says nothing about a season the show doesn't list, and never more than there are", () => {
    expect(seasonProgress({ season: 4, seen: 2, next: { s: 4, e: 3 } }, seasons)).toBeNull();
    expect(seasonProgress({ season: 1, seen: 9, next: { s: 1, e: 10 } }, seasons)?.seen).toBe(6);
  });
});

describe("a stub's line for a series", () => {
  const eps = (season: number, ...episodes: number[]) => episodes.map((episode) => ({ season, episode }));
  it("says which episodes in words", () => {
    expect(episodesLine([])).toBeNull();
    expect(episodesLine(eps(1, 3))).toBe("Season 1, episode 3");
    expect(episodesLine(eps(1, 2, 1))).toBe("Season 1, episodes 1 and 2");
    expect(episodesLine(eps(2, 1, 2, 3))).toBe("Season 2, episodes 1 to 3");
    expect(episodesLine(eps(1, 1, 4, 6))).toBe("Season 1, 3 episodes");
    expect(episodesLine([...eps(1, 1, 2), ...eps(2, 1)])).toBe("Seasons 1 and 2, 3 episodes");
    expect(episodesLine([...eps(1, 1), ...eps(2, 1), ...eps(3, 1)])).toBe("3 seasons, 3 episodes");
  });
  it("counts an episode once, and leaves specials out", () => {
    expect(episodesLine([...eps(1, 1, 1), ...eps(0, 5)])).toBe("Season 1, episode 1");
  });
});

describe("a set's card", () => {
  it("shows some of what's seen and some of what's ahead, in the set's order", () => {
    const work = Array.from({ length: 20 }, (_, i) => i);
    const picks = setPicks(work, (n) => n >= 10);
    expect(picks).toHaveLength(8);
    expect(picks.filter((n) => n >= 10)).toHaveLength(4);
    expect([...picks].sort((a, b) => a - b)).toEqual(picks);
    expect(setPicks([1, 2, 3], () => false)).toEqual([1, 2, 3]);
    expect(setPicks(work, () => true)).toHaveLength(8);
    expect(setPicks(work, (n) => n === 0)).toHaveLength(8);
  });
  it("puts it in one line", () => {
    expect(setWords(["Prisoners", "Enemy"], ["Sicario", "Arrival"])).toBe("Prisoners and Enemy so far. Sicario and Arrival are still ahead.");
    expect(setWords([], ["Sicario"])).toBe("Sicario is waiting.");
    expect(setWords(["a", "b", "c", "d"], ["e"])).toBe("a, b, c and 1 more so far. e is still ahead.");
    expect(setWords(["a"], [])).toBe("Every one of them, seen.");
  });
});

describe("Later: under two hours", () => {
  const items = [
    { itemType: "movie" as const, from: null, runtime: 100 },
    { itemType: "movie" as const, from: null, runtime: 150 },
    { itemType: "movie" as const, from: null, runtime: null },
    { itemType: "tv" as const, from: null, runtime: 50 },
  ];
  it("only claims it of a film whose length is known", () => {
    expect(laterFilters(items).find((f) => f.key === "short")?.count).toBe(1);
    expect(items.filter((i) => keepLater(i, "short"))).toHaveLength(1);
    expect(laterFilters(items.slice(1)).some((f) => f.key === "short")).toBe(false);
  });
});

describe("a person's lines", () => {
  it("names the parts people know them by, from their credits", () => {
    const best = [
      { title: "No Country for Old Men", characters: ["Anton Chigurh"] },
      { title: "The Oscars", characters: ["Self"] },
      { title: "Dune", characters: ["Stilgar"] },
      { title: "Dune: Part Two", characters: ["Stilgar"] },
      { title: "Skyfall", characters: ["Silva"] },
    ];
    expect(knownByLine(best, "Acting")).toBe("Anton Chigurh in No Country for Old Men, Stilgar in Dune and Silva in Skyfall.");
    expect(knownByLine(best.slice(0, 2), "Acting")).toBeNull();
    expect(knownByLine([{ title: "Arrival", jobs: ["Director"] }, { title: "Sicario", jobs: ["Director"] }, { title: "Other", jobs: ["Producer"] }], "Directing")).toBe("Arrival and Sicario.");
  });
  it("says how many you've seen, for a narrow card", () => {
    const f = (mark: "Favourite" | "Watched") => ({ mark }) as SeenFilm;
    expect(seenLine([])).toBe("None seen yet.");
    expect(seenLine([f("Favourite"), f("Favourite"), f("Watched")])).toBe("Three seen, and two of them are favourites.");
    expect(seenLine([f("Favourite")])).toBe("One seen, and it's a favourite.");
    expect(seenLine([f("Watched")])).toBe("One seen.");
  });
});
