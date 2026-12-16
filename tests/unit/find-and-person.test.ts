import { describe, expect, it } from "vitest";
import { THREADS, orderThreads, threadByKey, threadLine, type Mark, type ThreadFilm } from "@/lib/search/threads";
import { personLeads } from "@/lib/search/rank";
import { byDecade, decadeNote, knownFromLine, nextFromThem, pronouns, youAndThem, type Marks, type PersonFilm } from "@/components/person/youAndThem";

const f = (id: number, title: string): ThreadFilm => ({ id, title, posterPath: null, year: "2000" });

describe("mood threads", () => {
  it("each has a unique key and a keyword", () => {
    expect(new Set(THREADS.map((t) => t.key)).size).toBe(THREADS.length);
    expect(THREADS.every((t) => Number.isInteger(t.keyword) && t.keyword > 0)).toBe(true);
    expect(threadByKey("heists")?.keyword).toBe(10051);
    expect(threadByKey("nope")).toBeNull();
  });

  it("start from your diary: favourites, then what you've seen, then what's next", () => {
    const films = [f(1, "Ocean's Eleven"), f(2, "Heat"), f(3, "Inside Man")];
    const marks: Record<number, Mark> = { 2: "favourite", 1: "watched" };
    expect(threadLine(films, (id) => marks[id] ?? null)).toBe("Heat is one of your favourites, and you've seen Ocean's Eleven. Inside Man is next.");
    expect(threadLine(films, () => null)).toBe("Ocean's Eleven is the place to start.");
    expect(threadLine(films, (id) => (id === 1 ? "later" : null))).toBe("Ocean's Eleven is on your Watch later. It's a good place to start.");
  });

  it("put threads with your diary on them first", () => {
    const a = { key: "a", films: [f(1, "A")] };
    const b = { key: "b", films: [f(2, "B")] };
    expect(orderThreads([a, b], (id) => (id === 2 ? "watched" : null)).map((t) => t.key)).toEqual(["b", "a"]);
  });
});

describe("a query that names a person", () => {
  it("leads with them when every word starts a word of their name", () => {
    expect(personLeads("bardem", [{ media_type: "person", name: "Javier Bardem" }, { media_type: "movie", title: "Biutiful" }])).toBe(0);
    expect(personLeads("javier bard", [{ media_type: "movie", title: "Skyfall" }, { media_type: "person", name: "Javier Bardem" }])).toBe(1);
  });

  it("lets a title that answers the query exactly come first", () => {
    expect(personLeads("dune", [{ media_type: "movie", title: "Dune" }, { media_type: "person", name: "Dune Smith" }])).toBe(-1);
    expect(personLeads("heat", [{ media_type: "movie", title: "Heat" }])).toBe(-1);
  });
});

const film = (id: number, title: string, over: Partial<PersonFilm> = {}): PersonFilm => ({
  id,
  mediaType: "movie",
  title,
  posterPath: null,
  date: "2007-11-09",
  voteAverage: 7.9,
  voteCount: 1000,
  year: 2007,
  characters: ["Someone"],
  ...over,
});
const marksFrom = (status: Record<number, string>, favs: number[] = []): Marks => ({ status: (_t, id) => status[id] ?? null, favourite: (_t, id) => favs.includes(id) });

describe("you and them", () => {
  const films = [
    film(1, "No Country for Old Men", { characters: ["Anton Chigurh"], genres: [80, 53] }),
    film(2, "Vicky Cristina Barcelona", { year: 2008, date: "2008-08-15", genres: [10749] }),
    film(3, "Dune", { year: 2021, date: "2021-09-15", voteCount: 9000, genres: [878] }),
    film(4, "Biutiful", { year: 2010, date: "2010-10-20", genres: [18] }),
    film(5, "Skyfall", { year: 2012, date: "2012-10-24", voteCount: 15000, genres: [28, 53], order: 2 }),
  ];
  const marks = marksFrom({ 1: "watched", 2: "watched", 3: "watched", 4: "watchlist" }, [1, 2]);
  const he = pronouns(2);

  it("puts favourites first and says where you know them from", () => {
    const { seen, later } = youAndThem(films, marks);
    expect(seen.map((s) => s.title)).toEqual(["No Country for Old Men", "Vicky Cristina Barcelona", "Dune"]);
    expect(later.map((s) => s.title)).toEqual(["Biutiful"]);
    expect(knownFromLine(seen, he)).toBe("You've seen three of his films, and two of them are favourites. Here's where you know him from.");
  });

  it("uses TMDB's gender for pronouns, and 'them' when it isn't known", () => {
    expect(pronouns(1).his).toBe("her");
    expect(pronouns(0).him).toBe("them");
    expect(pronouns(undefined).He).toBe("They");
  });

  it("groups the career by decade with your marks", () => {
    const decades = byDecade(films, marks);
    expect(decades.map((d) => d.label)).toEqual(["2000s", "2010s", "2020s"]);
    expect(decadeNote(decades[0])).toBe("2 seen · both favourites");
    expect(decadeNote(decades[1])).toBe("1 on your Watch later");
  });

  it("gives every next title one reason that's true", () => {
    const picks = nextFromThem(films, marks, he, "2026-12-16");
    expect(picks.map((p) => p.film.title)).toEqual(["Biutiful", "Skyfall"]);
    expect(picks[0]).toMatchObject({ tag: "On your Watch later", later: true });
    // Skyfall shares Thriller with No Country for Old Men, a favourite.
    expect(picks[1].tag).toBe("Like No Country for Old Men");
    expect(picks[1].why).toContain("one of your favourites");
  });

  it("names a coming film by its date, and never one you've seen", () => {
    const soon = [...films, film(6, "Dune: Part Three", { year: 2026, date: "2026-12-18", voteCount: 0 })];
    const picks = nextFromThem(soon, marks, he, "2026-12-16");
    expect(picks.find((p) => p.film.id === 6)?.tag).toMatch(/^Out 18 Dec 2026$/);
    expect(picks.some((p) => [1, 2, 3].includes(p.film.id))).toBe(false);
  });
});
