import { describe, expect, it } from "vitest";
import {
  andList,
  audienceOf,
  followersLine,
  keepLater,
  laterFilters,
  laterLine,
  previewLine,
  seriesPlace,
  slotNumber,
  totalsLine,
  yearEntry,
} from "@components/profile/v2/profileLogic";
import { canReadMarks, filterLabels, groupsOf, markLabel, unseenLine, type Keeper, type Mark } from "@components/profile/listMarks";
import { EMPTY_FOUR, fourButton, fourHint, inOrder, slotOf, tapPoster, tapSlot, type FourTitle } from "@components/signup/fourSlots";
import { matesFrom } from "@components/signup/mates";
import { TRY, WALL, wallColumns } from "@components/doors/wall";

describe("profile: the band", () => {
  it("names followers, never counts them", () => {
    expect(followersLine([], 0)).toBeNull();
    expect(followersLine(["priya"], 1)).toBe("priya follows you");
    expect(followersLine(["priya", "sam"], 2)).toBe("priya and sam follow you");
    expect(followersLine(["priya", "sam", "aman", "neha"], 4)).toBe("priya, sam, aman and neha follow you");
    expect(followersLine(["priya", "sam", "aman", "neha"], 9)).toBe("priya, sam, aman and others follow you");
    expect(followersLine(["priya", "sam", "aman", "neha"], 9)).not.toMatch(/\d/);
  });

  it("numbers the four 01 to 04", () => {
    expect([0, 1, 2, 3].map(slotNumber)).toEqual(["01", "02", "03", "04"]);
  });

  it("joins words in plain English", () => {
    expect(andList([])).toBe("");
    expect(andList(["a"])).toBe("a");
    expect(andList(["a", "b"])).toBe("a and b");
    expect(andList(["a", "b", "c"])).toBe("a, b and c");
  });
});

describe("profile: what others see", () => {
  it("follows visibility and the profile switches", () => {
    expect(audienceOf({ visibility: "public" })).toEqual({ who: "everyone", diary: true, takes: true });
    expect(audienceOf({ visibility: "followers", showDiary: false })).toEqual({ who: "followers", diary: false, takes: true });
    expect(audienceOf({ visibility: "private", showDiary: true, showReviews: true })).toEqual({ who: "nobody", diary: false, takes: false });
    expect(audienceOf({ visibility: null, showReviews: false }).takes).toBe(false);
  });

  it("says what stays hidden", () => {
    expect(previewLine(audienceOf({ visibility: "public" }), false)).toBe("This is how everyone sees you. Later, your year and private takes stay hidden.");
    expect(previewLine(audienceOf({ visibility: "public", showDiary: false }), true)).toBe("This is how everyone sees you. Your diary, Later and private takes stay hidden.");
    expect(previewLine(audienceOf({ visibility: "followers" }), false)).toMatch(/^This is how the people you accept see you/);
    expect(previewLine(audienceOf({ visibility: "private" }), false)).toMatch(/private/);
  });
});

describe("profile: watching now", () => {
  it("finds the furthest episode, how many of that season, and the next", () => {
    const place = seriesPlace([
      { season: 1, episode: 1, watchedAt: "2026-11-01T20:00:00Z" },
      { season: 1, episode: 2, watchedAt: "2026-11-02T20:00:00Z" },
      { season: 2, episode: 1, watchedAt: "2026-11-20T20:00:00Z" },
      { season: 2, episode: 3, watchedAt: "2026-11-23T20:00:00Z" },
      { season: 0, episode: 4, watchedAt: "2026-12-01T20:00:00Z" },
    ]);
    expect(place).toEqual({ season: 2, seen: 2, next: { s: 2, e: 4 }, last: "2026-11-23T20:00:00Z" });
    expect(seriesPlace([])).toBeNull();
  });
});

describe("profile: Later", () => {
  const items = [
    { itemType: "movie" as const, from: null },
    { itemType: "tv" as const, from: "priya" },
    { itemType: "movie" as const, from: null },
  ];
  it("offers only filters that split something", () => {
    expect(laterFilters(items).map((f) => [f.key, f.count])).toEqual([
      ["all", 3],
      ["movie", 2],
      ["tv", 1],
      ["passed", 1],
    ]);
    expect(laterFilters([{ itemType: "movie", from: null }]).map((f) => f.key)).toEqual(["all"]);
  });
  it("filters", () => {
    expect(items.filter((i) => keepLater(i, "passed"))).toHaveLength(1);
    expect(items.filter((i) => keepLater(i, "movie"))).toHaveLength(2);
    expect(items.filter((i) => keepLater(i, "all"))).toHaveLength(3);
  });
  it("says nothing expires", () => {
    expect(laterLine(92)).toBe("92 waiting. Nothing here expires.");
    expect(laterLine(0)).toMatch(/^Nothing saved yet/);
  });
});

describe("profile: the year and the totals", () => {
  it("is ready from 15 December to 15 January, about the year that's ending", () => {
    expect(yearEntry(new Date(2026, 11, 16))).toMatchObject({ year: 2026, ready: true, eyebrow: "Your 2026 · ready", play: "Play your 2026" });
    expect(yearEntry(new Date(2027, 0, 10))).toMatchObject({ year: 2026, ready: true });
    expect(yearEntry(new Date(2026, 5, 1))).toMatchObject({ year: 2026, ready: false, eyebrow: "Your 2026 so far" });
    expect(yearEntry(new Date(2027, 0, 10)).cardLead).toMatch(/stayed empty/);
  });
  it("puts the totals in one quiet line, Watch later only for you", () => {
    const s = { movieCount: 530, tvCount: 115, episodesCount: 0, watchlistCount: 92 };
    expect(totalsLine(s, true)).toBe("530 films and 115 series watched · 92 on Watch later");
    expect(totalsLine(s, false)).toBe("530 films and 115 series watched");
    expect(totalsLine({ movieCount: 0, tvCount: 0, episodesCount: 0, watchlistCount: 0 }, true)).toBeNull();
  });
});

describe("shared list: seen marks", () => {
  const me: Keeper = { id: "me", username: "ray", avatarUrl: null };
  const priya: Keeper = { id: "p", username: "priya", avatarUrl: null };
  const sam: Keeper = { id: "s", username: "sam", avatarUrl: null };
  const two = [me, priya];
  const g = (marks: Record<string, Mark>, keepers = two, viewer: string | null = "me") => [...groupsOf(marks, keepers, viewer)].sort();

  it("sorts each title into the board's filters for two keepers", () => {
    expect(g({ me: "no", p: "no" })).toEqual(["all", "none"]);
    expect(g({ me: "no", p: "seen" })).toEqual(["all", "notMe"]);
    expect(g({ me: "seen", p: "no" })).toEqual(["all", "onlyMe"]);
    expect(g({ me: "seen", p: "seen" })).toEqual(["all", "everyone"]);
    expect(g({ me: "watching", p: "no" })).toEqual(["all", "none"]);
  });

  it("never counts a mark it may not read as not seen", () => {
    expect(g({ me: "no", p: "unknown" })).toEqual(["all", "none"]);
    expect(g({ me: "seen", p: "unknown" })).toEqual(["all"]);
  });

  it("names the filters by who's looking", () => {
    expect(filterLabels(two, "me").map((f) => f.label)).toEqual(["All", "Neither of you", "Only priya", "Only you", "Both"]);
    expect(filterLabels([me, priya, sam], "me").map((f) => f.label)).toEqual(["All", "None of you", "Not you yet", "Only you", "All of you"]);
    expect(filterLabels([me], "me").map((f) => f.key)).toEqual(["all", "none"]);
    expect(filterLabels(two, null).map((f) => f.key)).toEqual(["all", "none", "everyone"]);
  });

  it("reads marks only where the profile allows", () => {
    const follows = new Set(["p"]);
    expect(canReadMarks({ id: "x", visibility: "public" }, null, new Set())).toBe(true);
    expect(canReadMarks({ id: "p", visibility: "followers" }, "me", follows)).toBe(true);
    expect(canReadMarks({ id: "s", visibility: "followers" }, "me", follows)).toBe(false);
    expect(canReadMarks({ id: "s", visibility: "private" }, "me", follows)).toBe(false);
    expect(canReadMarks({ id: "me", visibility: "private" }, "me", follows)).toBe(true);
  });

  it("states facts under Decide", () => {
    expect(unseenLine(5, 14, 2, true)).toBe("5 here neither of you has seen.");
    expect(unseenLine(0, 14, 2, true)).toBe("You've both seen everything here.");
    expect(unseenLine(3, 9, 3, true)).toBe("3 here none of you has seen.");
    expect(unseenLine(3, 9, 2, false)).toBeNull();
    expect(markLabel("unknown")).toBeNull();
    expect(markLabel("watching")).toBe("Part-way");
  });
});

describe("first run: your four", () => {
  const t = (id: string): FourTitle => ({ itemId: id, itemType: "movie", name: `Film ${id}`, posterPath: null });

  it("fills the next empty slot, and a second tap takes it out", () => {
    let s = tapPoster(EMPTY_FOUR, t("a")).slots;
    s = tapPoster(s, t("b")).slots;
    expect(slotOf(s, t("b"))).toBe(1);
    s = tapPoster(s, t("a")).slots;
    expect(s[0]).toBeNull();
    // The gap stays where it was, and the next poster fills it.
    s = tapPoster(s, t("c")).slots;
    expect(slotOf(s, t("c"))).toBe(0);
  });

  it("says when the four are full, and a slot tap makes room", () => {
    let s = EMPTY_FOUR;
    for (const id of ["a", "b", "c", "d"]) s = tapPoster(s, t(id)).slots;
    const full = tapPoster(s, t("e"));
    expect(full.full).toBe(true);
    expect(full.slots).toBe(s);
    expect(fourHint(s, true)).toMatch(/full/);
    expect(fourHint(s, false)).toBe("That's your four. Tap a slot to swap one out.");
    s = tapSlot(s, 2);
    expect(inOrder(s).map((x) => x.itemId)).toEqual(["a", "b", "d"]);
  });

  it("counts down to Continue", () => {
    expect(fourButton(EMPTY_FOUR)).toEqual({ ready: false, label: "Pick 4 more", status: "0 of 4 picked" });
    const three = [t("a"), t("b"), t("c"), null];
    expect(fourButton(three).label).toBe("Pick one more");
    expect(fourButton([t("a"), t("b"), t("c"), t("d")])).toMatchObject({ ready: true, label: "Continue" });
  });

  it("finds people through what you love, by title, in the order of your four", () => {
    const titles = [
      { item_id: "1", item_type: "movie", item_name: "Mughal-e-Azam" },
      { item_id: "2", item_type: "tv", item_name: "Looking for Alaska" },
    ];
    const rows = [
      { user_id: "kabir", item_id: "2", item_type: "tv" },
      { user_id: "meher", item_id: "1", item_type: "movie" },
      { user_id: "kabir", item_id: "1", item_type: "movie" },
      { user_id: "me", item_id: "1", item_type: "movie" },
      // Same id, other kind: not the same title.
      { user_id: "joel", item_id: "2", item_type: "movie" },
    ];
    const why = matesFrom(titles, rows, "me");
    // Each person once, by the first of your four they share; never you, never a near miss.
    expect(Object.fromEntries(why)).toEqual({ meher: "loves Mughal-e-Azam too", kabir: "loves Mughal-e-Azam too" });
    for (const line of why.values()) expect(line).not.toMatch(/%|\d/);
  });
});

describe("front door: the wall", () => {
  it("is TMDB paths only, and fills every column", () => {
    for (const w of WALL) expect(w.path).toMatch(/^\/[A-Za-z0-9]+\.jpg$/);
    const cols = wallColumns(WALL, 8, 5);
    expect(cols).toHaveLength(8);
    for (const c of cols) expect(c).toHaveLength(5);
    expect(TRY.every((x) => Number.isInteger(x.id) && x.id > 0)).toBe(true);
  });
});
