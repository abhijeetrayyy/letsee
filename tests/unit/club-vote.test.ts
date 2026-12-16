import { describe, expect, it } from "vitest";
import { closeChoices, closesLine, isOpen, tally, winnerOf, type Ballot, type VoteOption } from "@/lib/rooms/clubVoteRules";

const option = (id: string, at: string): VoteOption => ({ itemId: id, itemType: "movie", itemName: `Film ${id}`, imageUrl: null, addedBy: null, createdAt: at });
const ballot = (user: string, id: string): Ballot => ({ userId: user, itemId: id, itemType: "movie" });
const options = [option("lw", "2026-12-14T10:00:00Z"), option("ad", "2026-12-14T11:00:00Z"), option("cp", "2026-12-14T12:00:00Z")];

describe("the club vote", () => {
  it("lists who wants each film, as people, in the order films were added", () => {
    const rows = tally({ options, ballots: [ballot("priya", "lw"), ballot("neha", "lw"), ballot("sam", "ad")] });
    expect(rows.map((r) => [r.itemId, r.voters])).toEqual([
      ["lw", ["priya", "neha"]],
      ["ad", ["sam"]],
      ["cp", []],
    ]);
  });

  it("picks the film most people wanted, a tie going to the one added first", () => {
    expect(winnerOf({ options, ballots: [ballot("a", "ad"), ballot("b", "cp"), ballot("c", "cp")] })?.itemId).toBe("cp");
    expect(winnerOf({ options, ballots: [ballot("a", "cp"), ballot("b", "ad")] })?.itemId).toBe("ad");
    expect(winnerOf({ options, ballots: [] })).toBeNull();
  });

  it("keeps a film and a series with one id apart", () => {
    const tv: VoteOption = { ...option("lw", "2026-12-14T13:00:00Z"), itemType: "tv" };
    const rows = tally({ options: [...options, tv], ballots: [{ userId: "a", itemId: "lw", itemType: "tv" }] });
    expect(rows.find((r) => r.itemType === "movie" && r.itemId === "lw")?.voters).toEqual([]);
    expect(rows.find((r) => r.itemType === "tv")?.voters).toEqual(["a"]);
  });

  it("knows when it's open and says when it closes", () => {
    const now = new Date(2026, 11, 16, 12, 0);
    const sat = new Date(2026, 11, 19, 21, 0).toISOString();
    expect(isOpen({ closesAt: sat }, now.getTime())).toBe(true);
    expect(closesLine(sat, now)).toMatch(/^Voting closes /);
    expect(closesLine(new Date(2026, 11, 16, 21, 0).toISOString(), now)).toMatch(/tonight at/);
    expect(closesLine(new Date(2026, 11, 15, 21, 0).toISOString(), now)).toMatch(/^Closed /);
  });

  it("offers closing times at 9 pm, soonest first, none in the next two hours", () => {
    // A Wednesday noon: tomorrow, Saturday, Sunday.
    const wed = closeChoices(new Date(2026, 11, 16, 12, 0));
    expect(wed.map((c) => c.label)).toEqual(["Tomorrow, 9 pm", "Saturday, 9 pm", "Sunday, 9 pm"]);
    for (const c of wed) expect(new Date(c.iso).getHours()).toBe(21);
    // A Friday: tomorrow is Saturday, said once.
    const fri = closeChoices(new Date(2026, 11, 18, 12, 0));
    expect(fri).toHaveLength(2);
    // Saturday at 8 pm: tonight is too soon, so the next Saturday.
    const satEve = closeChoices(new Date(2026, 11, 19, 20, 0));
    expect(satEve.every((c) => new Date(c.iso).getTime() > new Date(2026, 11, 19, 22, 0).getTime())).toBe(true);
  });
});
