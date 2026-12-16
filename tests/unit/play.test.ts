import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { CLUES, FRAME_START, cluesShown, fold, frameDone, frameScore, guessFrame, nextClue, shareText, squares, stateFromScore, suggestions } from "@/lib/play/frame";
import { CHAIN_START, chainDone, chainScore, choose, optionsFor } from "@/lib/play/chain";
import { andList, bestLine, chainLocked, chainPrompt, chainWrong, clueLine, fooledLine, frameDid, gaveItAway, missLine, orList, turnsLine } from "@/lib/play/copy";
import { pickRound, type WhoRoom } from "@/lib/play/round";
import { dayLong, dayShort, localDay } from "@/lib/play/date";
import type { ChainPuzzle, FramePuzzle, PuzzleMonth } from "@/lib/play/types";

const DIR = join(__dirname, "..", "..", "src", "lib", "play", "puzzles");
const months: PuzzleMonth[] = readdirSync(DIR)
  .filter((f) => /^\d{4}-\d{2}\.json$/.test(f))
  .map((f) => JSON.parse(readFileSync(join(DIR, f), "utf8")) as PuzzleMonth);
const frames = months.flatMap((m) => m.frames);
const chains = months.flatMap((m) => m.chains);

const frame: FramePuzzle = frames[0];
const ANSWER = frame.film.id;
const [WRONG_1, WRONG_2] = frame.options.filter((id) => id !== ANSWER);

describe("Frame of the day", () => {
  it("opens the next clue on a wrong guess and stops on the right one", () => {
    let s = guessFrame(FRAME_START, WRONG_1, ANSWER);
    expect(s.clue).toBe(2);
    expect(s.wrong).toEqual([{ id: WRONG_1, at: 1 }]);
    s = guessFrame(s, WRONG_1, ANSWER);
    expect(s.clue).toBe(2); // the same wrong guess twice costs nothing
    s = guessFrame(s, ANSWER, ANSWER);
    expect(frameDone(s)).toBe(true);
    expect(frameScore(s)).toBe(2);
    expect(guessFrame(s, WRONG_2, ANSWER)).toBe(s);
  });

  it("asking for the next clue past the fifth ends the round with nothing", () => {
    let s = FRAME_START;
    for (let i = 0; i < CLUES; i++) s = nextClue(s);
    expect(s.out).toBe(true);
    expect(frameScore(s)).toBe(0);
    expect(cluesShown(s)).toBe(CLUES);
  });

  it("draws the card's squares from what happened at each clue", () => {
    let s = guessFrame(FRAME_START, WRONG_1, ANSWER);
    s = nextClue(s);
    s = guessFrame(s, ANSWER, ANSWER);
    expect(squares(s)).toEqual(["wrong", "passed", "got", "unused", "unused"]);
    expect(squares(stateFromScore(0))).toEqual(["passed", "passed", "passed", "passed", "passed"]);
    expect(squares(stateFromScore(4))).toEqual(["passed", "passed", "passed", "got", "unused"]);
  });

  it("never puts the title on the card", () => {
    const text = shareText("16 Dec", guessFrame(FRAME_START, ANSWER, ANSWER), "ray", "https://letsee.example/app/play/frame");
    expect(text).toContain("ray got it on clue 1");
    expect(text.toLowerCase()).not.toContain(frame.film.title.toLowerCase());
  });

  it("suggests the day's three options until you type, then films from the pool", () => {
    const pool = months[0].pool;
    expect(suggestions("", frame, pool).map((f) => f.id)).toEqual(frame.options);
    const typed = suggestions(frame.film.title.slice(0, 6), frame, pool);
    expect(typed.map((f) => f.id)).toContain(ANSWER);
    expect(suggestions("zzzzqqq", frame, pool)).toEqual([]);
    expect(fold("Amélie & Co.")).toBe("amelie and co");
  });

  it("says each round in plain words", () => {
    expect(clueLine(3, null, false)).toBe("Clue 3 of 5");
    expect(clueLine(5, 2, false)).toBe("Got it on clue 2");
    expect(missLine([])).toBe("First guess. Clean.");
    expect(missLine(["Dune", "Lawrence of Arabia"])).toBe("Not Dune or Lawrence of Arabia.");
    expect(gaveItAway(3)).toBe("The year and genres gave it away.");
    expect(frameDid(0)).toBe("used all five clues");
    expect(orList(["a", "b", "c"])).toBe("a, b or c");
    expect(andList(["a", "b"])).toBe("a and b");
  });
});

describe("the puzzles on disk", () => {
  it("cover every day from 16 December 2026 to 31 January 2027, once each", () => {
    const want: string[] = [];
    for (let d = new Date("2026-12-16T00:00:00Z"); d <= new Date("2027-01-31T00:00:00Z"); d.setUTCDate(d.getUTCDate() + 1)) want.push(d.toISOString().slice(0, 10));
    expect(frames.map((f) => f.date)).toEqual(want);
    expect(chains.map((c) => c.date)).toEqual(want);
    for (const m of months) {
      for (const p of [...m.frames, ...m.chains]) expect(p.date.slice(0, 7)).toBe(m.month);
    }
  });

  it("give every frame its answer among three options, all of them guessable, and a tagline that doesn't name it", () => {
    for (const m of months) {
      const pool = new Set(m.pool.map((f) => f.id));
      for (const f of m.frames) {
        expect(new Set(f.options).size).toBe(3);
        expect(f.options).toContain(f.film.id);
        for (const id of f.options) expect(pool.has(id)).toBe(true);
        expect(f.tagline.toLowerCase()).not.toContain(f.film.title.toLowerCase());
        expect(f.still).toMatch(/^\/\w+\.jpg$/);
        expect(f.face.profile).toMatch(/^\/\w+\.jpg$/);
        expect(f.crop.x).toBeGreaterThanOrEqual(0);
        expect(f.crop.x).toBeLessThanOrEqual(1);
        expect(f.crop.zoom).toBeGreaterThan(1);
      }
    }
    // One film per day, never the same answer twice.
    expect(new Set(frames.map((f) => f.film.id)).size).toBe(frames.length);
  });

  it("give every chain three steps of three with one right answer, joining from to to through via", () => {
    for (const c of chains) {
      for (const step of [c.step1, c.step2, c.step3]) {
        expect(step.options).toHaveLength(3);
        expect(new Set(step.options.map((o) => o.id)).size).toBe(3);
      }
      expect(c.step1.options[c.step1.answer].id).toBe(c.film1.id);
      expect(c.step2.options[c.step2.answer].id).toBe(c.via.id);
      expect(c.step3.options[c.step3.answer].id).toBe(c.film2.id);
      expect(new Set([c.from.id, c.to.id, c.via.id]).size).toBe(3);
      expect(c.film1.id).not.toBe(c.film2.id);
    }
  });
});

describe("Cast chain", () => {
  const chain: ChainPuzzle = chains[0];
  const wrongIndex = (step: number) => [0, 1, 2].find((i) => i !== optionsFor(chain, step).answer)!;

  it("strikes a wrong choice, locks the right one, and counts wrong turns", () => {
    let s = CHAIN_START;
    let r = choose(s, chain, wrongIndex(1));
    expect(r.right).toBe(false);
    s = r.state;
    expect(choose(s, chain, wrongIndex(1)).right).toBeNull(); // already struck
    for (const step of [1, 2, 3]) {
      r = choose(s, chain, optionsFor(chain, step).answer);
      expect(r.right).toBe(true);
      s = r.state;
    }
    expect(chainDone(s)).toBe(true);
    expect(chainScore(s)).toBe(1);
    expect(choose(s, chain, 0).right).toBeNull();
  });

  it("asks and answers in the puzzle's own names", () => {
    expect(chainPrompt(chain, 1).prompt).toBe(`Which of these is ${chain.from.name} in?`);
    expect(chainPrompt(chain, 3).prompt).toBe(`Which ${chain.via.name} film is ${chain.to.name} in?`);
    expect(chainLocked(chain, 1)).toContain(chain.film1.title);
    expect(chainWrong(chain, 2, "Someone")).toBe(`Someone hasn't made a film with ${chain.to.name}.`);
    expect(turnsLine(0)).toBe("No wrong turns.");
    expect(turnsLine(2)).toBe("2 wrong turns on the way.");
  });
});

describe("Who said it?", () => {
  const people = ["priya", "sam", "neha", "aman", "kabir"].map((n) => ({ id: n, username: n, avatarUrl: null }));
  const room: WhoRoom = {
    club: { id: 7, slug: "sunday", name: "Sunday film club" },
    members: people,
    takes: [
      ...["a", "b", "c", "d"].map((x) => ({ authorId: "sam", itemId: x, itemType: "movie" as const, body: `sam on ${x}` })),
      { authorId: "priya", itemId: "e", itemType: "movie", body: "priya on e" },
      { authorId: "neha", itemId: "f", itemType: "movie", body: "neha on f" },
    ],
  };

  it("draws the same five takes for a day, spread across authors before anyone repeats", () => {
    const one = pickRound(room, "2026-12-16", "me");
    expect(one).toEqual(pickRound(room, "2026-12-16", "me"));
    expect(one).toHaveLength(5);
    expect(new Set(one.slice(0, 3).map((r) => r.authorId))).toEqual(new Set(["sam", "priya", "neha"]));
    for (const r of one) {
      expect(r.faces).toHaveLength(4);
      expect(r.faces.map((f) => f.id)).toContain(r.authorId);
    }
    expect(pickRound(room, "2026-12-17", "me").map((r) => r.itemId)).not.toEqual(one.map((r) => r.itemId));
  });

  it("names who you read best, and who fooled you", () => {
    expect(bestLine([])).toBe("They kept you guessing today.");
    expect(bestLine([{ author: "sam", at: 0 }, { author: "priya", at: 1 }, { author: "sam", at: 3 }])).toBe("You knew sam best today.");
    expect(bestLine([{ author: "sam", at: 0 }, { author: "priya", at: 2 }])).toBe("You knew priya and sam best today.");
    expect(fooledLine({ author: "neha", guessed: "sam", film: "Queen" })).toBe("neha fooled you: you thought the Queen take was sam's.");
  });
});

describe("puzzle days", () => {
  it("are the reader's own calendar days, said plainly", () => {
    expect(localDay(new Date(2026, 11, 16, 23, 59))).toBe("2026-12-16");
    expect(dayLong("2026-12-16")).toBe("Wednesday 16 December");
    expect(dayShort("2027-01-01")).toBe("1 Jan");
  });
});
