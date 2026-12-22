"use client";

import { useState, type CSSProperties } from "react";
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
 * Five greens, pale to deep, lightest for the show's lowest-rated episodes
 * (tokens.css, the season map). They are the same in both palettes, so the ink
 * on them is fixed too: near-black on the first three, white on the last two.
 */
const BAND = [
  "bg-shade-1 text-on-action",
  "bg-shade-2 text-on-action",
  "bg-shade-3 text-on-action",
  "bg-shade-4 text-white",
  "bg-shade-5 text-white",
] as const;

/** Cells to a line: all of a season when it fits, otherwise even lines (13 → 7 and 6, not 12 and 1). */
const perLine = (n: number, cap: number) => (n <= cap ? Math.max(1, n) : Math.ceil(n / Math.ceil(n / cap)));

/** Past this many seasons the map opens on the ones around your place, with the rest a press away. */
const SEASONS = 8;
/** A season this long gets short cells, code only; its ratings stay in the cell's label. */
const LONG = 10;

/**
 * The season map (Series, SeriesPhone boards): a white card with every episode
 * as a cell, shaded by how TMDB viewers rated it, ticked where you've watched,
 * the next one outlined, a diamond on each finale. The data carries no titles,
 * so the map can't spoil; the rating number itself shows only on episodes the
 * shield has opened. A cell jumps the episode list to its season.
 */
export default function SeasonMap({
  showId,
  inView,
  levelOf,
  watched,
  next,
  activeSeason,
  onPick,
}: {
  showId: string;
  inView: boolean;
  levelOf: (s: number, e: number) => SpoilerLevel;
  watched: Set<string>;
  next: { s: number; e: number } | null;
  /** Accepted from the page: which ratings show is `levelOf`'s answer. */
  shield?: boolean;
  activeSeason: number | null;
  onPick: (season: number) => void;
}) {
  const { seasons, loaded } = useSeasonMap(showId, inView);
  const [all, setAll] = useState(false);

  if (!inView || !loaded) {
    return <div aria-hidden className="h-88 rounded-card bg-raised ring-1 ring-inset ring-line" />;
  }
  if (!seasons?.length) return null;

  const { band, min, max } = ratingBands(seasons);
  const allRuntimes = seasons.flatMap((s) => s.eps.map((e) => e[2])).filter((m): m is number => m !== null);
  const typical = allRuntimes.length ? Math.round(allRuntimes.reduce((a, b) => a + b, 0) / allRuntimes.length) : null;

  // Around where you are, not around the season being browsed, so picking one doesn't move the rows.
  const at = next ? Math.max(0, seasons.findIndex((s) => s.s === next.s)) : 0;
  const first = Math.min(Math.max(0, at - 2), Math.max(0, seasons.length - SEASONS));
  const rows = all ? seasons : seasons.slice(first, first + SEASONS);

  // One width of cell for the whole show, so the seasons line up under each other.
  const longest = Math.max(...seasons.map((s) => s.eps.length));
  const long = longest > LONG;
  const wide = perLine(longest, long ? 12 : LONG);
  const columns = { "--cells": perLine(longest, 8), "--cells-wide": wide } as CSSProperties;

  return (
    <div className="rounded-card bg-raised p-3 ring-1 ring-inset ring-line sm:p-4">
      <div className="grid gap-1.25 sm:gap-1">
        {rows.map((row) => {
          const length = formatMinutes(minutesOf(row.eps, typical));
          const here = activeSeason === row.s;
          return (
            <div key={row.s} className={`flex items-start gap-1.5 rounded-control sm:gap-3 sm:px-1.5 sm:py-1 ${here ? "sm:bg-page" : ""}`}>
              <button
                type="button"
                onClick={() => onPick(row.s)}
                className={`flex h-11 w-7 shrink-0 flex-col justify-center rounded-control text-left sm:w-24 ${long ? "sm:h-10" : "sm:h-14.5"}`}
                aria-label={`Season ${row.s}${row.year ? `, ${row.year}` : ""}: open its episodes`}
              >
                <span className="text-xs font-semibold text-ink-0 sm:text-sm">
                  <span className="sm:hidden">S{row.s}</span>
                  <span className="hidden sm:inline">Season {row.s}</span>
                </span>
                {row.year && <span className="hidden font-mono text-xs tabular-nums text-ink-500 sm:block">{row.year}</span>}
              </button>
              <div style={columns} className="grid min-w-0 flex-1 grid-cols-[repeat(var(--cells),minmax(0,1fr))] gap-1.25 sm:grid-cols-[repeat(var(--cells-wide),minmax(0,1fr))] sm:gap-1.5">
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
                      className={`relative flex h-11 min-w-0 flex-col justify-end rounded-media p-1.25 text-left leading-none transition-opacity hover:opacity-85 sm:justify-between sm:rounded-control ${
                        long ? "sm:h-10 sm:px-2 sm:py-1.5" : "sm:h-14.5 sm:px-2.25 sm:py-2"
                      } ${b === null ? "bg-hover text-ink-500" : BAND[b]} ${isNext ? "ring-2 ring-action ring-offset-2 ring-offset-raised" : ""}`}
                    >
                      <span className="text-xs font-semibold leading-none tabular-nums">E{e}</span>
                      {!long && <span className="hidden font-mono text-xs leading-none tabular-nums sm:block">{showRating ? rating!.toFixed(1) : ""}</span>}
                      {seen && (
                        <span aria-hidden className={`absolute right-1 top-1 grid size-3 place-items-center rounded-full bg-on-action text-white ${long ? "" : "sm:right-1.5 sm:top-1.5 sm:size-4.5"}`}>
                          <Check className={`hidden size-2.5 stroke-3 ${long ? "" : "sm:block"}`} />
                        </span>
                      )}
                      {isNext && !seen && wide <= 8 && (
                        <span aria-hidden className="absolute right-1.5 top-1.5 hidden rounded-sm bg-action px-1 py-0.5 text-xs font-bold uppercase leading-none tracking-wide text-on-action sm:block">
                          Next
                        </span>
                      )}
                      {finale === 1 && <span aria-hidden className="absolute bottom-2.25 right-2 hidden size-1.75 rotate-45 bg-current sm:block" />}
                    </button>
                  );
                })}
              </div>
              {length && (
                <span className={`hidden w-20 shrink-0 items-center justify-end text-sm tabular-nums text-ink-400 sm:flex ${long ? "h-10" : "h-14.5"}`}>{length}</span>
              )}
            </div>
          );
        })}
      </div>
      {rows.length < seasons.length && (
        <button type="button" onClick={() => setAll(true)} className="mt-1 inline-flex min-h-11 items-center px-1.5 text-sm font-medium text-accent underline-offset-4 hover:underline">
          All {seasons.length} seasons
        </button>
      )}
      <div className="mt-2.5 hidden flex-wrap items-center gap-x-5 gap-y-2 border-t border-line px-1.5 pt-3 text-xs text-ink-400 sm:flex">
        {min !== null && max !== null && (
          <span className="flex items-center gap-1.5">
            Rated lower
            <span aria-hidden className="flex gap-0.5">
              {BAND.map((c, i) => (
                <span key={c} className={`h-3 w-4.5 rounded-sm ${c} ${i === 0 ? "ring-1 ring-inset ring-line-strong" : ""}`} />
              ))}
            </span>
            higher · {min.toFixed(1)} to {max.toFixed(1)}
          </span>
        )}
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="size-3.5 rounded-full bg-ink-0" />
          You&apos;ve seen it
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="size-1.75 rotate-45 bg-ink-0" />
          Season finale
        </span>
        <span className="ml-auto">Runtime per season on the right</span>
      </div>
    </div>
  );
}
