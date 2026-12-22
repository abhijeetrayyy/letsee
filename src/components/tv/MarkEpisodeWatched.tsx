"use client";

import { usePathname } from "next/navigation";
import toast from "react-hot-toast";
import { Check, LoaderCircle, Pencil } from "lucide-react";
import Link from "@components/ui/AppLink";
import type { Ep, SeasonInfo } from "@/lib/logging/episodes";
import { useMarkEpisode } from "./useWatchedEpisode";
import { useEpisodeShield } from "./useEpisodeShield";
import { writeAboutEpisode } from "./EpisodeTalk";

/**
 * The episode page's two actions, in the band (EpisodePhone board): the green
 * **I watched it**, and **Log it with words**, which marks it and opens the box
 * to write in. Watched: says so, with the day, a quiet way to take it back, and
 * the way to write about it.
 */
export default function MarkEpisodeWatched({
  showId,
  seasonNumber,
  episodeNumber,
  after,
  seasons,
  lastAired,
}: {
  showId: string;
  seasonNumber: number;
  episodeNumber: number;
  /** The episode after this one, to say what comes up next. */
  after: Ep | null;
  seasons: SeasonInfo[];
  lastAired: Ep | null;
}) {
  const { watched, watchedAt, ready, signedIn, toggle, busy } = useMarkEpisode(showId, seasonNumber, episodeNumber);
  const { next } = useEpisodeShield(showId, seasons.length ? seasons : null, lastAired);
  const pathname = usePathname();

  // The buttons' own height, so nothing under them moves when they arrive.
  if (!ready || watched === null) return <div aria-hidden className="h-25 sm:h-13" />;

  if (!signedIn) {
    return (
      <Link href={`/login?next=${encodeURIComponent(pathname)}`} className="btn-primary h-13 w-full text-base sm:w-auto sm:self-start sm:px-8">
        Sign in to mark it
      </Link>
    );
  }

  const run = async (): Promise<boolean> => {
    const ok = await toggle();
    if (!ok) toast.error("That didn't save. Check your connection.");
    return ok;
  };
  const withWords = async () => {
    if (watched || (await run())) writeAboutEpisode(showId, seasonNumber, episodeNumber);
  };
  const spin = <LoaderCircle className="size-4.5 animate-spin motion-reduce:animate-none" aria-hidden />;

  if (watched) {
    const day = watchedAt ? new Date(watchedAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : null;
    return (
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
        <span className="inline-flex h-11 items-center gap-2 text-base font-semibold text-accent">
          <Check className="size-4.5" aria-hidden />
          Watched{day ? ` ${day}` : ""}
        </span>
        <button type="button" onClick={() => void run()} disabled={busy} className="inline-flex min-h-11 items-center text-sm text-ink-500 underline decoration-line-input underline-offset-4 hover:text-ink-0 disabled:opacity-60">
          {busy ? "Taking it back" : "Take it back"}
        </button>
        <button type="button" onClick={() => void withWords()} className="btn-secondary h-12 w-full text-base sm:w-auto sm:px-6">
          <Pencil className="size-4" aria-hidden />
          Write about it
        </button>
      </div>
    );
  }

  // Only when it's true: this is the one you're up to, and the one after is out.
  const upTo = next?.s === seasonNumber && next.e === episodeNumber;
  const afterIsOut = !!after && !!lastAired && (after.s < lastAired.s || (after.s === lastAired.s && after.e <= lastAired.e));

  return (
    <div className="grid gap-2.5">
      <div className="flex flex-col gap-2.5 sm:flex-row">
        <button type="button" onClick={() => void run()} disabled={busy} className="btn-primary h-13 text-base disabled:opacity-60 sm:px-8">
          {busy ? spin : <Check className="size-4.5" aria-hidden />}
          I watched it
        </button>
        <button type="button" onClick={() => void withWords()} disabled={busy} className="btn-secondary h-12 bg-raised text-base disabled:opacity-60 sm:h-13 sm:px-6">
          <Pencil className="size-4" aria-hidden />
          Log it with words
        </button>
      </div>
      <p className="text-balance text-center text-sm text-ink-500 sm:text-left">
        Marked for today.{upTo && afterIsOut ? ` Then S${after.s} E${after.e} comes up next.` : ""}
      </p>
    </div>
  );
}
