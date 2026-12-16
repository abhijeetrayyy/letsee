/**
 * The twelve for a Decide duel (board DecideSetup → DecideSwipe), built once
 * when someone presses Start, on the server because availability needs TMDB.
 * Never called per view: one POST per evening decided.
 *
 * Drawn from what the room already chose — everyone's Watch later, passes to
 * or from you, series someone here is on — kept only if it fits the length
 * and plays tonight in the region on a service someone in the room pays for
 * (free and with-ads count for everyone). Topped up from TMDB's discover,
 * already filtered by those services, when the lists run short.
 *
 * Reads go through the caller's own client, so RLS decides what of other
 * people's lists the deck can see: a private profile's Watch later never
 * reaches it, and only passes the caller is party to do. TMDB calls go
 * through the throttled client, uncached (`no-store`): nothing here is ever
 * written to Next's data cache.
 */
import type { createClient } from "@/utils/supabase/server";
import { fetchTmdbJson, tmdbConfigured } from "@/utils/tmdbClient";
import { GenreList } from "@/staticData/genreList";
import { MOODS } from "@/staticData/moodMapping";
import type { TonightConstraints, TonightParticipant } from "@/utils/tonight";
import type { DeckCard } from "@/lib/rooms/events";
import { DUEL_SIZE, rankCandidates, type Candidate } from "@/lib/rooms/duel";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

const TMDB = "https://api.themoviedb.org/3";
/** At most this many TMDB detail calls per deck, whatever the lists hold. */
const MAX_LOOKUPS = 24;
const WAVE = 8;

const GENRE_NAME = new Map<number, string>(GenreList.genres.map((g: { id: number; name: string }) => [g.id, g.name]));

type Detail = {
  title?: string;
  name?: string;
  poster_path?: string | null;
  release_date?: string;
  first_air_date?: string;
  runtime?: number | null;
  episode_run_time?: number[];
  genres?: { id: number; name: string }[];
  "watch/providers"?: { results?: Record<string, Partial<Record<"flatrate" | "free" | "ads", { provider_id: number; provider_name: string }[]>>> };
};

type Discovered = { id: number; title?: string; name?: string; poster_path?: string | null; genre_ids?: number[] };

/** Where it plays for this room: a service someone here holds, or free/with ads. Null when it doesn't. */
function serviceFor(detail: Detail, region: string, people: TonightParticipant[]): { ok: boolean; name: string | null } {
  const r = detail["watch/providers"]?.results?.[region];
  const anyServices = people.some((p) => p.providerIds.size > 0);
  const held = (r?.flatrate ?? []).filter((p) => !anyServices || people.some((x) => x.providerIds.has(p.provider_id)));
  if (held.length) {
    // The one most of the room has.
    const best = [...held].sort((a, b) => people.filter((x) => x.providerIds.has(b.provider_id)).length - people.filter((x) => x.providerIds.has(a.provider_id)).length)[0];
    return { ok: true, name: best.provider_name };
  }
  const open = [...(r?.free ?? []), ...(r?.ads ?? [])];
  if (open.length) return { ok: true, name: open[0].provider_name };
  return { ok: false, name: null };
}

async function lookup(c: Candidate, constraints: TonightConstraints, people: TonightParticipant[]): Promise<DeckCard | null> {
  let d: Detail;
  try {
    d = await fetchTmdbJson<Detail>(`${TMDB}/${c.type}/${c.id}?append_to_response=watch/providers`, { timeoutMs: 8000 });
  } catch {
    return null;
  }
  const runtime = c.type === "movie" ? d.runtime ?? null : d.episode_run_time?.[0] ?? null;
  if (constraints.maxRuntime && runtime && runtime > constraints.maxRuntime) return null;
  const where = serviceFor(d, constraints.region, people);
  if (!where.ok) return null;
  const date = d.release_date || d.first_air_date || "";
  return {
    id: c.id,
    type: c.type,
    name: d.title ?? d.name ?? c.name,
    poster: d.poster_path ?? c.poster,
    year: date ? date.slice(0, 4) : null,
    runtime,
    service: where.name,
    savedBy: c.savedBy,
    pass: c.pass,
  };
}

type StatusRow = { user_id: string; item_id: string; item_type: string; item_name: string | null; image_url: string | null; genres: string[] | null; item_adult: boolean | null; status: string };
type PassRow = { from_user_id: string; to_user_id: string; item_id: string; item_type: string; item_name: string | null; image_url: string | null };

export async function buildDeck(supabase: SupabaseClient, people: TonightParticipant[], constraints: TonightConstraints): Promise<DeckCard[]> {
  if (!people.length || !tmdbConfigured()) return [];
  const ids = people.map((p) => p.userId);
  const wantType = constraints.mediaType;

  const [statusRes, passRes] = await Promise.all([
    supabase
      .from("user_media_status")
      .select("user_id, item_id, item_type, item_name, image_url, genres, item_adult, status")
      .in("user_id", ids)
      .in("status", ["watchlist", "watching"])
      .limit(2000),
    supabase
      .from("title_recommendations")
      .select("from_user_id, to_user_id, item_id, item_type, item_name, image_url")
      .in("to_user_id", ids)
      .is("watched_at", null)
      .is("dismissed_at", null)
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  // Nobody here has seen it (or a rewatch was asked for), and nobody gave up on it.
  const fresh = (type: string, id: string) =>
    people.every((p) => {
      const s = p.statusByItem.get(`${type}:${id}`);
      return s !== "dropped" && (s !== "watched" || constraints.allowRewatch);
    });

  const pool = new Map<string, Candidate>();
  const add = (type: "movie" | "tv", id: string, name: string | null, poster: string | null, genres: string[]) => {
    const key = `${type}:${id}`;
    let c = pool.get(key);
    if (!c) {
      c = { id, type, name: name ?? "", poster, genres, savedBy: [], pass: null, watching: false };
      pool.set(key, c);
    }
    if (!c.name && name) c.name = name;
    return c;
  };

  for (const r of (statusRes.data ?? []) as StatusRow[]) {
    if (r.item_adult) continue;
    const type = r.item_type === "tv" ? "tv" : "movie";
    if (wantType !== "any" && type !== wantType) continue;
    // A series someone is on belongs in an episode night; a film someone is "watching" is just a plan.
    if (r.status === "watching" && type !== "tv") continue;
    const id = String(r.item_id);
    if (!fresh(type, id)) continue;
    const c = add(type, id, r.item_name, r.image_url, Array.isArray(r.genres) ? r.genres : []);
    if (r.status === "watchlist" && !c.savedBy.includes(r.user_id)) c.savedBy.push(r.user_id);
    if (r.status === "watching") c.watching = true;
  }
  for (const r of (passRes.data ?? []) as PassRow[]) {
    const type = r.item_type === "tv" ? "tv" : "movie";
    if (wantType !== "any" && type !== wantType) continue;
    const id = String(r.item_id);
    if (!fresh(type, id)) continue;
    const c = add(type, id, r.item_name, r.image_url, []);
    if (!c.pass) c.pass = { from: r.from_user_id, to: r.to_user_id };
  }

  const moodIds = new Set<number>();
  for (const m of constraints.moods) for (const g of MOODS[m]?.genres ?? []) moodIds.add(g);
  const moodNames = new Set([...moodIds].map((g) => GENRE_NAME.get(g)).filter((n): n is string => !!n));
  const ranked = rankCandidates([...pool.values()].filter((c) => c.name), moodNames);

  const deck: DeckCard[] = [];
  let looked = 0;
  for (let i = 0; i < ranked.length && deck.length < DUEL_SIZE && looked < MAX_LOOKUPS; i += WAVE) {
    const wave = ranked.slice(i, i + WAVE).slice(0, MAX_LOOKUPS - looked);
    looked += wave.length;
    for (const card of await Promise.all(wave.map((c) => lookup(c, constraints, people)))) if (card && deck.length < DUEL_SIZE) deck.push(card);
  }

  // Short: fill from discover, filtered on the room's services, runtime and mood.
  if (deck.length < DUEL_SIZE && looked < MAX_LOOKUPS) {
    const type = wantType === "tv" ? "tv" : "movie";
    const providers = new Set<number>();
    for (const p of people) for (const id of p.providerIds) providers.add(id);
    const q = new URLSearchParams({
      watch_region: constraints.region,
      sort_by: "popularity.desc",
      include_adult: "false",
      "vote_count.gte": "200",
      page: "1",
    });
    if (providers.size) {
      q.set("with_watch_providers", [...providers].join("|"));
      q.set("with_watch_monetization_types", "flatrate|free|ads");
    }
    if (constraints.maxRuntime && type === "movie") q.set("with_runtime.lte", String(constraints.maxRuntime));
    if (moodIds.size) q.set("with_genres", [...moodIds].join("|"));
    try {
      const found = await fetchTmdbJson<{ results?: Discovered[] }>(`${TMDB}/discover/${type}?${q.toString()}`, { timeoutMs: 8000 });
      const have = new Set(deck.map((c) => `${c.type}:${c.id}`));
      const extra: Candidate[] = (found.results ?? [])
        .map((r) => ({
          id: String(r.id),
          type: type as "movie" | "tv",
          name: r.title ?? r.name ?? "",
          poster: r.poster_path ?? null,
          genres: (r.genre_ids ?? []).map((g) => GENRE_NAME.get(g)).filter((n): n is string => !!n),
          savedBy: [],
          pass: null,
          watching: false,
        }))
        .filter((c) => c.name && !have.has(`${c.type}:${c.id}`) && !pool.has(`${c.type}:${c.id}`) && fresh(c.type, c.id));
      const room = Math.min(DUEL_SIZE - deck.length + 2, MAX_LOOKUPS - looked);
      for (const card of await Promise.all(extra.slice(0, room).map((c) => lookup(c, constraints, people)))) if (card && deck.length < DUEL_SIZE) deck.push(card);
    } catch {
      // Discover failing leaves a shorter deck, not an error.
    }
  }

  return deck;
}
