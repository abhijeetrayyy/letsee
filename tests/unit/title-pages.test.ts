import { describe, expect, it } from "vitest";
import { firstHiddenSeason, furthestOf, seasonNamedIn, spoilerLevel } from "@/utils/title/spoilers";
import { buildSeasonMap, formatMinutes, minutesOf, ratingBands, type MapSeason } from "@/utils/title/seasonMap";
import { evenings, paceOf, sinceLine } from "@/utils/title/pace";
import { castReasons, climbReason, collectionReasons, isSeen, listOf, makerReason, seenIn, type Marks } from "@/utils/title/forYou";
import { moreLikeThis, relatedKind } from "@/utils/title/related";
import { countryTable, releaseStory } from "@/utils/title/releaseStory";
import { buildRelatedReason, communityReason, type RelatedItem, type RelatedSeed } from "@/utils/related";
import { fitTonight } from "@components/detail/FitsTonight";
import type { PersonWorkResponse, WorkItem } from "@/app/api/person-work/route";

const set = (...keys: string[]) => new Set(keys);

describe("spoiler shield", () => {
  const watched = set("1:1", "1:2", "1:3");
  const opts = { shield: true, watched, place: { s: 1, e: 3 }, next: { s: 1, e: 4 } };

  it("opens what you've watched, holds the synopsis of the next, hides what's past it", () => {
    expect(spoilerLevel({ s: 1, e: 2 }, opts)).toBe("open");
    expect(spoilerLevel({ s: 1, e: 4 }, opts)).toBe("next");
    expect(spoilerLevel({ s: 1, e: 5 }, opts)).toBe("hidden");
    expect(spoilerLevel({ s: 2, e: 1 }, opts)).toBe("hidden");
  });

  it("treats an episode you skipped as behind you, not ahead", () => {
    expect(spoilerLevel({ s: 1, e: 2 }, { ...opts, watched: set("1:1", "1:3") })).toBe("open");
  });

  it("shows everything when the shield is off", () => {
    expect(spoilerLevel({ s: 6, e: 6 }, { ...opts, shield: false })).toBe("open");
  });

  it("keeps specials hidden until watched, and treats a fresh viewer's S1 E1 as next", () => {
    expect(spoilerLevel({ s: 0, e: 1 }, opts)).toBe("hidden");
    expect(spoilerLevel({ s: 0, e: 1 }, { ...opts, watched: set("0:1") })).toBe("open");
    expect(spoilerLevel({ s: 1, e: 1 }, { shield: true, watched: set(), place: null, next: { s: 1, e: 1 } })).toBe("next");
    expect(spoilerLevel({ s: 1, e: 2 }, { shield: true, watched: set(), place: null, next: { s: 1, e: 1 } })).toBe("hidden");
  });

  it("folds trailers from the season after yours", () => {
    expect(firstHiddenSeason(true, { s: 1, e: 3 }, { s: 1, e: 4 })).toBe(2);
    expect(firstHiddenSeason(false, null, null)).toBeNull();
    expect(seasonNamedIn("Season 3 Official Trailer")).toBe(3);
    expect(seasonNamedIn("Slow Horses — S2 teaser")).toBe(2);
    expect(seasonNamedIn("Series 4 | Trailer")).toBe(4);
    expect(seasonNamedIn("Official trailer")).toBeNull();
  });

  it("finds your place from watched rows without a season list, ignoring specials", () => {
    expect(furthestOf([{ season_number: 1, episode_number: 6 }, { season_number: 2, episode_number: 1 }, { season_number: 0, episode_number: 9 }])).toEqual({ s: 2, e: 1 });
    expect(furthestOf([])).toBeNull();
  });
});

describe("season map", () => {
  const map = buildSeasonMap([
    {
      s: 1,
      airDate: "2022-04-01",
      payload: {
        episodes: [
          { episode_number: 2, vote_average: 7.74, vote_count: 10, runtime: 52 },
          { episode_number: 1, vote_average: 7.7, vote_count: 12, runtime: 57 },
          { episode_number: 3, vote_average: 9.9, vote_count: 1, runtime: null, episode_type: "finale" },
        ],
      },
    },
    { s: 2, payload: null },
  ]);

  it("keeps only rating, runtime and finale, in episode order", () => {
    expect(map).toEqual([{ s: 1, year: "2022", eps: [[1, 7.7, 57, 0], [2, 7.7, 52, 0], [3, null, null, 1]] }]);
  });

  it("drops a rating with too few votes, and marks the last episode a finale when TMDB doesn't say", () => {
    const old = buildSeasonMap([{ s: 1, payload: { episodes: [{ episode_number: 1 }, { episode_number: 2 }] } }]);
    expect(old[0].eps.map((e) => e[3])).toEqual([0, 1]);
    expect(old[0].year).toBeNull();
  });

  it("shades across the show's own range", () => {
    const seasons: MapSeason[] = [{ s: 1, year: null, eps: [[1, 7.7, 40, 0], [2, 8.6, 40, 0], [3, 8.15, 40, 1], [4, null, 40, 0]] }];
    const { band, min, max } = ratingBands(seasons);
    expect([min, max]).toEqual([7.7, 8.6]);
    expect(band(7.7)).toBe(0);
    expect(band(8.6)).toBe(4);
    expect(band(8.15)).toBe(2);
    expect(band(null)).toBeNull();
  });

  it("adds up runtimes, filling unknown ones with the typical length", () => {
    expect(minutesOf([[1, null, 40, 0], [2, null, null, 0], [3, null, 50, 0]], null)).toBe(135);
    expect(formatMinutes(289)).toBe("4h 49m");
    expect(formatMinutes(52)).toBe("52m");
    expect(formatMinutes(120)).toBe("2h");
  });
});

describe("your pace", () => {
  const map: MapSeason[] = [
    { s: 1, year: "2022", eps: [[1, null, 50, 0], [2, null, 50, 0], [3, null, 50, 1]] },
    { s: 2, year: "2023", eps: [[1, null, 60, 0], [2, null, 60, 1]] },
  ];
  // Wednesday 16 December 2026, evening.
  const now = new Date(2026, 11, 16, 20, 0);

  it("counts what's left and when you'd finish", () => {
    const pace = paceOf(map, set("1:1"), { s: 2, e: 2 }, { s: 1, e: 2 }, now);
    expect(pace.left).toBe(4);
    expect(pace.minutes).toBe(220);
    expect(pace.oneANight?.toDateString()).toBe(new Date(2026, 11, 19).toDateString());
    // Two seasons with something left: this Sunday and next.
    expect(pace.seasonAWeekend?.toDateString()).toBe(new Date(2026, 11, 27).toDateString());
    expect(pace.restOfSeason).toEqual({ s: 1, minutes: 100, left: 2 });
  });

  it("stops at the last aired episode", () => {
    expect(paceOf(map, set(), { s: 1, e: 3 }, { s: 1, e: 1 }, now).left).toBe(3);
  });

  it("says nothing inside a week, then counts weeks", () => {
    expect(sinceLine(new Date(2026, 11, 12), now)).toBeNull();
    expect(sinceLine(new Date(2026, 11, 7), now)).toBe("It's been a week");
    expect(sinceLine(new Date(2026, 10, 9), now)).toBe("It's been five weeks");
    expect(evenings(138)).toBe("one evening");
    expect(evenings(400)).toBe("three evenings");
  });
});

const work = (over: Partial<PersonWorkResponse>): PersonWorkResponse => ({
  person: { id: 1, name: "Denis Villeneuve", profilePath: null, department: "Directing" },
  directed: [],
  created: [],
  acted: [],
  ...over,
});
const item = (id: number, title: string, type: "movie" | "tv" = "movie", year = "2015"): WorkItem => ({ id, type, title, posterPath: `/${id}.jpg`, year, upcoming: false });

describe("why this one, for you", () => {
  const marks: Marks = {
    statuses: { "movie:10": "watched", "movie:11": "watched", "tv:20": "watching", "movie:12": "watchlist" },
    favorites: set("movie:30", "movie:31"),
  };
  const current = { id: 99, type: "movie" as const };

  it("counts watched, a series you're watching, and favourites as seen, never the watchlist", () => {
    expect(isSeen(marks, "movie", 10)).toBe(true);
    expect(isSeen(marks, "tv", 20)).toBe(true);
    expect(isSeen(marks, "movie", 30)).toBe(true);
    expect(isSeen(marks, "movie", 12)).toBe(false);
  });

  it("lists a person's work you've seen, favourites first, never the title itself", () => {
    const w = work({ acted: [item(10, "Prisoners"), item(30, "No Country", "movie", "2007"), item(99, "This one")] });
    expect(seenIn(w, marks, current).map((s) => s.title)).toEqual(["No Country", "Prisoners"]);
  });

  it("names the director's films in your diary", () => {
    const w = work({ directed: [item(10, "Prisoners"), item(11, "Enemy"), item(12, "Sicario"), item(99, "Dune: Part Two")] });
    const r = makerReason({ id: 1, name: "Denis Villeneuve" }, w, marks, current, "director");
    expect(r?.title).toBe("Two Villeneuve films in your diary");
    expect(r?.body).toBe("Prisoners and Enemy.");
    expect(makerReason({ id: 1, name: "X" }, work({}), marks, current, "director")).toBeNull();
  });

  it("gives a cast reason only for a favourite or two films in common", () => {
    const people = new Map([
      [5, work({ acted: [item(30, "No Country"), item(31, "Vicky Cristina Barcelona")] })],
      [6, work({ acted: [item(10, "Prisoners")] })],
    ]);
    const reasons = castReasons(
      [
        { id: 6, name: "One Film", character: "Someone" },
        { id: 5, name: "Javier Bardem", character: "Stilgar" },
      ],
      people,
      marks,
      current,
    );
    expect(reasons).toHaveLength(1);
    expect(reasons[0].title).toBe("Javier Bardem is Stilgar");
    expect(reasons[0].body).toBe("In two of your favourites: No Country and Vicky Cristina Barcelona.");
  });

  it("reads the collection: the part before, and the next one if it isn't out", () => {
    const parts = [
      { id: 11, title: "Dune", posterPath: null, releaseDate: "2021-09-15", voteAverage: 8 },
      { id: 99, title: "Dune: Part Two", posterPath: null, releaseDate: "2024-02-27", voteAverage: 8 },
      { id: 100, title: "Dune: Part Three", posterPath: null, releaseDate: "2026-12-18", voteAverage: null },
    ];
    const reasons = collectionReasons(parts, 99, marks, "2026-12-16");
    expect(reasons.map((r) => r.key)).toEqual(["saga-prev", "saga-next"]);
    expect(reasons[0].title).toBe("You've seen Dune");
    expect(collectionReasons(parts, 99, marks, "2027-01-01").map((r) => r.key)).toEqual(["saga-prev"]);
    expect(collectionReasons(parts, 11, { statuses: {}, favorites: new Set() }, "2026-12-16")).toEqual([]);
  });

  it("says a show gets better only when every later season beats the first", () => {
    const s = (n: number, r: number[]): MapSeason => ({ s: n, year: null, eps: r.map((x, i) => [i + 1, x, 45, 0]) });
    expect(climbReason([s(1, [7.7, 7.8]), s(2, [8.0, 8.2]), s(3, [8.4, 8.5])])?.title).toBe("It gets better as it goes");
    expect(climbReason([s(1, [8.0, 8.0]), s(2, [7.9, 8.0])])).toBeNull();
    expect(climbReason([s(1, [8.0, 8.0])])).toBeNull();
    expect(listOf(["A", "B", "C"])).toBe("A, B and C");
  });
});

describe("more like this", () => {
  const seed: RelatedSeed = {
    id: 1,
    mediaType: "movie",
    title: "Dune",
    keywordIds: [1, 2],
    keywordNames: new Map([[1, "desert"], [2, "messiah"]]),
    peopleIds: [7],
    peopleNames: new Map([[7, "Denis Villeneuve"]]),
    collectionId: 9,
    collectionName: "Dune Collection",
  };
  const terms = (lead: "keywords" | "director" | "collection" | "community" | "tmdb") => ({
    keywords: lead === "keywords" ? 1 : null,
    director: lead === "director" ? 1 : null,
    collection: lead === "collection" ? 1 : null,
    community: lead === "community" ? 1 : null,
    tmdb: 1,
  });

  it("names the kind of every reason the server writes", () => {
    expect(relatedKind(buildRelatedReason(seed, terms("keywords"), [1, 2], 0, 0))).toBe("themes");
    expect(relatedKind(buildRelatedReason(seed, terms("director"), [], 0, 0))).toBe("people");
    expect(relatedKind(buildRelatedReason(seed, terms("collection"), [], 0, 0))).toBe("series");
    expect(relatedKind(buildRelatedReason(seed, terms("tmdb"), [], 0, 0))).toBe("similar");
    expect(relatedKind(communityReason("Dune", 3, 10))).toBe("loved");
  });

  const rel = (id: number, reason: string): RelatedItem => ({
    id,
    mediaType: "movie",
    title: `Film ${id}`,
    posterPath: null,
    adult: false,
    genreIds: [],
    voteAverage: null,
    voteCount: null,
    releaseDate: "2016-01-01",
    overview: null,
    tmdbRank: 0,
    poolSize: 1,
    score: 1,
    reason,
  });

  it("drops what you've seen, adds the maker's work and the fans' favourites, and mixes the kinds", () => {
    const out = moreLikeThis({
      current: { id: 1, type: "movie" },
      server: [rel(2, "Shares 2 themes with Dune, including desert and messiah."), rel(3, "Shares 1 theme with Dune."), rel(4, "TMDB lists this alongside Dune.")],
      maker: { name: "Denis Villeneuve", role: "director", work: [item(5, "Arrival"), item(1, "Dune"), item(6, "Sicario")] },
      loved: [{ itemId: "8", itemType: "movie", name: "Mad Max", imageUrl: null }],
      marks: { statuses: { "movie:6": "watched" }, favorites: new Set() },
    });
    expect(out.map((i) => [i.id, i.kind])).toEqual([
      [5, "people"],
      [2, "themes"],
      [8, "loved"],
      [4, "similar"],
      [3, "themes"],
    ]);
  });
});

describe("how it came out", () => {
  const dates = [
    { iso_3166_1: "MX", release_dates: [{ type: 1, release_date: "2024-02-06T00:00:00.000Z", note: "Mexico City" }, { type: 3, release_date: "2024-02-29T00:00:00.000Z", certification: "B" }] },
    { iso_3166_1: "US", release_dates: [{ type: 3, release_date: "2024-03-01T00:00:00.000Z", certification: "PG-13" }, { type: 4, release_date: "2024-04-16T00:00:00.000Z" }, { type: 3, release_date: "2026-11-13T00:00:00.000Z", note: "IMAX" }] },
    { iso_3166_1: "GB", release_dates: [{ type: 3, release_date: "2024-03-01T00:00:00.000Z", certification: "12A" }] },
  ];

  it("tells the story in order: premiere, cinemas, home, back in cinemas", () => {
    expect(releaseStory(dates).map((e) => [e.key, e.date])).toEqual([
      ["premiere", "2024-02-06"],
      ["cinemas", "2024-02-29"],
      ["home", "2024-04-16"],
      ["again", "2026-11-13"],
    ]);
  });

  it("leads the table with your country, even when TMDB has nothing for it", () => {
    const rows = countryTable(dates, "IN");
    expect(rows[0]).toEqual({ country: "IN", cinemas: null, rated: null, home: null });
    expect(rows[1]).toEqual({ country: "US", cinemas: "2024-03-01", rated: "PG-13", home: "2024-04-16" });
    expect(rows.map((r) => r.country)).toEqual(["IN", "US", "GB", "MX"]);
  });
});

describe("does it fit tonight", () => {
  it("rounds the start up and reads the end off the clock", () => {
    const f = fitTonight(167, new Date(2026, 11, 16, 21, 2));
    expect(f.start.getHours()).toBe(21);
    expect(f.start.getMinutes()).toBe(5);
    expect(f.end.getHours()).toBe(23);
    expect(f.end.getMinutes()).toBe(52);
    expect(f.fits).toBe(true);
    expect(f.latestStart.getHours()).toBe(21);
    expect(f.latestStart.getMinutes()).toBe(13);
  });

  it("knows when it runs past midnight", () => {
    expect(fitTonight(180, new Date(2026, 11, 16, 22, 30)).fits).toBe(false);
  });
});
