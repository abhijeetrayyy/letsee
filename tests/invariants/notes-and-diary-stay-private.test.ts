import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { read, rel, sourceFiles } from "./schema";

/**
 * Two promises the interface makes in words, kept here in code.
 *
 * "Your Remember notes always stay yours": the note must not travel. It once
 * rode along on the pass a save makes when it names someone, a row that person
 * can read (fixed with 133).
 *
 * "Show your diary: off" hides days, places, people and episodes from
 * everyone: any later migration that rewrites one of these read rules has to
 * keep asking the diary, not just the profile.
 */
const MIGRATIONS = join(process.cwd(), "migrations");
const sql = readdirSync(MIGRATIONS)
  .filter((f) => /^\d{3}_.*\.sql$/.test(f))
  .sort()
  .map((f) => readFileSync(join(MIGRATIONS, f), "utf8").replace(/--[^\n]*/g, ""))
  .join("\n");

/** The last CREATE POLICY for reading `table` that lets anyone but the owner in. */
function lastReadPolicy(table: string, name: string): string {
  const all = [...sql.matchAll(new RegExp(String.raw`CREATE\s+POLICY\s+"?${name}"?\s+ON\s+(?:public\.)?"?${table}"?([\s\S]*?);`, "gi"))];
  return all.at(-1)?.[1] ?? "";
}

describe("notes and the diary answer to their owner", () => {
  it.each([
    ["viewings", "viewings_select_profile_visible"],
    ["watched_episodes", "watched_episodes_select_profile_visible"],
    ["watched_items", "watched_items_select_profile_visible"],
    ["user_activity", "user_activity_select_visible"],
  ])("%s is read under the diary switch", (table, name) => {
    expect(lastReadPolicy(table, name)).toContain("diary_visible_to_viewer(user_id)");
  });

  it.each(["watch_companions", "profile_taste_titles", "reviews_for_title"])("%s() asks the diary before it says when or who", (fn) => {
    const bodies = [...sql.matchAll(new RegExp(String.raw`CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+public\.${fn}\([\s\S]*?\$function\$([\s\S]*?)\$function\$`, "gi"))];
    expect(bodies.at(-1)?.[1]).toContain("diary_visible_to_viewer");
  });

  it("never copies a save's note anywhere", () => {
    const problems = sourceFiles()
      .filter((f) => /\bnote:\s*[\w.]*\bsave_note\b/.test(read(f)) && /\.(insert|upsert)\(/.test(read(f)))
      .map((f) => rel(f));
    expect(problems).toEqual([]);
  });
});
