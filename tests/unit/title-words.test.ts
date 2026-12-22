import { describe, expect, it } from "vitest";
import { afterThis, backInCinemas, didWhat, heroCredits, hoursPhrase, markedLine, ratedLine, sagaName, sequelLine, seriesKicker } from "@components/detail/titleWords";
import { eveningStart, fitTonight } from "@components/detail/FitsTonight";

const part = (id: number, title: string, releaseDate: string | null) => ({ id, title, releaseDate, posterPath: null, voteAverage: null });
const dune = [part(1, "Dune", "2021-09-15"), part(2, "Dune: Part Two", "2024-02-27"), part(3, "Dune: Part Three", "2026-12-18")];

describe("where a film sits in its saga", () => {
  it("says which part it is, and only claims you've seen what you've marked", () => {
    expect(sequelLine(dune, 1, null)?.lead).toBe("It's the first of three.");
    expect(sequelLine(dune, 2, null)).toEqual({ lead: "It's part two of three.", rest: "Dune (2021) comes first.", done: false });
    expect(sequelLine(dune, 2, (id) => id === 1)).toEqual({ lead: "It's part two of three.", rest: "You've done the homework: you've seen Dune (2021).", done: true });
    expect(sequelLine(dune, 3, (id) => id === 1)?.rest).toBe("You haven't marked Dune: Part Two.");
    expect(sequelLine(dune, 3, () => true)?.rest).toBe("You've done the homework: you've seen all two before it.");
  });

  it("says nothing for a set of one, or a film that isn't in it", () => {
    expect(sequelLine([dune[0]], 1, null)).toBeNull();
    expect(sequelLine(dune, 99, null)).toBeNull();
    expect(sequelLine(null, 1, null)).toBeNull();
  });

  it("says what's left after it", () => {
    const day = (iso: string) => iso;
    expect(afterThis(dune, 2, "2026-12-10", day)).toBe("One more after this, out 2026-12-18.");
    expect(afterThis(dune, 2, "2026-12-22", day)).toBe("One more after this, and it's out.");
    expect(afterThis(dune, 1, "2026-12-10", day)).toBe("Two more after this. One still to come.");
    expect(afterThis(dune, 3, "2026-12-22", day)).toBe("The last of the three, so far.");
    expect(afterThis([dune[0], part(9, "Dune Four", null)], 1, "2026-12-22", day)).toBe("One more after this. It has no date yet.");
  });

  it("names the saga without doubling its article", () => {
    expect(sagaName("Dune Collection")).toBe("the Dune saga");
    expect(sagaName("The Lord of the Rings Collection")).toBe("the Lord of the Rings saga");
    expect(sagaName(null)).toBeNull();
  });
});

describe("how it's rated and when it's back", () => {
  const release = (code: string, date: string, certification = "") => ({ iso_3166_1: code, release_dates: [{ type: 3, release_date: `${date}T00:00:00.000Z`, certification }] });

  it("leads with the reader's own country, and says when it has nothing", () => {
    const all = [release("US", "2024-03-01", "PG-13"), release("GB", "2024-03-01", "12A"), release("FR", "2024-02-28", "12"), release("IN", "2024-03-01")];
    expect(ratedLine(all, "GB")).toEqual({ lead: "Rated 12A in the UK, PG-13 in the US.", rest: "12 in France." });
    expect(ratedLine(all, "IN")).toEqual({ lead: "Rated PG-13 in the US, 12A in the UK.", rest: "12 in France. Nothing listed for India." });
    expect(ratedLine([release("IN", "2024-03-01")], "IN")).toBeNull();
  });

  it("mentions a second run only where the reader is, and only around now", () => {
    const us = [{ iso_3166_1: "US", release_dates: [{ type: 3, release_date: "2024-03-01" }, { type: 3, release_date: "2026-11-13" }] }];
    expect(backInCinemas(us, "US", new Date(2026, 11, 22))).toEqual({ date: "2026-11-13", ahead: false });
    expect(backInCinemas(us, "US", new Date(2026, 9, 30))).toEqual({ date: "2026-11-13", ahead: true });
    expect(backInCinemas(us, "US", new Date(2027, 5, 1))).toBeNull();
    expect(backInCinemas(us, "IN", new Date(2026, 11, 22))).toBeNull();
  });
});

describe("the hero's lines", () => {
  const p = (id: number, name: string, job?: string) => ({ id, name, job });

  it("credits whose story it was, or who wrote it", () => {
    const directors = [p(1, "Denis Villeneuve")];
    const labels = (crew: ReturnType<typeof p>[]) => heroCredits(crew, { label: "Directed by", people: directors }).map((l) => l.label);
    expect(labels([p(2, "Jon Spaihts", "Screenplay"), p(3, "Frank Herbert", "Novel"), p(4, "Hans Zimmer", "Original Music Composer")])).toEqual(["Directed by", "From the novel by", "Score by"]);
    expect(labels([p(2, "Jon Spaihts", "Screenplay")])).toEqual(["Directed by", "Written by"]);
    expect(labels([p(1, "Denis Villeneuve", "Writer"), p(1, "Denis Villeneuve", "Screenplay")])).toEqual(["Written and directed by"]);
  });

  it("says what a series is and whether it's still going", () => {
    expect(seriesKicker({ status: "Returning Series", networks: [{ name: "Apple TV" }] })).toBe("Series · Apple TV · Still running");
    expect(seriesKicker({ status: "Canceled", networks: [] })).toBe("Series · Cancelled");
    expect(seriesKicker({})).toBe("Series");
  });
});

describe("your people and your evening", () => {
  it("says what each person did with it", () => {
    expect(didWhat({ status: "watched", score: 9, rated: true })).toBe("watched it · 4½ stars");
    expect(didWhat({ status: "watchlist", score: null, rated: false })).toBe("wants to watch it");
    expect(didWhat({ status: null, score: null, rated: true })).toBe("rated it");
    expect(didWhat({ status: null, score: null, rated: false })).toBe("wrote about it");
  });

  it("names who has it marked", () => {
    expect(markedLine(["priya"])).toBe("priya has it marked");
    expect(markedLine(["priya", "sam", "aman"])).toBe("priya, sam and aman have it marked");
    expect(markedLine(["priya", "sam", "aman", "neha"])).toBe("priya, sam and 2 others have it marked");
  });

  it("says how much is left to the half hour", () => {
    expect(hoursPhrase(0)).toBeNull();
    expect(hoursPhrase(42)).toBe("about 40 minutes");
    expect(hoursPhrase(60)).toBe("about 1 hour");
    expect(hoursPhrase(1535)).toBe("about 25½ hours");
  });

  it("starts tonight at nine while it's daytime, and now once it's evening", () => {
    expect(eveningStart(new Date(2026, 11, 22, 10, 0)).getHours()).toBe(21);
    expect(eveningStart(new Date(2026, 11, 22, 19, 40)).getHours()).toBe(19);
    expect(fitTonight(167, eveningStart(new Date(2026, 11, 22, 10, 0))).fits).toBe(true);
  });
});
