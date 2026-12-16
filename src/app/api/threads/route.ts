import { NextRequest } from "next/server";
import { serverFetchJson } from "@/utils/serverFetch";
import { jsonError, jsonSuccess } from "@/utils/apiResponse";
import { tmdbConfigured } from "@/utils/tmdbClient";
import { guard } from "@/lib/limits/guard";
import { threadByKey, type ThreadFilm, type ThreadResponse } from "@/lib/search/threads";

/**
 * GET /api/threads?key= — one mood thread's films (Find board, "What are you
 * in the mood for?"): TMDB's most-rated films with the thread's keyword.
 *
 * Nothing about you in it, so each thread is one CDN entry shared by
 * everyone, refreshed once a day: TMDB hears from this route about a thread
 * once a day, whoever asks. Fetched with no-store (serverFetchJson) — only
 * the trimmed list below is cached, at the edge, never TMDB's payload in
 * Next's data cache.
 */
type Discover = {
  results?: { id?: number; title?: string; poster_path?: string | null; release_date?: string; adult?: boolean }[];
};

export async function GET(request: NextRequest) {
  const limited = await guard("tmdb", request);
  if (limited) return limited;
  if (!tmdbConfigured()) return jsonError("TMDB_READ_TOKEN is missing on the server.", 500);

  const thread = threadByKey(new URL(request.url).searchParams.get("key"));
  if (!thread) return jsonError("Unknown thread.", 400);

  let data: Discover;
  try {
    data = await serverFetchJson<Discover>(
      `https://api.themoviedb.org/3/discover/movie?with_keywords=${thread.keyword}&sort_by=vote_count.desc&include_adult=false&language=en-US&page=1`,
      { timeoutMs: 8000 },
    );
  } catch (err) {
    return jsonError((err as Error).message ?? "Couldn't load that thread.", 502);
  }

  const films: ThreadFilm[] = (data.results ?? [])
    .filter((r) => typeof r.id === "number" && r.title && !r.adult)
    .slice(0, 12)
    .map((r) => ({ id: r.id as number, title: r.title as string, posterPath: r.poster_path ?? null, year: r.release_date ? r.release_date.slice(0, 4) : null }));

  const body: ThreadResponse = { key: thread.key, films };
  return jsonSuccess(body, { maxAge: 86400, staleWhileRevalidate: 604800 });
}
