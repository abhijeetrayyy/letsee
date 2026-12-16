import useSWR from "swr";
import { MONTHS } from "@/lib/play/puzzles/months";
import type { PuzzleMonth } from "@/lib/play/types";

/**
 * Today's puzzles, from the static month written by scripts/puzzles/build.ts.
 *
 * Each month is its own chunk under `/_next/static`: served by the CDN,
 * cached for good, and outside the proxy's matcher, so opening a game costs
 * no function or middleware invocation and no TMDB call. A day the files
 * don't reach reads as no puzzle, and the games say so.
 */
export async function loadMonth(month: string): Promise<PuzzleMonth | null> {
  const load = MONTHS[month];
  return load ? load() : null;
}

export function usePuzzleDay(day: string | null, enabled = true) {
  const month = day && enabled ? day.slice(0, 7) : null;
  const { data, error, isLoading } = useSWR(month ? ["play-puzzles", month] : null, ([, m]: [string, string]) => loadMonth(m), {
    revalidateOnFocus: false,
    revalidateIfStale: false,
    revalidateOnReconnect: false,
  });
  return {
    loading: !!month && isLoading,
    failed: !!error,
    frame: data?.frames.find((f) => f.date === day) ?? null,
    chain: data?.chains.find((c) => c.date === day) ?? null,
    pool: data?.pool ?? [],
  };
}
