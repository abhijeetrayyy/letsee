import { describe, expect, it } from "vitest";
import {
  CENTRE,
  YEAR_CARD,
  buildYearCard,
  cardSummary,
  fillOneTonight,
  languageName,
  runtimeLabel,
  wouldFinishLine,
  type CardViewing,
  type TitleFacts,
  type TonightCandidate,
} from "@/utils/yearCard";
import { CATCH_UP_DAY } from "@/utils/yearStory";

let nextId = 1;
const view = (over: Partial<CardViewing> = {}): CardViewing => {
  const id = nextId++;
  return {
    id,
    itemId: String(1000 + id),
    itemType: "movie",
    itemName: `Film ${id}`,
    imageUrl: null,
    watchedOn: "2026-03-03",
    place: "home",
    rewatch: false,
    people: [],
    ...over,
  };
};
const facts = (entries: [CardViewing | { itemType: string; itemId: string }, Partial<TitleFacts>][]) =>
  new Map(entries.map(([v, f]) => [`${v.itemType}:${v.itemId}`, { releaseYear: null, runtime: null, language: null, genres: [], ...f }]));

const square = (card: ReturnType<typeof buildYearCard>, id: string) => card.squares.find((s) => s.prompt?.id === id)!;
const indexOf = (id: string) => YEAR_CARD.findIndex((p) => p?.id === id);

describe("the card's prompts", () => {
  it("are five by five with a free centre", () => {
    expect(YEAR_CARD).toHaveLength(25);
    expect(YEAR_CARD[CENTRE]).toBeNull();
    expect(YEAR_CARD.filter((p) => p === null)).toHaveLength(1);
  });

  it("each have their own id and label", () => {
    const prompts = YEAR_CARD.filter((p) => p !== null);
    expect(new Set(prompts.map((p) => p!.id)).size).toBe(24);
    expect(new Set(prompts.map((p) => p!.short)).size).toBe(24);
  });

  it("speak plainly", () => {
    for (const p of YEAR_CARD) {
      if (!p) continue;
      expect(`${p.short} ${p.prompt}`).not.toMatch(/!|streak|rank|#1/i);
    }
  });
});

describe("buildYearCard", () => {
  it("fills from what was logged as watched, and never from a day of catching up", () => {
    const caughtUp = Array.from({ length: CATCH_UP_DAY }, () => view({ watchedOn: "2026-02-03", place: "cinema", rewatch: true }));
    const card = buildYearCard(2026, caughtUp, new Map());
    expect(card.live).toBe(0);
    expect(card.filled).toBe(1); // the centre
    expect(square(card, "cinema").by).toBeNull();
    expect(square(card, "rewatch").by).toBeNull();
  });

  it("leaves out other years", () => {
    const card = buildYearCard(2026, [view({ watchedOn: "2025-12-31", place: "cinema" })], new Map());
    expect(square(card, "cinema").by).toBeNull();
  });

  it("answers the night prompts from the viewing", () => {
    const cinema = view({ place: "cinema", watchedOn: "2026-04-10" }); // a Friday
    const again = view({ rewatch: true, watchedOn: "2026-04-11" });
    const show = view({ itemType: "tv", watchedOn: "2026-04-12" });
    const card = buildYearCard(2026, [cinema, again, show], new Map());
    expect(square(card, "cinema").by?.id).toBe(cinema.id);
    expect(square(card, "friday").by?.id).toBe(cinema.id);
    expect(square(card, "rewatch").by?.id).toBe(again.id);
    expect(square(card, "series").by?.id).toBe(show.id);
    expect(square(card, "double-bill").by).toBeNull();
  });

  it("knows a double bill, and the same person twice", () => {
    const a = view({ watchedOn: "2026-06-01", people: [{ key: "u:1", name: "priya" }] });
    const b = view({ watchedOn: "2026-06-01" });
    const c = view({ watchedOn: "2026-07-01", people: [{ key: "u:1", name: "priya" }, { key: "n:ana", name: "Ana" }] });
    const card = buildYearCard(2026, [a, b, c], new Map());
    expect(square(card, "double-bill").by?.watchedOn).toBe("2026-06-01");
    expect(square(card, "with-someone").by?.id).toBe(a.id);
    expect(square(card, "with-someone").detail).toBe("with priya");
    const twice = square(card, "same-person-twice");
    expect(twice.by).not.toBeNull();
    expect(twice.detail).toMatch(/^with priya again$/);
  });

  it("answers the title prompts from the title's facts", () => {
    const guide = view({ watchedOn: "2026-10-11" });
    const rrr = view({ watchedOn: "2026-10-12" });
    const short = view({ watchedOn: "2026-10-13" });
    const fresh = view({ watchedOn: "2026-10-14" });
    const card = buildYearCard(
      2026,
      [guide, rrr, short, fresh],
      facts([
        [guide, { releaseYear: 1965, runtime: 183, genres: ["Romance", "Drama"] }],
        [rrr, { releaseYear: 2022, runtime: 187, genres: ["Action", "Drama"] }],
        [short, { releaseYear: 1994, runtime: 84, genres: ["Animation", "Comedy"] }],
        [fresh, { releaseYear: 2026, runtime: 120, genres: ["Documentary"] }],
      ]),
    );
    expect(square(card, "before-1970").by?.id).toBe(guide.id);
    expect(square(card, "romance").by?.id).toBe(guide.id);
    // Guide is taken by an earlier square, so the next film that fits fills this one.
    expect(square(card, "over-three-hours").by?.id).toBe(rrr.id);
    expect(square(card, "over-three-hours").detail).toBe("3h 7m");
    expect(square(card, "under-ninety").by?.id).toBe(short.id);
    expect(square(card, "nineties").by?.id).toBe(short.id);
    expect(square(card, "new-this-year").by?.id).toBe(fresh.id);
    expect(square(card, "new-this-year").made).toBe(2026);
    expect(square(card, "documentary").by?.id).toBe(fresh.id);
    expect(square(card, "horror").by).toBeNull();
  });

  it("shares a viewing when nothing else fits", () => {
    const only = view({ watchedOn: "2026-01-02" });
    const card = buildYearCard(2026, [only], facts([[only, { genres: ["Romance", "Comedy"] }]]));
    expect(square(card, "romance").by?.id).toBe(only.id);
    expect(square(card, "comedy").by?.id).toBe(only.id);
  });

  it("counts a third language only after two others", () => {
    const en = view({ watchedOn: "2026-01-01" });
    const hi = view({ watchedOn: "2026-01-02" });
    const en2 = view({ watchedOn: "2026-01-03" });
    const ku = view({ watchedOn: "2026-01-04" });
    const f = facts([
      [en, { language: "en" }],
      [hi, { language: "hi" }],
      [en2, { language: "en" }],
      [ku, { language: "ku" }],
    ]);
    expect(square(buildYearCard(2026, [en, hi, en2], f), "third-language").by).toBeNull();
    const card = buildYearCard(2026, [en, hi, en2, ku], f);
    expect(card.ctx.firstLanguages).toEqual(["en", "hi"]);
    expect(square(card, "third-language").by?.id).toBe(ku.id);
    expect(square(card, "third-language").detail).toBe("Kurdish");
  });

  it("never empties a square as more is logged", () => {
    const base = [view({ watchedOn: "2026-05-01", place: "cinema" }), view({ watchedOn: "2026-05-02", people: [{ key: "u:9", name: "sam" }] })];
    const before = buildYearCard(2026, base, new Map());
    const after = buildYearCard(2026, [...base, view({ watchedOn: "2026-05-03" }), view({ watchedOn: "2026-05-04", rewatch: true })], new Map());
    for (const s of before.squares) if (s.by || s.centre) expect(after.squares[s.index].by || after.squares[s.index].centre).toBeTruthy();
  });

  it("draws a line through a completed row or column", () => {
    // Column 2 is "From the 90s", "With someone", the centre, "Under 90 min" and "Sci-fi".
    const a = view({ watchedOn: "2026-02-01", people: [{ key: "u:1", name: "priya" }] });
    const b = view({ watchedOn: "2026-02-02" });
    const card = buildYearCard(2026, [a, b], facts([[b, { releaseYear: 1995, runtime: 85, genres: ["Science Fiction"] }]]));
    expect(card.cols).toEqual([2]);
    expect(card.rows).toEqual([]);
    expect(cardSummary(card)).toBe(`Year card · ${card.filled} of 25 · one line`);
  });
});

describe("fillOneTonight", () => {
  const card = buildYearCard(2026, [], new Map());
  const candidate = (over: Partial<TonightCandidate>): TonightCandidate => ({ itemId: "1", itemType: "movie", itemName: "A film", imageUrl: null, facts: null, passedBy: null, ...over });

  it("picks a title from Watch later that fills an open square", () => {
    const pick = fillOneTonight(card, [candidate({ itemId: "1" }), candidate({ itemId: "2", itemName: "Scary", facts: { releaseYear: 2001, runtime: 100, language: "en", genres: ["Horror"] } })]);
    expect(pick?.title.itemName).toBe("Scary");
    expect(pick?.fills.map((s) => s.prompt?.id)).toEqual(["horror"]);
    expect(pick?.finishesLine).toBe(false);
  });

  it("prefers one somebody passed them", () => {
    const f = { releaseYear: 2001, runtime: 100, language: "en", genres: ["Horror"] };
    const pick = fillOneTonight(card, [candidate({ itemId: "1", facts: f }), candidate({ itemId: "2", facts: f, passedBy: "priya" })]);
    expect(pick?.title.passedBy).toBe("priya");
  });

  it("prefers one that finishes a line", () => {
    // Column 2 needs "From the 90s", "Under 90 min" and "Sci-fi" once "With someone" is filled.
    const a = view({ watchedOn: "2026-02-01", people: [{ key: "u:1", name: "priya" }] });
    const nearly = buildYearCard(2026, [a], new Map());
    const pick = fillOneTonight(nearly, [
      candidate({ itemId: "1", passedBy: "sam", facts: { releaseYear: 2001, runtime: 100, language: "en", genres: ["Horror", "Comedy", "Crime"] } }),
      candidate({ itemId: "2", facts: { releaseYear: 1997, runtime: 88, language: "en", genres: ["Science Fiction"] } }),
    ]);
    expect(pick?.title.itemId).toBe("2");
    expect(pick?.finishesLine).toBe(true);
    expect(wouldFinishLine(nearly, indexOf("horror"))).toBe(false);
  });

  it("never promises a night square", () => {
    const pick = fillOneTonight(card, [candidate({ itemType: "tv", facts: { releaseYear: null, runtime: null, language: null, genres: [] } })]);
    expect(pick).toBeNull();
  });
});

describe("labels", () => {
  it("say a runtime and a language", () => {
    expect(runtimeLabel(187)).toBe("3h 7m");
    expect(runtimeLabel(120)).toBe("2h");
    expect(runtimeLabel(52)).toBe("52m");
    expect(languageName("pa")).toBe("Punjabi");
  });
});
