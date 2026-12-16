"use client";

import useSWR from "swr";
import { Check } from "lucide-react";
import { swrFetcher } from "@/utils/swrFetcher";
import { formatMinutes, minutesOf, ratingBands, type SeasonMapResponse } from "@/utils/title/seasonMap";
import type { SpoilerLevel } from "@/utils/title/spoilers";

/** The map's data, shared by the map and "Where you are" (one request, edge-cached per show). */
export function useSeasonMap(showId: string, enabled: boolean) {
  const { data, error } = useSWR<SeasonMapResponse>(enabled ? `/api/season-map?id=${showId}` : null, swrFetcher, { revalidateOnFocus: false });
  return { seasons: data?.seasons ?? null, loaded: data !== undefined || !!error };
}

/**
 * Five steps of the action colour, lightest for the show's lowest-rated
 * episodes. Text flips to the on-action colour on the two darkest.
 */
const BAND = [
  "bg-action/10 text-ink-0",
  "bg-action/25 text-ink-0",
  "bg-action/45 text-ink-0",
  "bg-action/75 text-on-action",
  "bg-action text-on-action",
] as const;

/**
 * The season map (Series board): every episode as a square, shaded by how
 * TMDB viewers rated it, ticked where you've watched, the next one ringed.
 * The data carries no titles, so the map can't spoil; the rating number
 * itself shows only on episodes the shield has opened. A square jumps the
 * episode list to its season.
 */
export default function SeasonMap({
  showId,
  inView,
  levelOf,
  watched,
  next,
  shield,
  activeSeason,
  onPick,
}: {
  showId: string;
  inView: boolean;
  levelOf: (s: number, e: number) => SpoilerLevel;
  watched: Set<string>;
  next: { s: number; e: number } | null;
  shield: boolean;
  activeSeason: number | null;
  onPick: (season: number) => void;
}) {
  const { seasons, loaded } = useSeasonMap(showId, inView);

  if (!inView || !loaded) {
    return <div aria-hidden className="h-64 rounded-card bg-raised" />;
  }
  if (!seasons?.length) return null;

  const { band, min, max } = ratingBands(seasons);
  const allRuntimes = seasons.flatMap((s) => s.eps.map((e) => e[2])).filter((m): m is number => m !== null);
  const typical = allRuntimes.length ? Math.round(allRuntimes.reduce((a, b) => a + b, 0) / allRuntimes.length) : null;

  return (
    <div className="grid gap-4">
      <div className="grid gap-1.5">
        {seasons.map((row) => {
          const length = formatMinutes(minutesOf(row.eps, typical));
          const here = activeSeason === row.s;
          return (
            <div key={row.s} className={`flex items-start gap-2 rounded-control p-1.5 sm:gap-3 ${here ? "bg-raised-2" : ""}`}>
              <button
                type="button"
                onClick={() => onPick(row.s)}
                className="flex min-h-11 w-10 shrink-0 flex-col justify-center rounded-control text-left hover:text-ink-0 sm:w-24"
                aria-label={`Season ${row.s}${row.year ? `, ${row.year}` : ""}: open its episodes`}
              >
                <span className="text-sm font-medium text-ink-0">
                  <span className="sm:hidden">S{row.s}</span>
                  <span className="hidden sm:inline">Season {row.s}</span>
                </span>
                {row.year && <span className="hidden font-mono text-xs tabular-nums text-ink-500 sm:block">{row.year}</span>}
              </button>
              <div className="flex min-w-0 flex-1 flex-wrap gap-1">
                {row.eps.map(([e, rating, , finale]) => {
                  const level = levelOf(row.s, e);
                  const seen = watched.has(`${row.s}:${e}`);
                  const isNext = !!next && next.s === row.s && next.e === e;
                  const b = band(rating);
                  const showRating = level === "open" && rating !== null;
                  const tip = [
                    `Season ${row.s}, episode ${e}`,
                    showRating ? `rated ${rating!.toFixed(1)}` : null,
                    finale ? "season finale" : null,
                    seen ? "watched" : isNext ? "up next" : null,
                  ]
                    .filter(Boolean)
                    .join(", ");
                  return (
                    <button
                      key={e}
                      type="button"
                      onClick={() => onPick(row.s)}
                      title={tip}
                      aria-label={tip}
                      className={`relative flex size-11 shrink-0 flex-col items-center justify-center rounded-control text-xs transition-colors sm:h-12 sm:w-14 ${
                        b === null ? "bg-raised-2 text-ink-500" : BAND[b]
                      } ${isNext ? "ring-2 ring-ink-0 ring-offset-2 ring-offset-page" : ""}`}
                    >
                      <span className="font-mono tabular-nums leading-none">E{e}</span>
                      {showRating && <span className="mt-0.5 font-mono text-xs tabular-nums leading-none opacity-80">{rating!.toFixed(1)}</span>}
                      {seen && (
                        <span aria-hidden className="absolute -right-1 -top-1 flex size-4 items-center justify-center rounded-full bg-ink-0 text-page">
                          <Check className="size-3" />
                        </span>
                      )}
                      {finale === 1 && <span aria-hidden className="absolute inset-x-2 bottom-1 h-0.5 rounded-full bg-current opacity-70" />}
                    </button>
                  );
                })}
              </div>
              {length && <span className="hidden shrink-0 pt-3 font-mono text-xs tabular-nums text-ink-500 sm:block">{length}</span>}
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-ink-500">
        {min !== null && max !== null && (
          <span className="flex items-center gap-1.5">
            Rated lower
            <span aria-hidden className="flex gap-0.5">
              {BAND.map((c) => (
                <span key={c} className={`size-3 rounded-sm ${c}`} />
              ))}
            </span>
            higher · <span className="font-mono tabular-nums">{min.toFixed(1)} to {max.toFixed(1)}</span>
          </span>
        )}
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="flex size-4 items-center justify-center rounded-full bg-ink-0 text-page">
            <Check className="size-3" />
          </span>
          You&apos;ve seen it
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="h-0.5 w-3 rounded-full bg-ink-400" />
          Season finale
        </span>
        <span className="hidden sm:inline">Runtime per season on the right</span>
        {shield && <span>Ratings show on what you&apos;ve reached</span>}
      </div>
    </div>
  );
}
