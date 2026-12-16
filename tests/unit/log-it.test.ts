import { describe, expect, it, vi } from "vitest";

// The read helpers live beside the pure ones; none of them runs here.
vi.mock("@/utils/supabase/client", () => ({ supabase: {} }));

import { likeliestRows, type LikelyEpisode, type OpenPass, type PartWay, type TonightPick, type TonightSave } from "@/lib/logging/likeliest";
import {
  dayWord,
  detailsSummary,
  joinNames,
  manyDone,
  manyLabel,
  readNote,
  rewatchNote,
  stampLine,
  stubAfterNote,
  stubNumber,
  titlesWord,
  withNote,
  yesterdayOf,
} from "@/lib/logging/logDetails";
import { passLabel, passNote, splitBySeen } from "@/lib/logging/seenBy";
import { planColumns, planWhen, thanksText } from "@/lib/logging/plan";

const sam = { userId: "u-sam", username: "sam", avatarUrl: null };
const priya = { userId: "u-priya", username: "priya", avatarUrl: null };

const tonight: TonightPick = { itemId: "693134", itemType: "movie", itemName: "Dune: Part Two", imageUrl: "/dune.jpg", with: [sam] };
const ep = (id: string, over: Partial<LikelyEpisode> = {}): LikelyEpisode => ({
  show_id: id,
  show_name: `Show ${id}`,
  poster_path: null,
  can_mark_next: true,
  is_caught_up: false,
  up_next: [{ s: 1, e: 4 }],
  ...over,
});
const partWay: PartWay = { itemId: "122906", itemType: "movie", itemName: "About Time", imageUrl: null, since: "2026-12-07T12:00:00Z" };
const pass: OpenPass = { id: 7, itemId: "666277", itemType: "movie", itemName: "Past Lives", imageUrl: null, note: "Watch it alone, then call me.", from: priya };
const save: TonightSave = { itemId: "1", itemType: "movie", itemName: "Heat", imageUrl: null, with: sam, withName: null };

describe("Log it: the likeliest rows", () => {
  it("leads with tonight's pick, then the next episode, part-way, passed, saved for tonight", () => {
    const rows = likeliestRows({ tonight, episodes: [ep("90")], partWay: [partWay], passes: [pass], tonightSaves: [save] });
    expect(rows.map((r) => r.kind === "episode" ? `episode:${r.episode.show_id}` : r.kicker)).toEqual([
      "Tonight's pick",
      "episode:90",
      "Part-way through",
      "Passed by priya",
      "Saved for tonight",
    ]);
    const first = rows[0];
    expect(first.kind === "title" && first.sub).toBe("With sam · Film");
    expect(first.kind === "title" && first.with).toEqual([sam]);
    expect(rows[2].kind === "title" && rows[2].sub).toBe("Started 7 Dec · Film");
    expect(rows[3].kind === "title" && rows[3].sub).toBe("“Watch it alone, then call me.”");
  });

  it("shows each title once and at most six rows", () => {
    const dupe: TonightSave = { ...save, itemId: tonight.itemId, itemName: tonight.itemName };
    const rows = likeliestRows({
      tonight,
      episodes: [ep("1"), ep("2"), ep("3")],
      partWay: [partWay, { ...partWay, itemId: "9" }, { ...partWay, itemId: "10" }],
      passes: [pass, { ...pass, id: 8, itemId: "11" }],
      tonightSaves: [dupe, save],
    });
    expect(rows).toHaveLength(6);
    expect(new Set(rows.map((r) => r.key)).size).toBe(6);
    // Two episodes, never the third, however many shows you're on.
    expect(rows.filter((r) => r.kind === "episode")).toHaveLength(2);
  });

  it("offers a series with no episode to tick as its page, last", () => {
    const rows = likeliestRows({ tonight: null, episodes: [ep("5", { can_mark_next: false })], partWay: [], passes: [], tonightSaves: [] });
    expect(rows).toEqual([
      { kind: "series", key: "tv:5", kicker: "Watching", sub: "Series · pick the episode", title: { itemId: "5", itemType: "tv", itemName: "Show 5", imageUrl: null } },
    ]);
  });

  it("leaves out shows you're caught up on, and says nothing when there's nothing", () => {
    expect(likeliestRows({ tonight: null, episodes: [ep("6", { is_caught_up: true })], partWay: [], passes: [], tonightSaves: [] })).toEqual([]);
  });

  it("puts a save's plain-name companion on the row", () => {
    const rows = likeliestRows({ tonight: null, episodes: [], partWay: [], passes: [], tonightSaves: [{ ...save, with: null, withName: "Mum" }] });
    expect(rows[0].kind === "title" && [rows[0].sub, rows[0].withName]).toEqual(["With Mum · Film", "Mum"]);
  });
});

describe("Log it: the details' words", () => {
  const today = "2026-12-16";

  it("names days the way the boards do", () => {
    expect(dayWord("2026-12-16", today)).toBe("Wed 16 Dec");
    expect(dayWord("2025-03-14", today)).toBe("Fri 14 Mar 2025");
    expect(yesterdayOf(today)).toBe("2026-12-15");
    expect(yesterdayOf("2027-01-01")).toBe("2026-12-31");
    expect(stubNumber("2026-12-16")).toBe("16·12·26");
  });

  it("joins names plainly", () => {
    expect(joinNames([])).toBe("");
    expect(joinNames(["sam"])).toBe("sam");
    expect(joinNames(["sam", "priya", "aman"])).toBe("sam, priya and aman");
  });

  it("says who's told about who was there", () => {
    expect(withNote([])).toBe("Just you. Nobody is told.");
    expect(withNote([], ["Mum"])).toBe("Only you see their names, and nothing is sent to them.");
    expect(withNote(["sam"])).toMatch(/^sam can add it to their diary too\./);
    expect(withNote(["sam", "priya"])).toMatch(/^sam and priya can add it to theirs too\./);
  });

  it("says who can read the words", () => {
    expect(readNote("me", ["sam"], "Dune")).toBe("Only you can read it.");
    expect(readNote("us", ["sam"], "Dune")).toBe("Only sam can read it.");
    expect(readNote("us", [], "Dune")).toBe("Nobody else on letsee was there, so only you.");
    expect(readNote("shelf", [], "Dune")).toBe("Anyone who opens Dune on letsee can read it.");
  });

  it("says whether it's a rewatch, never asks", () => {
    expect(rewatchNote(true)).toMatch(/rewatch/);
    expect(rewatchNote(false)).toBe("First time in your diary.");
  });

  it("sums up the log by Save", () => {
    expect(detailsSummary({ day: today, today, place: "home", people: ["sam"], score: 8, rewatch: false })).toBe("Tonight, Wed 16 Dec · Home · with sam · ★★★★");
    expect(detailsSummary({ day: "2026-12-15", today, place: "cinema", people: [], score: null, rewatch: true })).toBe("Tue 15 Dec · Cinema · on your own · rewatch");
  });

  it("stamps the printed stub", () => {
    expect(stampLine({ itemName: "Dune: Part Two", day: today, place: "home", people: ["sam"], score: 8 })).toBe("Dune: Part Two · Wed 16 Dec 2026 · Home · With sam · ★★★★");
    expect(stampLine({ itemName: "Heat", day: today, place: "other", people: [], score: 9 })).toBe("Heat · Wed 16 Dec 2026 · Somewhere else · ★★★★½");
    expect(stubAfterNote([])).toBeNull();
    expect(stubAfterNote(["sam"])).toBe("sam can add it to theirs.");
  });

  it("labels Log many by what it will do", () => {
    expect(titlesWord(1)).toBe("one title");
    expect(titlesWord(14)).toBe("14 titles");
    expect(manyLabel(0, today, today)).toBe("Tick what you watched");
    expect(manyLabel(3, today, today)).toBe("Log three titles on Wed 16 Dec");
    expect(manyLabel(2, null, today)).toBe("Mark two titles watched");
    expect(manyDone(3, "2026-12-15", today)).toBe("Three titles in your diary on Tue 15 Dec");
    expect(manyDone(1, null, today)).toBe("Marked as watched");
  });
});

describe("Pass it on", () => {
  const people = [
    { id: "a", username: "aman" },
    { id: "n", username: "neha" },
    { id: "p", username: "priya" },
  ];

  it("keeps people who've seen it out of the targets, rated first", () => {
    const split = splitBySeen(people, new Map([["a", null], ["p", 9]]));
    expect(split.open.map((p) => p.username)).toEqual(["neha"]);
    expect(split.seen.map((s) => [s.person.username, s.score])).toEqual([
      ["priya", 9],
      ["aman", null],
    ]);
  });

  it("says where it goes and names the button", () => {
    expect(passLabel([], [])).toBe("Pick someone");
    expect(passLabel(["neha"], [])).toBe("Pass to neha");
    expect(passLabel([], ["Sunday film club"])).toBe("Pass to Sunday film club");
    expect(passLabel(["neha"], ["Sunday film club"])).toBe("Pass to both");
    expect(passLabel(["a", "b", "c"], [])).toBe("Pass to 3");
    expect(passNote([], [])).toBe("Pick who it's for. Your line goes with it.");
    expect(passNote(["neha"], [])).toMatch(/^It lands in your room with neha\./);
    expect(passNote([], ["Sunday film club"])).toMatch(/talk, as a pick/);
  });
});

describe("Mark it: a save's plan", () => {
  const today = "2026-12-16";

  it("reads what a save is for", () => {
    expect(planWhen(null, today)).toBeNull();
    expect(planWhen({ saveFor: "date", saveForDate: today }, today)).toBe("tonight");
    expect(planWhen({ saveFor: "tonight", saveForDate: null }, today)).toBe("tonight");
    expect(planWhen({ saveFor: "weekend", saveForDate: null }, today)).toBe("weekend");
    expect(planWhen({ saveFor: "date", saveForDate: "2026-12-01" }, today)).toBe("someday");
    // A particular day still ahead is none of the three.
    expect(planWhen({ saveFor: "date", saveForDate: "2026-12-24" }, today)).toBeNull();
  });

  it("writes tonight as today's date, so it lapses tomorrow", () => {
    expect(planColumns("tonight", today)).toEqual({ save_for: "date", save_for_date: today });
    expect(planColumns("weekend", today)).toEqual({ save_for: "weekend", save_for_date: null });
  });

  it("thanks in plain words", () => {
    expect(thanksText("Past Lives", "weekend")).toBe("Saved Past Lives for the weekend. Thank you.");
    expect(thanksText("Past Lives", null)).toBe("Saved Past Lives. Thank you.");
  });
});
