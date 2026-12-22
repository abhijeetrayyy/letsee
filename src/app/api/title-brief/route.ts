import { NextRequest } from "next/server";
import { serverFetchJson } from "@/utils/serverFetch";
import { jsonError, jsonSuccess } from "@/utils/apiResponse";
import { tmdbConfigured } from "@/utils/tmdbClient";
import { guard } from "@/lib/limits/guard";

/**
 * GET /api/title-brief?type=movie|tv&id=&region=IN[&season=2] — a title in
 * brief, for the places that show it as a picture rather than a page: Home's
 * hero, "What you're watching" and Find's top match. Its backdrop, how long
 * it runs, its year and genres, who made it, and the subscription service
 * it's on where you are; with a season, that season's episode names and
 * lengths.
 *
 * Nothing a browser could read had a backdrop: your library keeps posters,
 * and /api/title-images is posters too. Rooms, Decide and takes ask
 * without a region, for the picture and one line. One TMDB call,
 * everything else rides along on it, and the answer is under a kilobyte.
 *
 * The same for everyone in a country, so it is one CDN entry per title and
 * region for a day, stale for a week. The browser keeps its own copy for
 * twelve hours, so opening Home again asks for nothing. Fetched with no-store:
 * TMDB's payload never enters Next's data cache.
 */
export type BriefEpisode = { e: number; name: string | null; runtime: number | null };
export type BriefPerson = { id: number; name: string };
export type TitleBrief = {
  backdrop: string | null;
  poster: string | null;
  /** A film's length; for a series, its usual episode. Minutes. */
  runtime: number | null;
  year: string | null;
  /** At most two, as TMDB says them. */
  genres: string[];
  /** Directors of a film, creators of a series. At most two. */
  by: BriefPerson[];
  /** The two billed first. */
  cast: BriefPerson[];
  /** Regular episodes in the whole series. */
  episodes: number | null;
  /** The first service that has it with a subscription, in JustWatch's order for the region. */
  service: string | null;
  /** The asked-for season's episodes. Names and lengths only: never a synopsis or a picture. */
  season: BriefEpisode[] | null;
};

type Named = { id?: number; name?: string };
type Title = {
  backdrop_path?: string | null;
  poster_path?: string | null;
  runtime?: number | null;
  episode_run_time?: number[];
  last_episode_to_air?: { runtime?: number | null } | null;
  release_date?: string | null;
  first_air_date?: string | null;
  genres?: { name?: string }[];
  number_of_episodes?: number | null;
  created_by?: Named[];
  credits?: { cast?: Named[]; crew?: (Named & { job?: string })[] };
  "watch/providers"?: { results?: Record<string, { flatrate?: { provider_name?: string; display_priority?: number }[] }> };
  [season: `season/${number}`]: { episodes?: { episode_number?: number; name?: string; runtime?: number | null }[] } | undefined;
};

const people = (list: Named[] | undefined, max = 2): BriefPerson[] =>
  (list ?? []).filter((p): p is BriefPerson => typeof p.id === "number" && !!p.name).slice(0, max).map((p) => ({ id: p.id, name: p.name }));

export async function GET(request: NextRequest) {
  const limited = await guard("tmdb", request);
  if (limited) return limited;
  if (!tmdbConfigured()) return jsonError("TMDB_READ_TOKEN is missing on the server.", 500);

  const params = new URL(request.url).searchParams;
  const type = params.get("type");
  const id = params.get("id") ?? "";
  const region = (params.get("region") ?? "US").toUpperCase();
  const seasonParam = params.get("season");
  if ((type !== "movie" && type !== "tv") || !/^\d+$/.test(id) || !/^[A-Z]{2}$/.test(region)) return jsonError("Missing or invalid title.", 400);
  if (seasonParam !== null && (type !== "tv" || !/^\d{1,3}$/.test(seasonParam))) return jsonError("Invalid season.", 400);
  const season = seasonParam === null ? null : Number(seasonParam);

  const extras = ["credits", "watch/providers", ...(season === null ? [] : [`season/${season}`])].join(",");
  let data: Title;
  try {
    data = await serverFetchJson<Title>(`https://api.themoviedb.org/3/${type}/${id}?append_to_response=${extras}`, { timeoutMs: 8000 });
  } catch (err) {
    return jsonError((err as Error).message ?? "Couldn't load that title.", 502);
  }

  const crew = data.credits?.crew ?? [];
  const offers = [...(data["watch/providers"]?.results?.[region]?.flatrate ?? [])].sort((a, b) => (a.display_priority ?? 999) - (b.display_priority ?? 999));
  const body: TitleBrief = {
    backdrop: data.backdrop_path ?? null,
    poster: data.poster_path ?? null,
    runtime: (type === "movie" ? data.runtime : (data.episode_run_time?.[0] ?? data.last_episode_to_air?.runtime)) || null,
    year: (data.release_date ?? data.first_air_date ?? "").slice(0, 4) || null,
    genres: (data.genres ?? []).map((g) => g.name).filter((n): n is string => !!n).slice(0, 2),
    by: type === "movie" ? people(crew.filter((c) => c.job === "Director")) : people(data.created_by),
    cast: people(data.credits?.cast),
    episodes: type === "tv" ? data.number_of_episodes ?? null : null,
    service: offers[0]?.provider_name ?? null,
    season:
      season === null
        ? null
        : (data[`season/${season}`]?.episodes ?? [])
            .filter((e) => typeof e.episode_number === "number")
            .map((e) => ({ e: e.episode_number as number, name: e.name?.trim() || null, runtime: e.runtime || null })),
  };

  const response = jsonSuccess(body, { maxAge: 86400, staleWhileRevalidate: 604800 });
  response.headers.set("Cache-Control", "public, max-age=43200, s-maxage=86400, stale-while-revalidate=604800");
  return response;
}
