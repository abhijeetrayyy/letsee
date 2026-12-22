"use client";

import { useMemo, useSyncExternalStore } from "react";
import useSWR from "swr";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { useToday } from "@/hooks/useToday";
import { swrFetcher } from "@/utils/swrFetcher";
import type { SeriesRuntimeResponse } from "@/app/api/series-runtime/route";
import {
  basedOnGlance,
  filmLengthGlance,
  languageGlance,
  moneyGlance,
  ratingGlance,
  seriesSizeGlance,
  seriesStatusGlance,
  seriesTimeGlance,
  type Glance,
  type SeasonRuntime,
} from "@/utils/title/glance";
import { fitTonight } from "@components/detail/FitsTonight";

/**
 * The short of it (Main board): a row of facts between two hairlines, no box
 * around them — how long, where it's from, what it made — each a small label,
 * the answer, and one plain line under it (rules in `utils/title/glance.ts`).
 * On a series the same row opens Details.
 */

type Keyword = { id: number; name: string };

export function FactRow({ items }: { items: Glance[] }) {
  if (items.length === 0) return null;
  return (
    <dl className={`grid grid-cols-2 border-t border-line-strong ${items.length >= 5 ? "lg:grid-cols-5" : items.length === 3 ? "lg:grid-cols-3" : items.length === 4 ? "lg:grid-cols-4" : ""}`}>
      {items.map((g) => (
        <div key={g.key} className="min-w-0 border-b border-line py-3.5 pr-4 max-lg:last:odd:col-span-2">
          <dt className="font-mono text-xs uppercase tracking-wider text-ink-500">{g.label}</dt>
          <dd className="mt-1 text-lg font-medium leading-snug text-ink-0 tabular-nums">
            {g.loading ? <span className="inline-block h-5 w-20 rounded bg-hover align-middle" role="status" aria-label="Working it out" /> : g.lead}
            {g.unit && <span className="text-sm font-normal text-ink-500">{g.unit}</span>}
          </dd>
          {g.note && <dd className="mt-0.5 text-sm leading-snug text-ink-500">{g.note}</dd>}
        </div>
      ))}
    </dl>
  );
}

/* The reader's clock, to the minute, without an effect: null on the server and
   in the first client render, so the two agree; then it ticks. */
const subscribeMinute = (tick: () => void) => {
  const id = window.setInterval(tick, 15_000);
  return () => window.clearInterval(id);
};
const minuteNow = () => Math.floor(Date.now() / 60_000);
const noMinute = () => null;

/** "Start by 9:13 pm, done by midnight", on the reader's own clock; null before mount, or when it's too late for tonight. */
export function useStartBy(runtime: number | null | undefined): string | null {
  const minute = useSyncExternalStore(subscribeMinute, minuteNow, noMinute);
  if (minute === null || !runtime || runtime <= 0) return null;
  const { fits, latestStart } = fitTonight(runtime, new Date(minute * 60_000));
  return fits ? latestStart.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }).toLowerCase() : null;
}

type Movie = {
  id: number;
  status?: string | null;
  runtime?: number | null;
  vote_average?: number | null;
  vote_count?: number | null;
  budget?: number | null;
  revenue?: number | null;
  original_language?: string | null;
  spoken_languages?: { iso_639_1?: string; english_name?: string }[];
};

/** The hero carries the score and the watch order has its own section, so this keeps to four. */
const FILM_FACTS = 4;

export function FilmGlance({ movie, keywords = [], countryNames = [], className = "" }: { movie: Movie; keywords?: Keyword[]; countryNames?: string[]; className?: string }) {
  const released = !movie.status || movie.status === "Released";
  const startBy = useStartBy(released ? movie.runtime : null);
  const length = filmLengthGlance(movie.runtime);
  const items = [
    length && { ...length, note: startBy ? `Start by ${startBy}, done by midnight` : null },
    languageGlance(movie.original_language, movie.spoken_languages, countryNames),
    basedOnGlance(keywords),
    moneyGlance(movie.budget, movie.revenue),
    ratingGlance(movie.vote_average, movie.vote_count),
  ]
    .filter((g): g is Glance => !!g)
    .slice(0, FILM_FACTS);
  if (items.length === 0) return null;

  return (
    <section aria-labelledby="short-h" className={className}>
      <h2 id="short-h" className="mb-4 font-display text-2xl text-ink-0">
        The short of it
      </h2>
      <FactRow items={items} />
    </section>
  );
}

type EpisodeStub = { season_number?: number | null; episode_number?: number | null; name?: string | null; air_date?: string | null };

type Show = {
  id: number;
  status?: string | null;
  in_production?: boolean | null;
  number_of_seasons?: number | null;
  number_of_episodes?: number | null;
  vote_average?: number | null;
  vote_count?: number | null;
  original_language?: string | null;
  spoken_languages?: { iso_639_1?: string; english_name?: string }[];
  networks?: { name?: string }[];
  next_episode_to_air?: EpisodeStub | null;
  last_episode_to_air?: EpisodeStub | null;
};

export function SeriesGlance({
  show,
  keywords = [],
  countryNames = [],
}: {
  show: Show;
  keywords?: Keyword[];
  countryNames?: string[];
}) {
  /**
   * How long it runs, summed over every season: asked for here rather than in
   * the page build, which waited on a TMDB call per season. Only for a show
   * the sum is made for (something aired, at most thirty seasons — see
   * seriesRuntime); its tile holds its place until the answer comes.
   */
  const seasonCount = show.number_of_seasons ?? 0;
  const sums = !!show.last_episode_to_air && seasonCount > 0 && seasonCount <= 30;
  const { data: rt } = useSWR<SeriesRuntimeResponse>(sums ? `/api/series-runtime?id=${show.id}` : null, swrFetcher, { revalidateOnFocus: false });
  const runtimes: SeasonRuntime[] | null = rt?.runtimes ?? null;
  const today = useToday();
  const { user, status } = useAuth();
  const me = status === "ok" ? (user?.id ?? null) : null;
  // The same entry as the action bar and the progress ribbon: one request.
  const { data } = useSWR<{ episodes?: { season_number: number; episode_number: number }[] }>(
    me ? `/api/watched-episodes?showId=${show.id}` : null,
    swrFetcher,
  );
  const watched = useMemo(
    () => (data ? new Set((data.episodes ?? []).map((r) => `${r.season_number}:${r.episode_number}`)) : null),
    [data],
  );

  const items = [
    seriesStatusGlance({
      status: show.status,
      inProduction: show.in_production,
      next: show.next_episode_to_air,
      last: show.last_episode_to_air,
      network: show.networks?.[0]?.name ?? null,
      seasons: show.number_of_seasons,
      today,
    }),
    ratingGlance(show.vote_average, show.vote_count),
    seriesSizeGlance(show.number_of_seasons, show.number_of_episodes, runtimes),
    sums && !rt ? { key: "time", label: "To watch it all", lead: "", loading: true } : seriesTimeGlance(runtimes, watched),
    languageGlance(show.original_language, show.spoken_languages, countryNames),
    basedOnGlance(keywords),
  ].filter((g): g is Glance => g != null);

  return <FactRow items={items.slice(0, 5)} />;
}
