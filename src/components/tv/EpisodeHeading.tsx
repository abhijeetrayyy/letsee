"use client";

import { Shield } from "lucide-react";
import Link from "@components/ui/AppLink";
import { titlePath } from "@/utils/urls";
import type { Ep, SeasonInfo } from "@/lib/logging/episodes";
import { useEpisodeShield } from "./useEpisodeShield";
import { revealEpisode, useEpisodeRevealed } from "./EpisodeSpoilerGate";

/**
 * An episode page's heading (EpisodePhone board): the series and season as
 * the way back, the shield's state, and the title — unless the episode is past
 * your place with the shield up, when the title itself waits ("Title hidden
 * for now"), with an honest way to show it. Until your place is known the
 * title is held back rather than flashed.
 */
export default function EpisodeHeading({
  showId,
  seriesName,
  seasonNumber,
  episodeNumber,
  name,
  seasons,
  lastAired,
}: {
  showId: string;
  seriesName: string;
  seasonNumber: number;
  episodeNumber: number;
  name: string;
  seasons: SeasonInfo[];
  lastAired: Ep | null;
}) {
  const shield = useEpisodeShield(showId, seasons.length ? seasons : null, lastAired);
  const revealed = useEpisodeRevealed(showId, seasonNumber, episodeNumber);
  const level = shield.levelOf(seasonNumber, episodeNumber);
  const show = revealed || (shield.ready && level !== "hidden");

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`${titlePath("tv", showId, seriesName)}?season=${seasonNumber}#episodes`}
          className="inline-flex min-h-11 items-center text-sm font-medium text-ink-300 hover:text-ink-0 hover:underline"
        >
          {seriesName} · {seasonNumber === 0 ? "Specials" : `Season ${seasonNumber}`}
        </Link>
        {shield.ready && shield.shield && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-raised px-3 py-1 text-xs font-medium text-ink-300 ring-1 ring-inset ring-line">
            <Shield className="size-3.5" aria-hidden />
            Spoiler shield on
          </span>
        )}
      </div>
      <h1 className={`mt-2 font-display text-3xl sm:text-4xl ${show ? "text-ink-0" : "italic text-ink-500"}`}>
        {show ? name : shield.ready ? "Title hidden for now" : <span aria-hidden className="inline-block h-9 w-2/3 rounded bg-raised align-middle" />}
      </h1>
      {shield.ready && !show && (
        <button
          type="button"
          onClick={() => revealEpisode(showId, seasonNumber, episodeNumber)}
          className="mt-2 text-sm font-medium text-ink-300 underline decoration-line-input underline-offset-4 hover:text-ink-0"
        >
          It&apos;s past where you are. Show the title anyway
        </button>
      )}
    </div>
  );
}
