import { NextRequest } from "next/server";
import { serverFetchJson } from "@/utils/serverFetch";
import { jsonError, jsonSuccess } from "@/utils/apiResponse";
import { tmdbConfigured } from "@/utils/tmdbClient";
import { guard } from "@/lib/limits/guard";
import { buildCredits, type RawCast, type RawCrew } from "@/utils/person/model";
import { definingWork } from "@/utils/person/rank";
import { collaborators } from "@/utils/person/collaborators";
import type { TitleGraph } from "@/utils/person/fetch";

/**
 * GET /api/often-with?id= — the people whose names keep turning up in one
 * person's credits (Person board, "Often with").
 *
 * TMDB has no "related people", so it's counted: their best-known films'
 * credits, and who appears on two or more of them. That's one call for the
 * person and one per film (fourteen at most, eight at a time through the
 * throttle) — so it's computed once per person and the CDN keeps the small
 * answer for a week, shared by everyone who opens the page. Every fetch is
 * no-store: TMDB's payloads are never written to Next's data cache.
 *
 * Asked for by the page in the browser when the section nears the screen,
 * so the person page itself no longer waits on (or pays for) the fan-out.
 */
export type OftenWithPerson = {
  id: number;
  name: string;
  profilePath: string | null;
  /** How many of the films looked at they share. */
  count: number;
  /** "cast", or the crew job they did most: "Director", "Original Music Composer"… */
  job: string | null;
  /** The shared films, most popular first: what "you've seen two of them" is counted from. */
  titles: { id: number; type: "movie" | "tv"; title: string }[];
};
export type OftenWithResponse = { looked: number; onScreen: OftenWithPerson[]; behind: OftenWithPerson[] };

type Person = { known_for_department?: string; combined_credits?: { cast?: RawCast[]; crew?: RawCrew[] } };
type Credits = {
  cast?: { id: number; name: string; profile_path?: string | null; order?: number }[];
  crew?: { id: number; name: string; profile_path?: string | null; job?: string }[];
};

const SEEDS = 14;
/** The jobs worth counting as a collaboration (utils/person/fetch). Unrestricted, every gaffer wins. */
const CREW_JOBS = new Set([
  "Director", "Screenplay", "Writer", "Story", "Producer",
  "Director of Photography", "Editor", "Original Music Composer", "Production Design",
]);

export async function GET(request: NextRequest) {
  const limited = await guard("tmdb", request);
  if (limited) return limited;
  if (!tmdbConfigured()) return jsonError("TMDB_READ_TOKEN is missing on the server.", 500);

  const id = new URL(request.url).searchParams.get("id");
  if (!id || !/^\d+$/.test(id)) return jsonError("Missing or invalid person id.", 400);
  const personId = Number(id);

  let person: Person;
  try {
    person = await serverFetchJson<Person>(`https://api.themoviedb.org/3/person/${id}?append_to_response=combined_credits`, { timeoutMs: 8000 });
  } catch (err) {
    return jsonError((err as Error).message ?? "Couldn't load that person.", 502);
  }

  const credits = buildCredits(person.combined_credits?.cast ?? [], person.combined_credits?.crew ?? []);
  // Scripted work only: talk shows and award broadcasts are a seating chart, not a collaboration.
  const seeds = definingWork(credits, person.known_for_department ?? undefined, SEEDS).filter((c) => c.bucket === "performance");

  const graphs = (
    await Promise.all(
      seeds.map(async (c): Promise<TitleGraph | null> => {
        try {
          // NEVER aggregate_credits on a series: every guest star in every season.
          const t = await serverFetchJson<Credits>(`https://api.themoviedb.org/3/${c.mediaType}/${c.id}/credits`, { timeoutMs: 4000, retries: 0 });
          return {
            id: c.id,
            mediaType: c.mediaType,
            cast: (t.cast ?? []).slice(0, 15).map((p) => ({ id: p.id, name: p.name, profile_path: p.profile_path ?? null, order: p.order ?? 99 })),
            crew: (t.crew ?? [])
              .filter((p) => p.job && CREW_JOBS.has(p.job))
              .map((p) => ({ id: p.id, name: p.name, profile_path: p.profile_path ?? null, job: p.job as string })),
            video: null,
          };
        } catch {
          return null;
        }
      }),
    )
  ).filter((g): g is TitleGraph => !!g);

  // The title travels inside the name the counter keeps, so each person's
  // shared films come back as ids, not only as words.
  const seedOf = new Map(seeds.map((s) => [`${s.mediaType}:${s.id}`, s]));
  const tag = (g: TitleGraph) => `${g.mediaType}:${g.id}`;
  const { onScreen, behind } = collaborators(graphs, personId, tag);
  const shape = (list: typeof onScreen): OftenWithPerson[] =>
    list.slice(0, 8).map((c) => ({
      id: c.id,
      name: c.name,
      profilePath: c.profilePath,
      count: c.count,
      job: c.role === "cast" ? "cast" : c.job ?? null,
      titles: c.titles
        .map((k) => seedOf.get(k))
        .filter((s): s is NonNullable<typeof s> => !!s)
        .map((s) => ({ id: s.id, type: s.mediaType, title: s.title })),
    }));

  const body: OftenWithResponse = { looked: graphs.length, onScreen: shape(onScreen), behind: shape(behind) };
  // Only a complete answer is kept for a week. If TMDB dropped even one film,
  // people are missing: a short entry, so a later reader tries again.
  return jsonSuccess(body, graphs.length === seeds.length ? { maxAge: 604800, staleWhileRevalidate: 1209600 } : { maxAge: 600 });
}
