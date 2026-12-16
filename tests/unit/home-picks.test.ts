import { describe, expect, it } from "vitest";
import { lastNightWindow, morningKey, nextAfterPosition, pickMorning, pickTonight, tonightCandidates, yesterdayOf, type OverlapRow } from "@/components/home/v2/picks";
import type { Save } from "@/lib/people/lanes";

const ME = "me";
const sam = { id: "sam", username: "sam", avatarUrl: null };
const priya = { id: "priya", username: "priya", avatarUrl: null };
const save = (itemId: string, over: Partial<Save> = {}): Save => ({
  itemId,
  itemType: "movie",
  itemName: `Film ${itemId}`,
  imageUrl: null,
  genres: [],
  savedAt: "2026-12-01T00:00:00Z",
  note: null,
  saveFor: null,
  saveForDate: null,
  withPerson: null,
  withName: null,
  leaving: null,
  ...over,
});
const row = (user_id: string, item_id: string, save_with_user_id: string | null = null): OverlapRow => ({ user_id, item_id, item_type: "movie", save_with_user_id });
const TODAY = "2026-12-16";

describe("Tonight shows only when it's real", () => {
  it("is nothing when no one close shares a save", () => {
    expect(pickTonight({ me: ME, saves: [save("1"), save("2")], overlap: [], people: [sam, priya], today: TODAY })).toBeNull();
  });

  it("names the title two people both have on Watch later", () => {
    const pick = pickTonight({ me: ME, saves: [save("1"), save("2")], overlap: [row("sam", "2")], people: [sam, priya], today: TODAY });
    expect(pick).toMatchObject({ person: { username: "sam" }, save: { itemId: "2" }, why: "both" });
  });

  it("prefers a save made to watch with you, over a closer person's plain overlap", () => {
    const pick = pickTonight({ me: ME, saves: [save("1"), save("2")], overlap: [row("sam", "1"), row("priya", "2", ME)], people: [sam, priya], today: TODAY });
    expect(pick).toMatchObject({ person: { username: "priya" }, save: { itemId: "2" }, why: "withYou" });
  });

  it("counts a save you lined up for tonight with someone, without a read", () => {
    const pick = pickTonight({ me: ME, saves: [save("3", { withPerson: sam, saveFor: "date", saveForDate: TODAY })], overlap: [], people: [], today: TODAY });
    expect(pick).toMatchObject({ person: { username: "sam" }, why: "linedUp" });
  });

  it("ignores your own row and titles that aren't on your Watch later", () => {
    expect(pickTonight({ me: ME, saves: [save("1")], overlap: [row(ME, "1"), row("sam", "9")], people: [sam], today: TODAY })).toBeNull();
  });

  it("asks about the people a save names first, then the closest", () => {
    const many = Array.from({ length: 50 }, (_, i) => ({ id: `p${i}`, username: `p${i}`, avatarUrl: null }));
    const ids = tonightCandidates(many, [save("1", { withPerson: sam })], 10);
    expect(ids[0]).toBe("sam");
    expect(ids).toHaveLength(10);
  });
});

describe("the morning after asks about last night's plan", () => {
  const NOW = new Date(2026, 11, 17, 9, 10);
  const yesterday = yesterdayOf(NOW);
  const titles = new Map([["movie:7", { name: "Dune: Part Two", image: null }]]);
  const none = () => null;

  it("knows which day and hours last night was", () => {
    expect(yesterday).toBe("2026-12-16");
    const w = lastNightWindow(NOW);
    expect(w.start.getDate()).toBe(16);
    expect(w.start.getHours()).toBe(15);
    expect(w.end.getDate()).toBe(17);
    expect(w.end.getHours()).toBe(5);
  });

  it("leads with a Tonight decision, with who else was in it", () => {
    const pick = pickMorning({ session: { itemId: "7", itemType: "movie", people: [sam] }, saves: [], opened: null, titles, yesterday, statusOf: none, answered: new Set() });
    expect(pick).toMatchObject({ itemName: "Dune: Part Two", source: "decided", people: [{ username: "sam" }] });
  });

  it("then a save lined up for last night", () => {
    const pick = pickMorning({ session: null, saves: [save("4", { saveFor: "date", saveForDate: yesterday, withPerson: priya })], opened: null, titles, yesterday, statusOf: none, answered: new Set() });
    expect(pick).toMatchObject({ itemId: "4", source: "linedUp", people: [{ username: "priya" }] });
  });

  it("doesn't ask about something already logged, or already answered", () => {
    const session = { itemId: "7", itemType: "movie" as const, people: [sam] };
    expect(pickMorning({ session, saves: [], opened: null, titles, yesterday, statusOf: () => "watched", answered: new Set() })).toBeNull();
    expect(pickMorning({ session, saves: [], opened: null, titles, yesterday, statusOf: none, answered: new Set([morningKey(session, yesterday)]) })).toBeNull();
  });

  it("falls back to a title opened last evening, asked plainly", () => {
    const pick = pickMorning({ session: null, saves: [], opened: { itemId: "9", itemType: "tv", itemName: "Slow Horses", imageUrl: null }, titles, yesterday, statusOf: none, answered: new Set() });
    expect(pick).toMatchObject({ source: "opened", people: [] });
  });
});

describe("the next episode in the queue", () => {
  const seasons = [
    { season_number: 1, episode_count: 3 },
    { season_number: 2, episode_count: 2 },
  ];
  it("is the aired episode after the furthest one marked", () => {
    expect(nextAfterPosition(seasons, new Set(["1:1", "1:3"]), { s: 2, e: 2 })).toEqual({ s: 2, e: 1 });
  });
  it("is nothing when nothing's marked yet, or everything out is", () => {
    expect(nextAfterPosition(seasons, new Set(), { s: 2, e: 2 })).toBeNull();
    expect(nextAfterPosition(seasons, new Set(["2:1"]), { s: 2, e: 1 })).toBeNull();
  });
});
