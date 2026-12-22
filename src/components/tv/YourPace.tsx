"use client";

import useSWR from "swr";
import { swrFetcher } from "@/utils/swrFetcher";
import { useMounted } from "@/hooks/useMounted";
import { evenings, paceOf, sinceLine } from "@/utils/title/pace";
import { formatMinutes, type MapSeason } from "@/utils/title/seasonMap";
import type { Ep } from "@/lib/logging/episodes";
import type { SeasonEpisode } from "./SeriesEpisodes";

const dayMonth = (d: Date) => d.toLocaleDateString(undefined, { day: "numeric", month: "short" });

const PANEL = "rounded-card bg-raised p-5 ring-1 ring-inset ring-line";
const LINK = "min-h-11 text-left text-sm font-medium text-accent underline-offset-4 hover:text-accent-soft hover:underline";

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
  mapLoaded,
  watched,
  lastAired,
  place,
  next,
  lastWatchedAt,
  signedIn,
  onRecap,
  onPlace,
}: {
  showId: string;
  map: MapSeason[] | null;
  /** The map answered, or failed: without it there's no pace, but still your place. */
  mapLoaded: boolean;
  watched: Set<string>;
  lastAired: Ep | null;
  place: Ep | null;
  next: Ep | null;
  lastWatchedAt: string | null;
  signedIn: boolean;
  onRecap: (season: number) => void;
  /** Signed in: open the place picker (tv/PlaceSheet). */
  onPlace?: () => void;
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

  const placeWords = place ? `You're through S${place.s} E${place.e}. Change it` : "Already started? Say where you are";
  if (!map && mapLoaded && now) {
    if (!signedIn || !onPlace) return null;
    return (
      <section aria-labelledby="pace-h" className={PANEL}>
        <h3 id="pace-h" className="text-base font-semibold text-ink-0">
          Where you are
        </h3>
        <button type="button" onClick={onPlace} className={`${LINK} -mb-3 mt-1`}>
          {placeWords}
        </button>
      </section>
    );
  }
  if (!map || !now) return <div aria-hidden className="h-40 rounded-card bg-raised" />;
  const pace = paceOf(map, watched, lastAired, next, now);

  const rows = [
    pace.oneANight ? { key: "night", label: "One a night", value: `done ${dayMonth(pace.oneANight)}` } : null,
    pace.seasonAWeekend ? { key: "weekend", label: "A season a weekend", value: `done ${dayMonth(pace.seasonAWeekend)}` } : null,
    pace.restOfSeason ? { key: "rest", label: `Rest of season ${pace.restOfSeason.s}`, value: `${formatMinutes(pace.restOfSeason.minutes)}, ${evenings(pace.restOfSeason.minutes)}` } : null,
  ].filter((r): r is { key: string; label: string; value: string } => !!r);

  return (
    <div className="grid gap-4">
      <section aria-labelledby="pace-h" className={PANEL}>
        <h3 id="pace-h" className="text-base font-semibold text-ink-0">
          {signedIn && place ? "Where you are" : "How long it takes"}
        </h3>
        {pace.left === 0 ? (
          <p className="mt-2 text-sm text-ink-400">You&apos;re caught up on everything that&apos;s out.</p>
        ) : (
          <>
            <p className="mt-2 flex flex-wrap items-baseline gap-x-2.5">
              <span className="font-display text-5xl leading-none tabular-nums text-ink-0">{pace.left}</span>
              <span className="text-sm text-ink-400">
                episode{pace.left === 1 ? "" : "s"} {place ? "to go" : "out"}
                {pace.minutes > 0 ? `, about ${formatMinutes(pace.minutes)}` : ""}
              </span>
            </p>
            <dl className="mt-4 text-sm">
              {rows.map((r) => (
                <div key={r.key} className="flex justify-between gap-3 border-t border-line py-2.5 last:pb-0">
                  <dt className="text-ink-400">{r.label}</dt>
                  <dd className="text-right font-medium text-ink-0">{r.value}</dd>
                </div>
              ))}
            </dl>
          </>
        )}
        {signedIn && onPlace && (
          <button type="button" onClick={onPlace} className={`${LINK} -mb-3 mt-2`}>
            {placeWords}
          </button>
        )}
      </section>

      {since && place && recap && (
        <section aria-labelledby="recap-h" className={PANEL}>
          <h3 id="recap-h" className="text-base font-semibold text-ink-0">
            {since}
          </h3>
          <p className="mt-2 text-sm text-ink-400">
            Where you left off, from the end of S{place.s} E{place.e} and nothing past it:
          </p>
          <p className="mt-2 font-display text-lg leading-snug text-ink-300">{recap}</p>
          {place.e > 1 && (
            <button type="button" onClick={() => onRecap(place.s)} className={`${LINK} -mb-3 mt-1`}>
              Recaps of E1 to E{place.e}
            </button>
          )}
        </section>
      )}
    </div>
  );
}
