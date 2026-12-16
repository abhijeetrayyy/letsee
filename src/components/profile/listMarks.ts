/**
 * A shared list's seen marks (board List): for each title, whether each of
 * its keepers has seen it, and the filters that come out of that — "Neither
 * of you", "Only priya", "Only you", "Both". Plain functions, tested in
 * tests/unit/list-marks.test.ts.
 */

/** `unknown`: their profile doesn't let you see what they've watched. */
export type Mark = "seen" | "watching" | "no" | "unknown";

export type Keeper = { id: string; username: string; avatarUrl: string | null };

export type FilterKey = "all" | "none" | "notMe" | "onlyMe" | "everyone";

/**
 * Whether you may read someone's library: the rule RLS applies
 * (`profile_visible_to_viewer`), so a mark you can't read shows as unknown
 * rather than as "not yet".
 */
export function canReadMarks(p: { id: string; visibility: string | null | undefined }, me: string | null, follows: Set<string>): boolean {
  if (me && p.id === me) return true;
  const v = String(p.visibility ?? "public").toLowerCase().trim();
  if (v === "public") return true;
  return v === "followers" && !!me && follows.has(p.id);
}

const seen = (m: Mark | undefined) => m === "seen";

/** Which filters a title falls under, given each keeper's mark. */
export function groupsOf(marks: Record<string, Mark>, keepers: Keeper[], me: string | null): Set<FilterKey> {
  const out = new Set<FilterKey>(["all"]);
  const readable = keepers.filter((k) => marks[k.id] !== "unknown");
  const iKeep = !!me && keepers.some((k) => k.id === me);
  if (!readable.length) return out;
  const anySeen = readable.some((k) => seen(marks[k.id]));
  if (!anySeen) out.add("none");
  if (readable.length === keepers.length && readable.every((k) => seen(marks[k.id])) && keepers.length > 1) out.add("everyone");
  if (iKeep) {
    const mine = seen(marks[me!]);
    const others = readable.filter((k) => k.id !== me);
    const othersSeen = others.some((k) => seen(marks[k.id]));
    if (!mine && othersSeen) out.add("notMe");
    if (mine && !othersSeen && others.length) out.add("onlyMe");
  }
  return out;
}

/** The filters as words, for who's looking. Two keepers get names; more get "you". */
export function filterLabels(keepers: Keeper[], me: string | null): { key: FilterKey; label: string }[] {
  const iKeep = !!me && keepers.some((k) => k.id === me);
  const others = keepers.filter((k) => k.id !== me);
  if (keepers.length === 1 && iKeep) {
    return [
      { key: "all", label: "All" },
      { key: "none", label: "Not seen yet" },
    ];
  }
  if (!iKeep) {
    return [
      { key: "all", label: "All" },
      { key: "none", label: keepers.length === 1 ? `Not seen by ${keepers[0].username}` : "Seen by none of them" },
      ...(keepers.length > 1 ? [{ key: "everyone" as const, label: "Seen by all of them" }] : []),
    ];
  }
  if (others.length === 1) {
    return [
      { key: "all", label: "All" },
      { key: "none", label: "Neither of you" },
      { key: "notMe", label: `Only ${others[0].username}` },
      { key: "onlyMe", label: "Only you" },
      { key: "everyone", label: "Both" },
    ];
  }
  return [
    { key: "all", label: "All" },
    { key: "none", label: "None of you" },
    { key: "notMe", label: "Not you yet" },
    { key: "onlyMe", label: "Only you" },
    { key: "everyone", label: "All of you" },
  ];
}

/** The line under "Decide from this list": how many here nobody has seen. Facts only. */
export function unseenLine(none: number, total: number, keepers: number, iKeep: boolean): string | null {
  if (!total) return null;
  if (!iKeep) return null;
  if (keepers <= 1) return none ? `${none} here you haven't seen yet.` : "You've seen everything here.";
  const who = keepers === 2 ? "neither of you has" : "none of you has";
  if (!none) return keepers === 2 ? "You've both seen everything here." : "Between you, everything here has been seen.";
  return `${none} here ${who} seen.`;
}

/** "Seen", "Part-way", "Not yet", or nothing when it can't be read. */
export function markLabel(m: Mark): string | null {
  return m === "seen" ? "Seen" : m === "watching" ? "Part-way" : m === "no" ? "Not yet" : null;
}
