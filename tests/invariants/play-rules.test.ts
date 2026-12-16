import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

/**
 * Play stays calm (docs/design/PHILOSOPHY.md, "Calm, not compulsive";
 * BUILD_PLAN.md phase 6, "Rules, enforced").
 *
 * Games are the place an app most easily grows a streak counter, a "#1 this
 * week", a ranked list of friends. None of that ships here: a score lives
 * inside one round and becomes a moment in a room. This fails the build if
 * any of Play's source says otherwise — the copy, but also a variable named
 * for it, because a variable is where the feature starts.
 */

const ROOT = join(__dirname, "..", "..");
const PLAY = ["src/app/app/play", "src/components/play", "src/lib/play", "scripts/puzzles"];

function files(dir: string, acc: string[] = []): string[] {
  const full = join(ROOT, dir);
  if (!existsSync(full)) return acc;
  for (const entry of readdirSync(full)) {
    const path = join(dir, entry);
    if (statSync(join(ROOT, path)).isDirectory()) files(path, acc);
    else if (/\.(ts|tsx)$/.test(entry)) acc.push(path);
  }
  return acc;
}

const FORBIDDEN: [string, RegExp][] = [
  ["a streak", /streak/i],
  ["days in a row", /in a row/i],
  ["a rank", /\brank(s|ed|ing)?\b/i],
  ["a number one", /#1\b|number one/i],
  ["a leaderboard", /leader\s*board/i],
  ["points or levels", /\b(xp|level up|levels?)\b/i],
  ["a badge", /\bbadges?\b/i],
];

describe("Play counts no days and sets no one against anyone", () => {
  const sources = PLAY.flatMap((d) => files(d));

  it("has Play's source to read", () => {
    // A rule over an empty list passes by saying nothing.
    expect(sources.length).toBeGreaterThan(10);
    expect(sources).toContain("src/lib/play/copy.ts");
  });

  for (const [what, pattern] of FORBIDDEN) {
    it(`never mentions ${what}`, () => {
      const hits = sources.filter((f) => pattern.test(readFileSync(join(ROOT, f), "utf8")));
      expect(hits, `Play's source mentions ${what}`).toEqual([]);
    });
  }

  it("says no exclamation marks to the person playing", () => {
    // The app's copy only (the script prints nothing to a player): a word ending in "!" before a space, a
    // quote or a tag. Code's own "!" (`!x`, `!==`, a non-null `get(id)!;`) never has a letter before it there.
    const app = sources.filter((f) => f.startsWith("src/"));
    const hits = app.filter((f) => /[a-z]![\s"'`<]/i.test(readFileSync(join(ROOT, f), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "")));
    expect(hits).toEqual([]);
  });
});

describe("game results are read by you and your people only", () => {
  const sql = readFileSync(join(ROOT, "migrations", "130_game_results.sql"), "utf8");

  it("is one row per person, game and day", () => {
    expect(sql).toMatch(/PRIMARY KEY \(user_id, game, puzzle_date\)/);
    expect(sql).toMatch(/CHECK \(game IN \('frame', 'chain', 'who'\)\)/);
  });

  it("reads through is_my_person, never are_people", () => {
    expect(sql).toMatch(/FOR SELECT TO authenticated\s+USING \(user_id = auth\.uid\(\) OR public\.is_my_person\(user_id\)\)/);
    expect(sql.replace(/--.*$/gm, "")).not.toMatch(/are_people/);
  });

  it("writes only your own rows, and nothing signed out", () => {
    expect(sql).toMatch(/FOR INSERT TO authenticated\s+WITH CHECK \(user_id = auth\.uid\(\)\)/);
    expect(sql).toMatch(/FOR UPDATE TO authenticated\s+USING \(user_id = auth\.uid\(\)\)\s+WITH CHECK \(user_id = auth\.uid\(\)\)/);
    expect(sql).toMatch(/REVOKE ALL ON TABLE public\.game_results FROM PUBLIC, anon/);
  });
});
