import { NextRequest } from "next/server";
import { serverFetchJson } from "@/utils/serverFetch";
import { jsonError, jsonSuccess } from "@/utils/apiResponse";
import { tmdbConfigured } from "@/utils/tmdbClient";
import { guard } from "@/lib/limits/guard";

/**
 * GET /api/on-air — series with an episode airing in the next seven days
 * (Find's and Home's "Back this week"): TMDB's "on the air", its first five
 * pages, which is the hundred most-watched of them.
 *
 * The same for everyone, so it is one CDN entry, refreshed every six hours.
 * The browser crosses it with the series you follow (your own marks, already
 * loaded), and only for those few asks `/api/show-next` which episode and
 * when — that route is edge-cached per show too. Nothing about you is sent.
 */
export type OnAirShow = { id: number; name: string; posterPath: string | null; backdropPath: string | null };
export type OnAirResponse = { shows: OnAirShow[] };

type Page = { results?: { id?: number; name?: string; poster_path?: string | null; backdrop_path?: string | null; adult?: boolean; vote_count?: number }[] };

const PAGES = 5;

export async function GET(request: NextRequest) {
  const limited = await guard("tmdb", request);
  if (limited) return limited;
  if (!tmdbConfigured()) return jsonError("TMDB_READ_TOKEN is missing on the server.", 500);

  // One batch: the TMDB throttle keeps it to eight at a time (utils/tmdbClient).
  const pages = await Promise.all(
    Array.from({ length: PAGES }, (_, i) =>
      serverFetchJson<Page>(`https://api.themoviedb.org/3/tv/on_the_air?language=en-US&page=${i + 1}`, { timeoutMs: 8000 }).catch(() => null),
    ),
  );
  if (pages.every((p) => !p)) return jsonError("Couldn't load what's on the air.", 502);

  const seen = new Set<number>();
  const found: (OnAirShow & { votes: number })[] = [];
  for (const page of pages) {
    for (const r of page?.results ?? []) {
      if (typeof r.id !== "number" || !r.name || r.adult || seen.has(r.id)) continue;
      seen.add(r.id);
      found.push({ id: r.id, name: r.name, posterPath: r.poster_path ?? null, backdropPath: r.backdrop_path ?? null, votes: r.vote_count ?? 0 });
    }
  }

  // TMDB orders these by today's traffic, which puts daily soaps first. The
  // shows most people have rated are the ones most people are waiting for.
  const shows: OnAirShow[] = found.sort((a, b) => b.votes - a.votes).map(({ votes: _votes, ...show }) => show);

  const body: OnAirResponse = { shows };
  return jsonSuccess(body, { maxAge: 21600, staleWhileRevalidate: 86400 });
}
