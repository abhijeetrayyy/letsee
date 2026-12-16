/**
 * The season map's data: every episode's TMDB rating, runtime and whether it
 * closes its season — and nothing else (docs/design/BUILD_PLAN.md, phase 1).
 *
 * Built from the per-season payloads, which are 50–150KB each of guest stars
 * and crew. Those are never cached; this is what's kept, at the edge, shared
 * by everyone who opens the show: a few bytes an episode. No titles, no
 * overviews, no stills, so the map can never leak a spoiler by itself.
 */

/** [episode number, rating (null when too few votes), runtime in minutes (null when unknown), 1 if a finale]. */
export type MapEpisode = [number, number | null, number | null, 0 | 1];
export type MapSeason = { s: number; year: string | null; eps: MapEpisode[] };
export type SeasonMapResponse = { seasons: MapSeason[] | null };

/** Fewer votes than this and the number is noise: one fan's 10. */
export const MIN_VOTES = 3;
/** Past this many seasons (soaps, quiz shows) a map stops being readable or cheap. */
export const MAX_MAP_SEASONS = 30;

type RawEpisode = {
  episode_number?: number;
  vote_average?: number | null;
  vote_count?: number | null;
  runtime?: number | null;
  episode_type?: string | null;
};
type RawSeason = { air_date?: string | null; episodes?: RawEpisode[] } | null;

export function buildSeasonMap(list: { s: number; airDate?: string | null; payload: RawSeason }[]): MapSeason[] {
  const out: MapSeason[] = [];
  for (const { s, airDate, payload } of list) {
    const raw = (payload?.episodes ?? []).filter((e) => typeof e.episode_number === "number" && e.episode_number > 0);
    if (raw.length === 0) continue;
    raw.sort((a, b) => (a.episode_number ?? 0) - (b.episode_number ?? 0));
    const lastNumber = raw[raw.length - 1].episode_number;
    const eps: MapEpisode[] = raw.map((e) => {
      const votes = e.vote_count ?? 0;
      const rating = votes >= MIN_VOTES && typeof e.vote_average === "number" && e.vote_average > 0 ? Math.round(e.vote_average * 10) / 10 : null;
      const runtime = typeof e.runtime === "number" && e.runtime > 0 ? e.runtime : null;
      // TMDB marks finales on most current shows; on older ones the last
      // episode listed is the finale by definition.
      const finale = e.episode_type === "finale" || (e.episode_type == null && e.episode_number === lastNumber) ? 1 : 0;
      return [e.episode_number!, rating, runtime, finale];
    });
    const date = (payload?.air_date ?? airDate ?? "").slice(0, 4);
    out.push({ s, year: /^\d{4}$/.test(date) ? date : null, eps });
  }
  return out;
}

/**
 * Five shades across this show's own range, so a show rated 7.7 to 8.6 still
 * reads as a gradient rather than five near-identical squares. Band 0 is the
 * lowest, 4 the highest; null when there's no rating.
 */
export function ratingBands(seasons: MapSeason[]): { band: (r: number | null) => number | null; min: number | null; max: number | null } {
  const all = seasons.flatMap((s) => s.eps.map((e) => e[1])).filter((r): r is number => r !== null);
  if (all.length === 0) return { band: () => null, min: null, max: null };
  const min = Math.min(...all);
  const max = Math.max(...all);
  const span = max - min;
  return {
    min,
    max,
    band: (r) => {
      if (r === null) return null;
      if (span < 0.05) return 2;
      return Math.min(4, Math.floor(((r - min) / span) * 5));
    },
  };
}

/** Total minutes of a list of episodes, counting unknown runtimes as the season's typical one. */
export function minutesOf(eps: MapEpisode[], fallback: number | null): number {
  const known = eps.map((e) => e[2]).filter((m): m is number => m !== null);
  const typical = known.length ? Math.round(known.reduce((a, b) => a + b, 0) / known.length) : fallback ?? 0;
  return eps.reduce((sum, e) => sum + (e[2] ?? typical), 0);
}

/** "4h 49m", "52m", "25h 35m". */
export function formatMinutes(min: number): string {
  if (min <= 0) return "";
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h === 0 ? `${m}m` : m === 0 ? `${h}h` : `${h}h ${m}m`;
}
