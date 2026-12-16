import { NextRequest } from "next/server";
import { serverFetchJson } from "@/utils/serverFetch";
import { jsonError, jsonSuccess } from "@/utils/apiResponse";
import { tmdbConfigured } from "@/utils/tmdbClient";
import { guard } from "@/lib/limits/guard";

/**
 * GET /api/in-cinemas?region=IN — what's showing in cinemas in one country
 * (Find's "In cinemas now", Home's "Something new to watch"): TMDB's now
 * playing for that region.
 *
 * The same for everyone in a country, so it is one CDN entry per region,
 * refreshed every six hours: TMDB hears from this route about India four
 * times a day, whoever asks. Fetched with no-store; only the trimmed list is
 * cached, at the edge.
 */
/** `releaseDate` is the region's date (TMDB dates now_playing by the region asked for): a film can be listed a few days before it opens. */
export type CinemaFilm = { id: number; title: string; posterPath: string | null; backdropPath: string | null; language: string | null; overview: string | null; releaseDate?: string | null };
export type InCinemasResponse = { region: string; films: CinemaFilm[] };

type NowPlaying = {
  results?: {
    id?: number;
    title?: string;
    poster_path?: string | null;
    backdrop_path?: string | null;
    original_language?: string;
    overview?: string;
    popularity?: number;
    adult?: boolean;
    release_date?: string;
  }[];
};

export async function GET(request: NextRequest) {
  const limited = await guard("tmdb", request);
  if (limited) return limited;
  if (!tmdbConfigured()) return jsonError("TMDB_READ_TOKEN is missing on the server.", 500);

  const region = (new URL(request.url).searchParams.get("region") ?? "").toUpperCase();
  if (!/^[A-Z]{2}$/.test(region)) return jsonError("Missing or invalid region.", 400);

  let data: NowPlaying;
  try {
    data = await serverFetchJson<NowPlaying>(`https://api.themoviedb.org/3/movie/now_playing?region=${region}&language=en-US&page=1`, { timeoutMs: 8000 });
  } catch (err) {
    return jsonError((err as Error).message ?? "Couldn't load what's in cinemas.", 502);
  }

  const films: CinemaFilm[] = (data.results ?? [])
    .filter((r) => typeof r.id === "number" && r.title && r.poster_path && !r.adult)
    .sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0))
    .slice(0, 16)
    .map((r) => ({
      id: r.id as number,
      title: r.title as string,
      posterPath: r.poster_path ?? null,
      backdropPath: r.backdrop_path ?? null,
      language: r.original_language ?? null,
      overview: r.overview ? r.overview.slice(0, 240) : null,
      releaseDate: r.release_date ? r.release_date.slice(0, 10) : null,
    }));

  const body: InCinemasResponse = { region, films };
  return jsonSuccess(body, { maxAge: 21600, staleWhileRevalidate: 86400 });
}
