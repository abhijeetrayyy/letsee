import { describe, expect, it } from "vitest";
import { answered, cardKey, chipsFor, firstMatch, nextCard, partnerLine, rankCandidates, saneStart, startSlots, votesOf, type Candidate, type DuelVote } from "@/lib/rooms/duel";
import type { DeckCard } from "@/lib/rooms/events";

const card = (id: string, over: Partial<DeckCard> = {}): DeckCard => ({ id, type: "movie", name: `Film ${id}`, poster: null, year: null, runtime: 100, service: null, savedBy: [], pass: null, ...over });
const deck = [card("1"), card("2"), card("3"), card("4", { type: "tv" })];
const vote = (user: string, id: string, v: "in" | "out", at: string, type = "movie"): DuelVote => ({ user_id: user, item_id: id, item_type: type, vote: v, created_at: at });
const T = (m: number) => new Date(Date.UTC(2026, 11, 16, 20, m)).toISOString();

describe("the duel's winner", () => {
  it("is the first title everyone said yes to, by when the last yes landed", () => {
    const votes = [vote("me", "3", "in", T(1)), vote("me", "1", "in", T(2)), vote("sam", "1", "in", T(3)), vote("sam", "3", "in", T(4))];
    // Film 1 matched at :03, film 3 at :04 — film 1 wins though film 3 came first for me.
    expect(firstMatch(deck, votes, ["me", "sam"])?.id).toBe("1");
  });

  it("needs everyone's yes, and a no from anyone is no match", () => {
    expect(firstMatch(deck, [vote("me", "2", "in", T(1))], ["me", "sam"])).toBeNull();
    expect(firstMatch(deck, [vote("me", "2", "in", T(1)), vote("sam", "2", "out", T(2))], ["me", "sam"])).toBeNull();
    expect(firstMatch(deck, [vote("me", "2", "in", T(1)), vote("sam", "2", "in", T(2)), vote("aman", "2", "out", T(3))], ["me", "sam", "aman"])).toBeNull();
  });

  it("is your first yes when it's just you", () => {
    expect(firstMatch(deck, [vote("me", "2", "out", T(1)), vote("me", "3", "in", T(2))], ["me"])?.id).toBe("3");
  });

  it("keeps a film and a series apart by type", () => {
    const tvDeck = [card("5", { type: "tv" })];
    expect(firstMatch(tvDeck, [vote("me", "5", "in", T(1), "movie"), vote("sam", "5", "in", T(2), "movie")], ["me", "sam"])).toBeNull();
    expect(firstMatch(tvDeck, [vote("me", "5", "in", T(1), "tv"), vote("sam", "5", "in", T(2), "tv")], ["me", "sam"])?.id).toBe("5");
  });

  it("breaks an exact tie by deck order", () => {
    const votes = [vote("me", "2", "in", T(1)), vote("sam", "2", "in", T(5)), vote("me", "3", "in", T(2)), vote("sam", "3", "in", T(5))];
    expect(firstMatch(deck, votes, ["me", "sam"])?.id).toBe("2");
  });
});

describe("the card in front of you", () => {
  it("is the first you haven't answered", () => {
    const mine = votesOf(deck, [vote("me", "1", "out", T(1)), vote("sam", "2", "in", T(1))], "me");
    expect(nextCard(deck, mine, [])?.id).toBe("2");
  });

  it("skips a maybe, then brings maybes back round once the rest are answered", () => {
    const k2 = cardKey(deck[1]);
    let mine = votesOf(deck, [vote("me", "1", "out", T(1))], "me");
    expect(nextCard(deck, mine, [k2])?.id).toBe("3");
    mine = votesOf(deck, [vote("me", "1", "out", T(1)), vote("me", "3", "in", T(2)), vote("me", "4", "out", T(3), "tv")], "me");
    expect(nextCard(deck, mine, [k2])?.id).toBe("2");
    mine = votesOf(deck, [vote("me", "1", "out", T(1)), vote("me", "2", "in", T(2)), vote("me", "3", "in", T(2)), vote("me", "4", "out", T(3), "tv")], "me");
    expect(nextCard(deck, mine, [k2])).toBeNull();
  });

  it("says where someone else is, never what they said", () => {
    const votes = [vote("sam", "1", "out", T(1)), vote("sam", "2", "in", T(2))];
    expect(answered(deck, votes, "sam")).toBe(2);
    expect(partnerLine("sam", 0, 12)).toBe("sam hasn't started yet");
    expect(partnerLine("sam", 2, 12)).toBe("sam is choosing too");
    expect(partnerLine("sam", 12, 12)).toBe("sam has been through all 12");
  });
});

describe("why a card is in the deck", () => {
  const names = new Map([["sam", "sam"], ["priya", "priya"]]);
  it("speaks to whoever is reading it", () => {
    const both = card("1", { savedBy: ["me", "sam"] });
    expect(chipsFor(both, "me", names, ["me", "sam"])).toEqual([{ faces: ["me", "sam"], text: "On both your Watch laters" }]);
    expect(chipsFor(card("1", { savedBy: ["sam"] }), "me", names, ["me", "sam"])[0].text).toBe("On sam's Watch later");
    expect(chipsFor(card("1", { savedBy: ["me"] }), "me", names, ["me", "sam"])[0].text).toBe("On your Watch later");
    expect(chipsFor(card("1", { savedBy: ["sam"] }), "sam", names, ["me", "sam"])[0].text).toBe("On your Watch later");
  });

  it("names a pass from either side", () => {
    expect(chipsFor(card("1", { pass: { from: "priya", to: "me" } }), "me", names, ["me", "sam"])[0].text).toBe("priya passed it to you");
    expect(chipsFor(card("1", { pass: { from: "me", to: "sam" } }), "me", names, ["me", "sam"])[0].text).toBe("You passed it to sam");
    expect(chipsFor(card("1", { pass: { from: "me", to: "sam" } }), "sam", new Map([["me", "ray"]]), ["me", "sam"])[0].text).toBe("ray passed it to you");
  });
});

describe("when", () => {
  it("offers half-hours from at least ten minutes away", () => {
    const slots = startSlots(new Date(2026, 11, 16, 20, 25), 3);
    expect(slots.map((s) => new Date(s).getMinutes())).toEqual([0, 30, 0]);
    expect(new Date(slots[0]).getHours()).toBe(21);
    expect(new Date(startSlots(new Date(2026, 11, 16, 20, 5), 1)[0]).getMinutes()).toBe(30);
  });

  it("refuses a start time that isn't tonight-ish", () => {
    const now = Date.UTC(2026, 11, 16, 15);
    expect(saneStart("2026-12-16T16:00:00.000Z", now)).toBe("2026-12-16T16:00:00.000Z");
    expect(saneStart("2027-02-01T16:00:00.000Z", now)).toBeNull();
    expect(saneStart("nonsense", now)).toBeNull();
    expect(saneStart(42, now)).toBeNull();
  });
});

describe("the deck's order", () => {
  const c = (id: string, over: Partial<Candidate> = {}): Candidate => ({ id, type: "movie", name: id, poster: null, genres: [], savedBy: [], pass: null, watching: false, ...over });
  it("puts what more of you want first, then passes, then the mood", () => {
    const ranked = rankCandidates([c("a"), c("b", { genres: ["Comedy"] }), c("c", { pass: { from: "x", to: "me" } }), c("d", { savedBy: ["me", "sam"] })], new Set(["Comedy"]));
    expect(ranked.map((x) => x.id)).toEqual(["d", "c", "b", "a"]);
  });

  it("is stable for equal titles", () => {
    expect(rankCandidates([c("a"), c("b"), c("c")], new Set()).map((x) => x.id)).toEqual(["a", "b", "c"]);
  });
});
