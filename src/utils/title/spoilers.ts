import type { Ep } from "@/lib/logging/episodes";

/**
 * What the spoiler shield lets through for one episode (docs/design/BUILD_PLAN.md,
 * phase 1).
 *
 * - `open`: everything — title, still, synopsis, rating, friends' notes.
 *   Anything you've watched, anything behind your place (a skipped episode is
 *   behind you, not ahead), and every episode when the shield is off.
 * - `next`: the episode you're about to watch. Its title, runtime and
 *   still show, so you can find it (Series board: the Up next card and its
 *   row); its synopsis stays folded until you press play. The episode's own
 *   page keeps the still back too, since that is where the synopsis would be.
 * - `hidden`: past your place. No title, no still, no synopsis, no rating.
 *
 * Specials (season 0) sit outside the order, so they open only once watched.
 * Pure, so the season map, the episode list, the episode page and the tests
 * all agree.
 */
export type SpoilerLevel = "open" | "next" | "hidden";

const after = (a: Ep, b: Ep) => a.s > b.s || (a.s === b.s && a.e > b.e);

export function spoilerLevel(
  ep: Ep,
  opts: { shield: boolean; watched: Set<string>; place: Ep | null; next: Ep | null },
): SpoilerLevel {
  if (!opts.shield) return "open";
  if (opts.watched.has(`${ep.s}:${ep.e}`)) return "open";
  if (opts.next && opts.next.s === ep.s && opts.next.e === ep.e) return "next";
  if (ep.s <= 0) return "hidden";
  if (opts.place && !after(ep, opts.place)) return "open";
  return "hidden";
}

/**
 * The first season the shield hides whole: the season after the one you're
 * in. Trailers and featurettes named for it (or any later one) stay folded.
 * Null when the shield is off. With no place yet, everything after season 1.
 */
export function firstHiddenSeason(shield: boolean, place: Ep | null, next: Ep | null): number | null {
  if (!shield) return null;
  const current = next?.s ?? place?.s ?? 1;
  return Math.max(1, current) + 1;
}

/** "Season 3 Trailer", "S3 teaser", "Series 2 | Official trailer" → 3, 3, 2. Null when a video names no season. */
export function seasonNamedIn(text: string): number | null {
  const m = /\b(?:season|series|s)\s*(\d{1,2})\b/i.exec(text);
  return m ? Number(m[1]) : null;
}

/** The furthest regular episode in a set of watched rows, by order. No season list needed. */
export function furthestOf(rows: { season_number: number; episode_number: number }[]): Ep | null {
  let best: Ep | null = null;
  for (const r of rows) {
    if (r.season_number <= 0) continue;
    if (!best || r.season_number > best.s || (r.season_number === best.s && r.episode_number > best.e)) best = { s: r.season_number, e: r.episode_number };
  }
  return best;
}
