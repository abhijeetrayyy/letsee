"use client";

import useSWR from "swr";
import { swrFetcher } from "@/utils/swrFetcher";
import { useMounted } from "@/hooks/useMounted";
import { evenings, paceOf, sinceLine } from "@/utils/title/pace";
import { formatMinutes, type MapSeason } from "@/utils/title/seasonMap";
import type { Ep } from "@/lib/logging/episodes";
import type { SeasonEpisode } from "./SeriesEpisodes";

const dayMonth = (d: Date) => d.toLocaleDateString(undefined, { day: "numeric", month: "short" });

/**
 * Where you are, and the recap of only what you've seen (Series board, the
 * rail beside the season map). Your pace is computed here from the map and
 * your marks against this device's clock. The recap is the synopsis of the
 * last episode you marked — never anything past it — and only appears once
 * a week has gone by, when it helps.
 */
export default function YourPace({
  showId,
  map,
  watched,
  lastAired,
  place,
  next,
  lastWatchedAt,
  signedIn,
  onRecap,
}: {
  showId: string;
  map: MapSeason[] | null;
  watched: Set<string>;
  lastAired: Ep | null;
  place: Ep | null;
  next: Ep | null;
  lastWatchedAt: string | null;
  signedIn: boolean;
  onRecap: (season: number) => void;
}) {
  const mounted = useMounted();
  const now = mounted ? new Date() : null;
  const since = now && lastWatchedAt ? sinceLine(new Date(lastWatchedAt), now) : null;
  // Same SWR entry the episode list uses for that season, so usually free.
  const { data: placeSeason } = useSWR<{ episodes?: SeasonEpisode[] }>(
    since && place ? `/api/tv-season-episodes?showId=${encodeURIComponent(showId)}&season=${place.s}` : null,
    swrFetcher,
    { revalidateOnFocus: false },
  );
  const recap = place ? placeSeason?.episodes?.find((e) => e.episode_number === place.e)?.overview?.trim() : null;

  if (!map || !now) return <div aria-hidden className="h-40 rounded-card bg-raised" />;
  const pace = paceOf(map, watched, lastAired, next, now);

  return (
    <div className="grid gap-4">
      <section aria-labelledby="pace-h" className="rounded-card bg-raised p-5 ring-1 ring-inset ring-line">
        <h3 id="pace-h" className="text-base font-medium text-ink-0">
          {signedIn && place ? "Where you are" : "How long it takes"}
        </h3>
        {pace.left === 0 ? (
          <p className="mt-2 text-sm text-ink-400">You&apos;re caught up on everything that&apos;s out.</p>
        ) : (
          <>
            <p className="mt-2 flex items-baseline gap-2">
              <span className="font-display text-4xl tabular-nums text-ink-0">{pace.left}</span>
              <span className="text-sm text-ink-400">
                episode{pace.left === 1 ? "" : "s"} {place ? "to go" : "out"}
                {pace.minutes > 0 ? `, about ${formatMinutes(pace.minutes)}` : ""}
              </span>
            </p>
            <ul className="mt-3 grid gap-1.5 text-sm">
              {pace.oneANight && (
                <li className="flex justify-between gap-3">
                  <span className="text-ink-300">One a night</span>
                  <span className="text-ink-0">done {dayMonth(pace.oneANight)}</span>
                </li>
              )}
              {pace.seasonAWeekend && (
                <li className="flex justify-between gap-3">
                  <span className="text-ink-300">A season a weekend</span>
                  <span className="text-ink-0">done {dayMonth(pace.seasonAWeekend)}</span>
                </li>
              )}
              {pace.restOfSeason && (
                <li className="flex justify-between gap-3">
                  <span className="text-ink-300">Rest of season {pace.restOfSeason.s}</span>
                  <span className="text-ink-0">
                    {formatMinutes(pace.restOfSeason.minutes)}, {evenings(pace.restOfSeason.minutes)}
                  </span>
                </li>
              )}
            </ul>
          </>
        )}
      </section>

      {since && place && recap && (
        <section aria-labelledby="recap-h" className="rounded-card bg-raised p-5 ring-1 ring-inset ring-line">
          <h3 id="recap-h" className="text-base font-medium text-ink-0">
            {since}
          </h3>
          <p className="mt-1 text-sm text-ink-500">
            Where you left off, from the end of S{place.s} E{place.e} and nothing past it:
          </p>
          <p className="mt-2 text-sm leading-relaxed text-ink-300">{recap}</p>
          {place.e > 1 && (
            <button type="button" onClick={() => onRecap(place.s)} className="mt-3 text-sm font-medium text-ink-0 underline decoration-line-input underline-offset-4 hover:decoration-ink-0">
              Recaps of E1 to E{place.e}
            </button>
          )}
        </section>
      )}
    </div>
  );
}
