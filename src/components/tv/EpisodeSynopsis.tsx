"use client";

import { useState } from "react";
import { Shield } from "lucide-react";
import { useEpisodeShield } from "./useEpisodeShield";
import { useEpisodeRevealed } from "./EpisodeSpoilerGate";

/**
 * The synopsis in an episode's band (EpisodePhone board). Kept back while the
 * episode is ahead of you, and not in the page until you ask; asking opens the
 * synopsis and nothing else, and can be taken back. Watched, or with the
 * shield down, it's simply there.
 */
export default function EpisodeSynopsis({ showId, seasonNumber, episodeNumber, overview }: { showId: string; seasonNumber: number; episodeNumber: number; overview: string }) {
  const shield = useEpisodeShield(showId, null, null);
  const revealed = useEpisodeRevealed(showId, seasonNumber, episodeNumber);
  const [asked, setAsked] = useState(false);
  const open = revealed || (shield.ready && shield.levelOf(seasonNumber, episodeNumber) === "open");
  const text = overview.trim();
  if (!text) return open ? <p className="text-sm text-ink-500">TMDB has no synopsis for this episode.</p> : null;
  if (open) return <p className="text-base leading-relaxed text-ink-300">{text}</p>;
  if (asked) {
    return (
      <div className="rounded-card bg-raised p-3.5 ring-1 ring-inset ring-line-strong">
        <p className="text-base leading-relaxed text-ink-0">{text}</p>
        <button type="button" onClick={() => setAsked(false)} className="mt-1 inline-flex min-h-11 items-center text-sm font-medium text-accent underline-offset-4 hover:underline">
          Hide it again
        </button>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-3 rounded-card bg-raised py-2.5 pl-3.5 pr-2.5 ring-1 ring-inset ring-line-strong">
      <Shield className="size-5 shrink-0 text-accent" aria-hidden />
      <div className="min-w-0 flex-1">
        <strong className="block text-sm font-semibold text-ink-0">Synopsis hidden</strong>
        <span className="block text-sm leading-snug text-ink-500">So nothing gives the hour away.</span>
      </div>
      {/* Until your place is known the answer may change by itself, so the button waits. */}
      <button type="button" onClick={() => setAsked(true)} disabled={!shield.ready} className="btn-secondary h-11 shrink-0 px-3.5 text-sm disabled:opacity-60">
        Show synopsis
      </button>
    </div>
  );
}
