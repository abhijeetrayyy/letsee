"use client";

import useSWR from "swr";
import Link from "@components/ui/AppLink";
import { swrFetcher } from "@/utils/swrFetcher";
import { episodePath } from "@/utils/urls";
import { useToday } from "@/hooks/useToday";
import { epKey, progressOf, returnLabel, type Ep, type SeasonInfo } from "@/lib/logging/episodes";
import { paceOf } from "@/utils/title/pace";
import type { MapSeason } from "@/utils/title/seasonMap";
import type { SpoilerLevel } from "@/utils/title/spoilers";
import type { SeasonEpisode } from "./SeriesEpisodes";
import { hoursPhrase } from "@components/detail/titleWords";

const shortDate = (iso: string | null) => {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
};

/** Past this many episodes a square each is a smear, so the strip becomes one bar. */
const MAX_CELLS = 72;

/**
 * Up next for you (Series and SeriesPhone boards), over the still at the right
 * of the hero: the episode you're about to watch — its picture, code, length
 * and title, never its synopsis — how far through you are, and how much is
 * left. Not started, it's the first episode; caught up, it says so and when
 * the next one comes, if TMDB knows. On a phone it's one row above the green
 * button.
 */
export default function UpNextCard({
  showId,
  showName,
  backdropPath,
  seasons,
  lastAired,
  comingUp,
  status,
  next,
  watched,
  lastWatchedAt,
  levelOf,
  map,
  ready,
  signedIn,
}: {
  showId: string;
  showName: string;
  /** Stands in when the episode has no still, or the shield keeps it. */
  backdropPath: string | null;
  seasons: SeasonInfo[];
  lastAired: Ep | null;
  /** TMDB's next episode to air, for someone who's caught up. */
  comingUp: { s: number; e: number; airDate: string } | null;
  status: string | null;
  next: Ep | null;
  watched: Set<string>;
  lastWatchedAt: string | null;
  levelOf: (s: number, e: number) => SpoilerLevel;
  map: MapSeason[] | null;
  ready: boolean;
  signedIn: boolean;
}) {
  const today = useToday();
  const { data, error } = useSWR<{ episodes?: SeasonEpisode[] }>(next ? `/api/tv-season-episodes?showId=${encodeURIComponent(showId)}&season=${next.s}` : null, swrFetcher, {
    revalidateOnFocus: false,
  });
  // Holds its own shape until your place is known.
  if (!ready) return <div aria-hidden className="h-29 rounded-card bg-raised ring-1 ring-inset ring-line-strong lg:h-85" />;

  const progress = progressOf(seasons, watched, lastAired);
  if (progress.aired === 0) return null;
  const started = signedIn && progress.seen > 0;
  const PANEL = "overflow-hidden rounded-card bg-raised ring-1 ring-inset ring-line-strong lg:bg-page/85";

  if (!next) {
    const iso = today ? `${today.y}-${String(today.m).padStart(2, "0")}-${String(today.d).padStart(2, "0")}` : null;
    const back = iso ? returnLabel({ next: comingUp, status }, iso) : null;
    return (
      <section aria-labelledby="up-next-h" className={`${PANEL} p-4`}>
        <h2 id="up-next-h" className="font-sans text-lg font-semibold text-ink-0">
          You&apos;ve seen everything that&apos;s out
        </h2>
        <Strip seasons={seasons} lastAired={lastAired} watched={watched} next={null} progress={progress} className="mt-3" />
        <p className="mt-2.5 text-sm text-ink-400">
          {[`${progress.seen} of ${progress.aired} seen`, shortDate(lastWatchedAt) ? `last watched ${shortDate(lastWatchedAt)}` : null, back].filter(Boolean).join(" · ")}
        </p>
      </section>
    );
  }

  const ep = data?.episodes?.find((e) => e.episode_number === next.e);
  const hidden = levelOf(next.s, next.e) === "hidden";
  const code = `S${next.s} E${next.e}`;
  const title = hidden ? "Title hidden" : ep?.name?.trim() || `Season ${next.s}, episode ${next.e}`;
  const still = !hidden && ep?.still_path ? ep.still_path : data || error ? backdropPath : null;
  const length = ep?.runtime ? `${ep.runtime}m` : null;
  // Only the minutes are read, and those don't depend on the day.
  const left = map ? hoursPhrase(paceOf(map, watched, lastAired, next, new Date(0)).minutes) : null;
  const line = started
    ? [`${progress.seen} of ${progress.aired} seen`, left ? `${left} to go` : null]
    : [`${progress.aired} episode${progress.aired === 1 ? "" : "s"} out`, left];
  const since = started && shortDate(lastWatchedAt) ? `last watched ${shortDate(lastWatchedAt)}` : null;
  const flag = started ? "Up next for you" : "Start here";

  return (
    <section aria-labelledby="up-next-h" className={PANEL}>
      <div className="flex gap-3 p-3 pb-0 lg:block lg:p-0">
        <div className="relative w-30 shrink-0 lg:w-auto">
          <div className="aspect-video overflow-hidden rounded-media bg-hover lg:rounded-none">
            {still && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={`https://image.tmdb.org/t/p/w780${still}`} srcSet={`https://image.tmdb.org/t/p/w300${still} 300w, https://image.tmdb.org/t/p/w780${still} 780w`} sizes="(min-width: 64rem) 360px, 120px" alt="" decoding="async" className="h-full w-full object-cover" />
            )}
          </div>
          <span className="absolute left-3 top-3 hidden h-6.5 items-center rounded-full bg-action px-2.5 text-xs font-semibold text-on-action lg:inline-flex">{flag}</span>
        </div>
        <div className="min-w-0 lg:px-4 lg:pt-4">
          <p className="font-mono text-xs text-accent lg:text-ink-500">
            <span className="uppercase tracking-wide lg:hidden">
              {started ? "Up next" : "Start here"} · {code}
              {length && ` · ${length}`}
            </span>
            <span className="hidden lg:inline">
              {code}
              {length && ` · ${length}`}
            </span>
          </p>
          <h2 id="up-next-h" className="mt-0.5 font-sans text-lg font-semibold leading-snug text-ink-0">
            <Link href={episodePath(showId, next.s, next.e, showName)} className={`line-clamp-2 underline-offset-4 hover:underline ${hidden ? "italic" : ""}`}>
              {title}
            </Link>
          </h2>
          <p className="mt-0.5 text-xs text-ink-500 lg:hidden">{line.filter(Boolean).join(" · ").replace("about ", "")}</p>
        </div>
      </div>
      <div className="p-3 lg:px-4 lg:pb-4 lg:pt-2.5">
        <Strip seasons={seasons} lastAired={lastAired} watched={watched} next={next} progress={progress} />
        <p className="mt-2.5 hidden text-sm text-ink-400 lg:block">{[...line, since].filter(Boolean).join(" · ")}</p>
      </div>
    </section>
  );
}

/** A square per aired episode: green for seen, white for the next, dark for the rest. */
function Strip({
  seasons,
  lastAired,
  watched,
  next,
  progress,
  className = "",
}: {
  seasons: SeasonInfo[];
  lastAired: Ep | null;
  watched: Set<string>;
  next: Ep | null;
  progress: { seen: number; aired: number };
  className?: string;
}) {
  if (progress.aired > MAX_CELLS) {
    return (
      <div aria-hidden className={`h-1.5 overflow-hidden rounded-full bg-active ${className}`}>
        <div className="h-full bg-accent" style={{ width: `${(progress.seen / progress.aired) * 100}%` }} />
      </div>
    );
  }
  const last = lastAired && lastAired.s > 0 ? lastAired : null;
  const eps = [...seasons]
    .filter((s) => s.season_number > 0)
    .sort((a, b) => a.season_number - b.season_number)
    .flatMap((s) => Array.from({ length: s.episode_count }, (_, i) => ({ s: s.season_number, e: i + 1 })))
    .filter((ep) => !last || ep.s < last.s || (ep.s === last.s && ep.e <= last.e));
  return (
    <div aria-hidden className={`flex gap-0.5 ${className}`}>
      {eps.map((ep) => (
        <span
          key={epKey(ep.s, ep.e)}
          className={`h-1.5 min-w-0 flex-1 first:rounded-l-sm last:rounded-r-sm ${watched.has(epKey(ep.s, ep.e)) ? "bg-accent" : next && next.s === ep.s && next.e === ep.e ? "bg-ink-0" : "bg-active"}`}
        />
      ))}
    </div>
  );
}
