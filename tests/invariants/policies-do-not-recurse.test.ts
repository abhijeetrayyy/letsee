import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * No row-level security policy may lead Postgres back into a table whose
 * policies it is already expanding.
 *
 * Postgres expands a policy's subqueries under row-level security too. When
 * one of those subqueries reaches a table whose own read policy is still being
 * expanded, and that read policy has subqueries of its own, the statement
 * fails with "infinite recursion detected in policy for relation …". It isn't
 * caught by anything until someone presses the button: 131 shipped an insert
 * policy on club_vote_options that counted club_vote_options, so nobody could
 * ever add a film to a group's vote (fixed in 132 by moving the count into a
 * SECURITY DEFINER function, which reads past the policies).
 *
 * This replays every CREATE POLICY / DROP POLICY in migration order, keeps the
 * policies that survive, and walks the tables their subqueries read. A table
 * read through a function is invisible here, and that is the point: a
 * SECURITY DEFINER function is the sanctioned way to break such a cycle.
 */

type Policy = { table: string; command: string; body: string };

const MIGRATIONS = join(process.cwd(), "migrations");

function livePolicies(): Map<string, Policy> {
  const files = readdirSync(MIGRATIONS)
    .filter((f) => /^\d{3}_.*\.sql$/.test(f))
    .sort();
  const live = new Map<string, Policy>();
  const name = String.raw`(?:"([^"]+)"|(\w+))`;
  const table = String.raw`(?:"?public"?\.)?"?(\w+)"?`;
  const create = new RegExp(String.raw`CREATE\s+POLICY\s+${name}\s+ON\s+${table}([\s\S]*?);\s*(?:\n|$)`, "gi");
  const drop = new RegExp(String.raw`DROP\s+POLICY\s+(?:IF\s+EXISTS\s+)?${name}\s+ON\s+${table}`, "gi");
  for (const file of files) {
    // Strip line comments so a `;` or a table name in prose can't end or feed a statement.
    const sql = readFileSync(join(MIGRATIONS, file), "utf8").replace(/--[^\n]*/g, "");
    const events: { at: number; apply: () => void }[] = [];
    for (const m of sql.matchAll(drop)) {
      const key = `${m[3]}.${m[1] ?? m[2]}`;
      events.push({ at: m.index ?? 0, apply: () => live.delete(key) });
    }
    for (const m of sql.matchAll(create)) {
      const key = `${m[3]}.${m[1] ?? m[2]}`;
      const rest = m[4];
      const command = /\bFOR\s+(SELECT|INSERT|UPDATE|DELETE|ALL)\b/i.exec(rest)?.[1]?.toUpperCase() ?? "ALL";
      events.push({ at: m.index ?? 0, apply: () => live.set(key, { table: m[3], command, body: rest }) });
    }
    events.sort((a, b) => a.at - b.at).forEach((e) => e.apply());
  }
  return live;
}

/** Tables a policy body reads in a subquery. */
function reads(body: string): Set<string> {
  const out = new Set<string>();
  for (const m of body.matchAll(/\b(?:FROM|JOIN)\s+(?:"?public"?\.)?"?(\w+)"?/gi)) out.add(m[1]);
  return out;
}

describe("row-level security policies", () => {
  const policies = [...livePolicies().values()];

  // What reading each table under its policies pulls in: the tables named in
  // subqueries of its SELECT (and ALL) policies.
  const readEdges = new Map<string, Set<string>>();
  for (const p of policies) {
    if (p.command !== "SELECT" && p.command !== "ALL") continue;
    const set = readEdges.get(p.table) ?? new Set<string>();
    reads(p.body).forEach((t) => set.add(t));
    readEdges.set(p.table, set);
  }

  /** Expanding `table`'s read policies with `active` already open: the first table met twice, if any. */
  function recursion(table: string, active: string[]): string[] | null {
    const next = readEdges.get(table);
    if (!next || next.size === 0) return null; // no subqueries: Postgres doesn't look further
    if (active.includes(table)) return [...active, table];
    for (const t of next) {
      const found = recursion(t, [...active, table]);
      if (found) return found;
    }
    return null;
  }

  it("parses the policies it is meant to check", () => {
    expect(policies.length).toBeGreaterThan(100);
    expect(policies.some((p) => p.table === "club_vote_options" && p.command === "INSERT")).toBe(true);
  });

  it("never re-enter a table whose policies are being expanded", () => {
    const problems: string[] = [];
    for (const p of policies) {
      const start = reads(p.body);
      if (start.size === 0) continue;
      for (const t of start) {
        const loop = recursion(t, [p.table]);
        if (loop) problems.push(`${p.table} (${p.command}) → ${loop.slice(1).join(" → ")}`);
      }
    }
    expect([...new Set(problems)]).toEqual([]);
  });
});
