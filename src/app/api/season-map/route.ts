import { NextRequest } from "next/server";
import { jsonSuccess, jsonError } from "@/utils/apiResponse";
import { fetchTmdb, tmdbConfigured } from "@/utils/tmdbClient";
import { guard } from "@/lib/limits/guard";
import { getTvShowWithSeasons } from "@/utils/tmdbTvShow";
import { buildSeasonMap, MAX_MAP_SEASONS, type SeasonMapResponse } from "@/utils/title/seasonMap";

/**
 * GET /api/season-map?id= — every episode's rating, runtime and finale flag,
 * for the series page's season map (components/tv/SeasonMap).
 *
 * Built like /api/series-runtime and cached more simply: the season payloads
 * are fetched uncached (each is 50–150KB of guest stars; caching them would be
 * a data-cache write per season), and only the computed answer — a few bytes
 * an episode, nothing about you, no titles — is kept, at the CDN, shared by
 * everyone who opens the show. Asked for by the browser when the map comes
 * near the screen, never in the page build.
 */
type Show = {
  seasons?: { season_number: number; episode_count?: number | null; name?: string; air_date?: string | null }[];
};

export async function GET(request: NextRequest) {
  const limited = await guard("tmdb", request);
  if (limited) return limited;
  if (!tmdbConfigured()) return jsonError("TMDB_READ_TOKEN is missing on the server.", 500);

  const id = new URL(request.url).searchParams.get("id");
  if (!id || !/^\d+$/.test(id)) return jsonError("Missing or invalid show id.", 400);

  const show = (await getTvShowWithSeasons(id)) as Show | null;
  if (!show) return jsonError("Couldn't load that show.", 502);

  const list = (show.seasons ?? []).filter((s) => s.season_number > 0 && (s.episode_count ?? 0) > 0);
  if (list.length === 0 || list.length > MAX_MAP_SEASONS) {
    const none: SeasonMapResponse = { seasons: null };
    return jsonSuccess(none, { maxAge: 86400, staleWhileRevalidate: 604800 });
  }

  const payloads = await Promise.all(
    list.map((s) =>
      fetchTmdb(`https://api.themoviedb.org/3/tv/${id}/season/${s.season_number}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ),
  );
  // Nothing loaded: TMDB is down. An error isn't cached at the edge, so the next visit tries again.
  if (payloads.every((p) => !p)) return jsonError("TMDB didn't answer.", 502);

  const body: SeasonMapResponse = {
    seasons: buildSeasonMap(list.map((s, i) => ({ s: s.season_number, airDate: s.air_date, payload: payloads[i] }))),
  };
  // Some seasons missing: show what there is, but don't hold it at the edge for long.
  const partial = payloads.some((p) => !p);
  return jsonSuccess(body, partial ? { maxAge: 300, staleWhileRevalidate: 600 } : { maxAge: 43200, staleWhileRevalidate: 604800 });
}
