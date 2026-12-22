"use client";

import { useSyncExternalStore } from "react";
import { Lock } from "lucide-react";
import { useWatchedEpisode } from "./useWatchedEpisode";
import { useEpisodeShield } from "./useEpisodeShield";

/**
 * "Show it anyway" opens everything the page keeps back for one episode: the
 * thread, the stills, the clips, the guests, the title and the synopsis. Shared
 * across the page through a tiny store. The title, the synopsis and the guests
 * can each also be shown on their own, where they sit.
 */
const revealedEpisodes = new Set<string>();
const listeners = new Set<() => void>();
function reveal(key: string) {
  revealedEpisodes.add(key);
  listeners.forEach((l) => l());
}
function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Whether "Show anyway" has been chosen for this episode, on this page. */
export function useEpisodeRevealed(showId: string, seasonNumber: number, episodeNumber: number): boolean {
  const key = `${showId}:${seasonNumber}:${episodeNumber}`;
  return useSyncExternalStore(subscribe, () => revealedEpisodes.has(key), () => false);
}

/**
 * Progress-gated spoilers.
 *
 * TV Time's 25 million users did not miss the tracker when it shut down;
 * they missed the ritual — mark the episode watched, then read what everyone
 * said, which was hidden until you had. TMDB's episode overviews spoil, its
 * stills spoil, and a guest-star list tells you who comes back. So on an
 * episode page all of that sits behind the viewer's own `watched_episodes`
 * row, with one honest escape hatch: "Show it anyway", for the person who read
 * the recap on purpose.
 *
 * Client-side on purpose. The episode page is cached for a day precisely
 * because it reads no session; the gate reads the viewer's progress from the
 * browser. The gates and the mark button share one SWR entry for the show
 * (`useWatchedEpisode`), so the page asks once and every copy answers
 * together when the button is pressed. Signed-out visitors get the concealed
 * state with the escape hatch, since nothing about them is known.
 *
 * Until the answer arrives, nothing is shown — a spoiler that flashes for a
 * moment before being hidden is a spoiler.
 *
 * The gate is the spoiler shield's episode form (useSpoilerShield): with the
 * shield off it stands aside, and an episode behind your place (one you
 * skipped) opens like one you watched.
 */
export default function EpisodeSpoilerGate({
  showId,
  seasonNumber,
  episodeNumber,
  primary = false,
  holds = [],
  lead,
  children,
}: {
  showId: string;
  seasonNumber: number;
  episodeNumber: number;
  /**
   * One gate per page (docs/design/SYSTEM.md §8, `SpoilerGate`). The primary
   * gate names everything the page is holding back; the others stay out of the
   * way until the episode is watched or revealed.
   */
  primary?: boolean;
  /** For the primary gate: everything folded on this page, in reading order. */
  holds?: string[];
  /** For the primary gate: what can be said without spoiling — who of yours has watched it. */
  lead?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { watched } = useWatchedEpisode(showId, seasonNumber, episodeNumber);
  const shield = useEpisodeShield(showId, null, null);
  const revealed = useEpisodeRevealed(showId, seasonNumber, episodeNumber);

  if (revealed) return <>{children}</>;
  if (watched === null || !shield.ready) {
    return primary ? <div aria-hidden className="h-52 rounded-card bg-raised ring-1 ring-inset ring-line" /> : null;
  }
  if (watched || shield.levelOf(seasonNumber, episodeNumber) === "open") return <>{children}</>;

  if (!primary) return null;
  const listed = holds.length > 1 ? `${holds.slice(0, -1).join(", ")} and ${holds[holds.length - 1]}` : (holds[0] ?? "what happens");
  return (
    <section aria-labelledby="ep-later" className="grid gap-3.5 rounded-card bg-raised p-4 ring-1 ring-inset ring-line sm:p-5">
      <div>
        <h2 id="ep-later" className="font-sans text-base font-semibold tracking-normal text-ink-0">
          Kept for afterwards
        </h2>
        <p className="mt-0.5 text-sm text-ink-400">{listed.charAt(0).toUpperCase() + listed.slice(1)}.</p>
      </div>
      {lead}
      <div className="relative overflow-hidden rounded-control bg-page px-3.5 py-4">
        {/* Lines that aren't words: nothing real is in the page to be read. */}
        <div aria-hidden className="grid gap-2.5 blur-xs">
          <span className="h-2.5 w-11/12 rounded-full bg-line-strong" />
          <span className="h-2.5 w-3/4 rounded-full bg-line-strong" />
          <span className="h-2.5 w-1/2 rounded-full bg-line-strong" />
        </div>
        <div className="absolute inset-0 grid place-items-center">
          <span className="inline-flex h-9 items-center gap-2 rounded-full bg-raised px-3.5 text-sm font-medium text-ink-0 ring-1 ring-inset ring-line-strong">
            <Lock className="size-3.5" aria-hidden />
            Opens when you&apos;ve watched it
          </span>
        </div>
      </div>
      <button type="button" onClick={() => reveal(`${showId}:${seasonNumber}:${episodeNumber}`)} className="-my-2 inline-flex min-h-11 items-center justify-self-start text-sm font-medium text-accent underline-offset-4 hover:underline">
        Show it anyway
      </button>
    </section>
  );
}
