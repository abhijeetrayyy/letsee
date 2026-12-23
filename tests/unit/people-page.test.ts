import { describe, expect, it } from "vitest";
import { byMeeting, cardFilms, few, joinedLine, noSignals, whyThem, type Signals } from "@/lib/people/meet";
import { byDay, intoStories, storyLine } from "@/lib/people/stories";
import type { ActivityEvent, ActivityKind } from "@/lib/db/activity";
import { mergeWeek } from "@/lib/people/home";
import type { PersonViewing } from "@/lib/db/peopleActivity";
import { nameSize } from "@components/profile/v2/profileLogic";
import { middleSquare, pathOf } from "@/lib/profile/picture";
import { usernameProblem } from "@/lib/people/username";

/**
 * People → Everyone and Activity: who comes first and why, a day of someone's
 * marks as one moment, and a week that counts a tap as well as a log.
 */
const NOW = Date.parse("2026-12-23T12:00:00Z");
const film = (name: string) => ({ itemId: name, itemType: "movie" as const, name, image: `${name}.jpg` });
const s = (over: Partial<Signals>): Signals => ({ ...noSignals(), ...over });

describe("who to meet first", () => {
  it("puts what you share ahead of who you know, and who you know ahead of who's new", () => {
    const people = [
      { id: "new", signals: s({ joinedAt: "2026-12-22T00:00:00Z" }) },
      { id: "active", signals: s({ lastAt: "2026-12-22T00:00:00Z" }) },
      { id: "via", signals: s({ via: ["asha"] }) },
      { id: "loves", signals: s({ loves: [film("Her")] }) },
    ];
    expect(byMeeting(people, NOW).map((p) => p.id)).toEqual(["loves", "via", "active", "new"]);
  });

  it("gives one true reason, in words, never a number or a percentage", () => {
    expect(whyThem(s({ loves: [film("Her")], via: ["asha"] }))).toBe("You both love Her");
    expect(whyThem(s({ loves: [film("Her"), film("Parasite"), film("Heat")] }))).toBe("You both love Her, Parasite and more");
    expect(whyThem(s({ via: ["asha", "gita"] }))).toBe("Followed by asha and gita");
    expect(whyThem(s({ seen: ["Interstellar"] }))).toBe("You've both seen Interstellar");
    expect(whyThem(s({ lastAt: "2026-12-22T00:00:00Z" }))).toBeNull();
    for (const line of [whyThem(s({ loves: ["a", "b", "c", "d", "e"].map(film) })), few(["a", "b", "c", "d"])]) expect(line).not.toMatch(/\d|%/);
  });

  it("says when someone joined, with the year once it isn't this one", () => {
    expect(joinedLine("2026-12-20T00:00:00Z", NOW)).toBe("Joined this week");
    expect(joinedLine("2026-12-02T00:00:00Z", NOW)).toBe("Joined this month");
    expect(joinedLine("2026-08-18T00:00:00Z", NOW)).toBe("Joined in August");
    expect(joinedLine("2025-08-18T00:00:00Z", NOW)).toBe("Joined in August 2025");
    expect(joinedLine(null, NOW)).toBeNull();
  });

  it("shows four films, what you share first, each once and only with a picture", () => {
    const blank = { ...film("No poster"), image: null };
    expect(cardFilms([film("Her")], [film("A"), film("Her"), blank], [film("B")], [film("C"), film("D")]).map((f) => f.name)).toEqual(["Her", "A", "B", "C"]);
  });
});

let n = 0;
const ev = (who: string, kind: ActivityKind, at: string, name?: string, over: Partial<ActivityEvent> = {}): ActivityEvent => ({
  id: `e${++n}`,
  kind,
  at,
  person: { id: who, username: who, avatarUrl: null, visibility: "public" },
  ...(name ? { title: { itemId: name, itemType: "movie", name, imageUrl: null } } : {}),
  ...over,
});

describe("a day of someone's activity is one moment", () => {
  it("joins what they did into one story, a title they watched and loved once", () => {
    const [story, ...rest] = intoStories([
      ev("dee", "watched", "2026-12-02T10:04:00", "Spider-Man"),
      ev("dee", "loved", "2026-12-02T10:03:00", "Spider-Man"),
      ev("dee", "watched", "2026-12-02T10:02:00", "Apocalypse Z"),
      ev("dee", "loved", "2026-12-02T10:01:00", "Apocalypse Z"),
      ev("dee", "joined", "2026-12-02T10:00:00"),
    ]);
    expect(rest).toEqual([]);
    expect(story.titles.map((t) => [t.name, t.watched, t.loved])).toEqual([
      ["Spider-Man", true, true],
      ["Apocalypse Z", true, true],
    ]);
    expect(storyLine(story)).toBe("joined letsee and loved 2 films");
  });

  it("runs a single title's sentence on into its name", () => {
    const line = (...events: ActivityEvent[]) => storyLine(intoStories(events)[0]);
    const at = "2026-12-02T10:00:00";
    expect(line(ev("a", "watching", at, "Heat"))).toBe("started watching");
    expect(line(ev("a", "watched", at, "Heat"), ev("a", "loved", at, "Heat"))).toBe("watched and loved");
    expect(line(ev("a", "rated", at, "Heat", { score: 9 }))).toBe("rated");
    expect(line(ev("a", "reviewed", at, "Heat", { words: "Still got me." }))).toBe("wrote about");
    expect(line(ev("a", "watched", at, "Heat"), ev("a", "list", at, undefined, { list: { id: 1, name: "Rain" } }))).toBe("made a list and watched");
  });

  it("keeps two people and two days apart, newest first", () => {
    const days = byDay(
      intoStories([ev("a", "watched", "2026-12-03T09:00:00", "Heat"), ev("b", "watched", "2026-12-02T22:00:00", "Her"), ev("a", "watched", "2026-12-02T21:00:00", "Up")]),
    );
    expect(days.map((d) => [d.day, d.stories.map((x) => x.person.id)])).toEqual([
      ["2026-12-03", ["a"]],
      ["2026-12-02", ["b", "a"]],
    ]);
  });

  it("keeps the newest score and words, and leads with what was written about", () => {
    const [story] = intoStories([
      ev("a", "loved", "2026-12-02T12:00:00", "Her"),
      ev("a", "reviewed", "2026-12-02T11:00:00", "Heat", { score: 9, words: " Better. " }),
      ev("a", "rated", "2026-12-02T10:00:00", "Heat", { score: 6 }),
    ]);
    expect(story.titles[0]).toMatchObject({ name: "Heat", score: 9, words: "Better." });
  });
});

describe("a week counts a tap as well as a log", () => {
  const v = (userId: string, itemId: string, day: string, hour = 12): PersonViewing => ({ userId, itemId, itemType: "movie", itemName: itemId, imageUrl: null, watchedOn: day, at: `${day}T${hour}:00:00Z` });

  it("shows someone who only ever marks", () => {
    expect(mergeWeek([], [v("p", "Obsession", "2026-12-22")]).map((x) => x.itemId)).toEqual(["Obsession"]);
  });

  it("has a title once, as the log, and newest first", () => {
    const out = mergeWeek([v("p", "Heat", "2026-12-20")], [v("p", "Heat", "2026-12-22"), v("p", "Her", "2026-12-21"), v("q", "Heat", "2026-12-19")]);
    expect(out.map((x) => [x.userId, x.itemId, x.watchedOn])).toEqual([
      ["p", "Her", "2026-12-21"],
      ["p", "Heat", "2026-12-20"],
      ["q", "Heat", "2026-12-19"],
    ]);
  });

  it("doesn't let one sitting of fifty marks fill the page", () => {
    const sitting = Array.from({ length: 50 }, (_, i) => v("p", `f${i}`, "2026-12-22", 10));
    expect(mergeWeek([], [...sitting, v("q", "Up", "2026-12-21")]).map((x) => x.userId)).toEqual(["p", "p", "p", "q"]);
  });
});

describe("a profile's name and picture", () => {
  it("sets a long name smaller, so it never breaks in the middle", () => {
    expect(nameSize("mira")).toContain("sm:text-6xl");
    expect(nameSize("alongusername1")).toBe("text-3xl sm:text-4xl");
  });

  it("cuts the largest square from the middle of a photo", () => {
    expect(middleSquare(4000, 3000)).toEqual({ x: 500, y: 0, side: 3000 });
    expect(middleSquare(1080, 1920)).toEqual({ x: 0, y: 420, side: 1080 });
  });

  it("knows its own files from a link someone pasted", () => {
    expect(pathOf("https://x.supabase.co/storage/v1/object/public/avatars/u1/17.webp")).toBe("u1/17.webp");
    expect(pathOf("https://www.example.com/me.png")).toBeNull();
    expect(pathOf(null)).toBeNull();
  });

  it("doesn't let anyone take the name of a page under People", () => {
    for (const name of ["rooms", "find", "activity"]) expect(usernameProblem(name)).not.toBeNull();
    expect(usernameProblem("room")).toBeNull();
  });
});
