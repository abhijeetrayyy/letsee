"use client";

import { useEpisodeShield } from "./useEpisodeShield";
import { useEpisodeRevealed } from "./EpisodeSpoilerGate";

/**
 * The picture behind an episode's band (EpisodePhone board). It is the
 * series' own backdrop for everyone, because a still can give the hour away
 * and this page is cached before it knows who is reading; the episode's still
 * is laid over it only once the episode is open to you, and isn't asked for
 * until then. The top of the band on a phone, the whole band on a wide screen.
 */
export default function EpisodeBackdrop({ showId, seasonNumber, episodeNumber, backdrop, still }: { showId: string; seasonNumber: number; episodeNumber: number; backdrop: string | null; still: string | null }) {
  const shield = useEpisodeShield(showId, null, null);
  const revealed = useEpisodeRevealed(showId, seasonNumber, episodeNumber);
  const open = revealed || (shield.ready && shield.levelOf(seasonNumber, episodeNumber) === "open");
  const shown = open && still ? still : null;
  return (
    <div aria-hidden className="absolute inset-x-0 top-0 -z-10 h-58 overflow-hidden sm:h-full">
      {backdrop && (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img src={`https://image.tmdb.org/t/p/w1280${backdrop}`} alt="" fetchPriority="high" decoding="async" className="absolute inset-0 size-full object-cover object-[50%_25%]" />
      )}
      {shown && (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img src={`https://image.tmdb.org/t/p/w1280${shown}`} alt="" decoding="async" className="absolute inset-0 size-full object-cover object-[50%_35%]" />
      )}
      <div className="absolute inset-0 bg-linear-to-t from-page via-page/30 via-60% to-transparent" />
      <div className="absolute inset-0 hidden bg-linear-to-r from-page via-page/70 via-45% to-transparent sm:block" />
      <div className="absolute inset-x-0 top-0 h-24 bg-linear-to-b from-page/60 to-transparent" />
    </div>
  );
}
