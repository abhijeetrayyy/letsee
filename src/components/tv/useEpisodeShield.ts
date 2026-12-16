"use client";

import { useCallback, useMemo } from "react";
import useSWR from "swr";
import { swrFetcher } from "@/utils/swrFetcher";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { epKey, nextEpisode, positionOf, type Ep, type SeasonInfo } from "@/lib/logging/episodes";
import { spoilerLevel, firstHiddenSeason, furthestOf, type SpoilerLevel } from "@/utils/title/spoilers";
import { useSpoilerShield } from "./useSpoilerShield";

type WatchedRow = { season_number: number; episode_number: number; watched_at?: string };

/**
 * The shield applied to one series: where you are in it, and what that lets
 * through for any episode. Shares `/api/watched-episodes?showId=` with every
 * other episode surface (SWR dedupes), so marking an episode anywhere opens
 * the next one everywhere.
 *
 * `ready` is false until both the shield and your place are known; until then
 * a surface shows the hidden form, never a flash of the spoiler.
 */
export function useEpisodeShield(showId: string, seasons: SeasonInfo[] | null, lastAired: Ep | null) {
  const shield = useSpoilerShield();
  const { user, ready: authReady } = useAuth();
  const me = user?.id ?? null;
  const { data, error } = useSWR<{ episodes?: WatchedRow[] }>(me ? `/api/watched-episodes?showId=${showId}` : null, swrFetcher);
  const rows = useMemo(() => data?.episodes ?? [], [data]);
  const watched = useMemo(() => new Set(rows.map((r) => epKey(r.season_number, r.episode_number))), [rows]);
  const place = useMemo(() => (seasons ? positionOf(seasons, watched, lastAired) : furthestOf(rows)), [seasons, watched, lastAired, rows]);
  // Signed out, or nothing marked: the first episode is the one you're about to watch.
  const next = useMemo(() => (seasons ? nextEpisode(seasons, watched, lastAired) : null), [seasons, watched, lastAired]);
  const progressKnown = authReady && (!me || data !== undefined || !!error);
  const ready = shield.ready && progressKnown;

  const levelOf = useCallback(
    (s: number, e: number): SpoilerLevel => {
      if (!ready) return shield.on || !shield.ready ? (next && next.s === s && next.e === e ? "next" : "hidden") : "open";
      return spoilerLevel({ s, e }, { shield: shield.on, watched, place, next });
    },
    [ready, shield.on, shield.ready, watched, place, next],
  );

  const lastWatchedAt = useMemo(() => rows.reduce<string | null>((best, r) => (r.watched_at && (!best || r.watched_at > best) ? r.watched_at : best), null), [rows]);

  const watchedAt = useCallback(
    (s: number, e: number) => rows.find((r) => r.season_number === s && r.episode_number === e)?.watched_at ?? null,
    [rows],
  );

  return {
    ready,
    shield: shield.on,
    overridden: shield.overridden,
    toggleShield: shield.toggleForVisit,
    signedIn: !!me,
    watched,
    place,
    next,
    levelOf,
    watchedAt,
    /** When you last marked an episode of this show. */
    lastWatchedAt,
    hiddenFromSeason: firstHiddenSeason(shield.on, place, next),
  };
}
