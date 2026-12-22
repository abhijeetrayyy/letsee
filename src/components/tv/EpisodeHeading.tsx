"use client";

import { useState } from "react";
import Link from "@components/ui/AppLink";
import { titlePath } from "@/utils/urls";
import type { Ep, SeasonInfo } from "@/lib/logging/episodes";
import { useEpisodeShield } from "./useEpisodeShield";
import { useEpisodeRevealed } from "./EpisodeSpoilerGate";

/**
 * An episode page's heading (EpisodePhone board): the series and season in
 * green over the title, which is the way back, and the title in the serif —
 * unless the episode is past your place with the shield up, when the title
 * itself waits ("Title hidden for now"), with an honest way to show it, and
 * only it. Until your place is known the title is held back rather than flashed.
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
  const [asked, setAsked] = useState(false);
  const show = asked || revealed || (shield.ready && level !== "hidden");

  return (
    <div>
      <Link
        href={`${titlePath("tv", showId, seriesName)}?season=${seasonNumber}#episodes`}
        className="-my-3 inline-block py-3 font-mono text-xs uppercase tracking-wider text-accent underline-offset-4 hover:underline"
      >
        {seriesName} · {seasonNumber === 0 ? "Specials" : `Season ${seasonNumber}`}
      </Link>
      <h1 className={`mt-1.5 font-display text-4xl leading-none sm:text-6xl sm:leading-none ${show ? "text-ink-0" : "italic text-ink-400"}`}>
        {show ? name : shield.ready ? "Title hidden for now" : <span aria-hidden className="inline-block h-9 w-2/3 rounded bg-raised align-middle sm:h-14" />}
      </h1>
      {shield.ready && !show && (
        <button type="button" onClick={() => setAsked(true)} className="mt-1 inline-flex min-h-11 items-center text-sm font-medium text-ink-300 underline decoration-line-input underline-offset-4 hover:text-ink-0">
          It&apos;s past where you are. Show the title anyway
        </button>
      )}
    </div>
  );
}
