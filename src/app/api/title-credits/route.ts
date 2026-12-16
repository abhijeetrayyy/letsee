import { NextRequest } from "next/server";
import { jsonSuccess, jsonError } from "@/utils/apiResponse";
import { fetchTmdb, tmdbConfigured } from "@/utils/tmdbClient";
import { guard } from "@/lib/limits/guard";
import { seriesCast, type AggregateCastEntry } from "@/utils/title/tvCast";
import { seriesCrew, type AggregateCrewEntry } from "@/utils/title/tvCrew";

/**
 * GET /api/title-credits?type=movie|tv&id= — the full cast and crew, for the
 * cast sheet over a title page (components/detail/CastSheet). It replaces the
 * `/cast` pages: the title page's own HTML carries only the faces it shows,
 * and the rest arrives here when someone opens the sheet.
 *
 * Nothing about you in it, so it's cached at the CDN and shared by everyone;
 * the TMDB payload itself is fetched uncached (never the Next data cache) and
 * trimmed to the five fields a row prints.
 */
export type CreditCast = { id: number; name: string; character: string | null; profile_path: string | null; episodes?: number };
export type CreditCrew = { id: number; name: string; job: string | null; department: string | null; profile_path: string | null };
export type TitleCreditsResponse = { cast: CreditCast[]; crew: CreditCrew[] };

const MAX = 400;

type MovieCredits = {
  cast?: { id?: number; name?: string; character?: string; profile_path?: string | null }[];
  crew?: { id?: number; name?: string; job?: string; department?: string; profile_path?: string | null }[];
};

export async function GET(request: NextRequest) {
  const limited = await guard("tmdb", request);
  if (limited) return limited;
  if (!tmdbConfigured()) return jsonError("TMDB_READ_TOKEN is missing on the server.", 500);

  const params = new URL(request.url).searchParams;
  const type = params.get("type");
  const id = params.get("id");
  if ((type !== "movie" && type !== "tv") || !id || !/^\d+$/.test(id)) return jsonError("Missing or invalid title.", 400);

  const url = type === "movie" ? `https://api.themoviedb.org/3/movie/${id}/credits` : `https://api.themoviedb.org/3/tv/${id}/aggregate_credits?language=en-US`;
  const res = await fetchTmdb(url, { cache: "no-store" }).catch(() => null);
  if (!res?.ok) return jsonError("Couldn't load the credits.", res?.status === 404 ? 404 : 502);
  const raw = (await res.json().catch(() => null)) as (MovieCredits & { cast?: AggregateCastEntry[]; crew?: AggregateCrewEntry[] }) | null;
  if (!raw) return jsonError("Couldn't load the credits.", 502);

  let body: TitleCreditsResponse;
  if (type === "movie") {
    body = {
      cast: (raw.cast ?? [])
        .filter((c) => c.id && c.name)
        .slice(0, MAX)
        .map((c) => ({ id: c.id!, name: c.name!, character: c.character?.trim() || null, profile_path: c.profile_path ?? null })),
      crew: (raw.crew ?? [])
        .filter((c) => c.id && c.name)
        .slice(0, MAX)
        .map((c) => ({ id: c.id!, name: c.name!, job: c.job ?? null, department: c.department ?? null, profile_path: c.profile_path ?? null })),
    };
  } else {
    body = {
      cast: seriesCast(raw as { cast?: AggregateCastEntry[] }, undefined, MAX).map((c) => ({
        id: c.id,
        name: c.name,
        character: c.character?.trim() || null,
        profile_path: c.profile_path ?? null,
        episodes: c.episodeCount,
      })),
      crew: seriesCrew(raw as { crew?: AggregateCrewEntry[] }, undefined, 40)
        .slice(0, MAX)
        .map((c) => ({ id: c.id, name: c.name, job: c.job ?? null, department: c.department ?? null, profile_path: c.profile_path ?? null })),
    };
  }
  return jsonSuccess(body, { maxAge: 86400, staleWhileRevalidate: 604800 });
}
