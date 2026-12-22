"use client";

import { ListChecks } from "lucide-react";
import useSWR from "swr";
import Sheet from "@components/ds/Sheet";
import SeriesPosition from "@components/ds/SeriesPosition";
import { swrFetcher } from "@/utils/swrFetcher";
import { epKey, type Ep, type SeasonInfo } from "@/lib/logging/episodes";

/**
 * Where you are in a series, set in one tap (ds/SeriesPosition). It used to
 * sit in the hero under the marks, two rows of numbers on every visit; the
 * hero now leads with the next episode, and this opens from ⋯ there and from
 * "Where you are" beside the season map, when the place is wrong.
 */
export default function PlaceSheet({
  open,
  onClose,
  showId,
  showName,
  seasons,
  lastAired,
  onEpisodes,
}: {
  open: boolean;
  onClose: () => void;
  showId: string;
  showName: string;
  seasons: SeasonInfo[];
  lastAired: Ep | null;
  /** The full tracker, for a season at a time or one odd episode. */
  onEpisodes: () => void;
}) {
  const { data, mutate } = useSWR<{ episodes?: { season_number: number; episode_number: number }[] }>(open ? `/api/watched-episodes?showId=${showId}` : null, swrFetcher);
  const watched = new Set((data?.episodes ?? []).map((r) => epKey(r.season_number, r.episode_number)));
  return (
    <Sheet open={open} onClose={onClose} title={showName} description="Tap the last episode you watched. Everything up to it is marked, and nothing after.">
      <div className="grid gap-5">
        {data ? <SeriesPosition showId={showId} seasons={seasons} lastAired={lastAired} watched={watched} onChanged={() => mutate()} /> : <div aria-hidden className="h-28 rounded-card bg-raised-2" />}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <button type="button" onClick={onEpisodes} className="btn-ghost -ml-4 min-h-11">
            <ListChecks className="size-4" aria-hidden />
            Mark episodes one by one
          </button>
          <button type="button" onClick={onClose} className="btn-primary min-h-11 px-6">
            Done
          </button>
        </div>
      </div>
    </Sheet>
  );
}
