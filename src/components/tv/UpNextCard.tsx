"use client";

import useSWR from "swr";
import Link from "@components/ui/AppLink";
import { ArrowRight } from "lucide-react";
import { swrFetcher } from "@/utils/swrFetcher";
import { episodePath } from "@/utils/urls";
import { progressOf, type Ep, type SeasonInfo } from "@/lib/logging/episodes";
import type { SpoilerLevel } from "@/utils/title/spoilers";
import type { SeasonEpisode } from "./SeriesEpisodes";

const shortDate = (iso: string | null) => {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
};

/**
 * Up next for you (Series board, the card in the hero band): the episode
 * you're about to watch — its code, runtime and title, never its synopsis —
 * with how far through you are. Not started: "Start with S1 E1". Caught up:
 * says so. The "Watched S1 E4" button sits in the hero's actions above.
 */
export default function UpNextCard({
  showId,
  showName,
  seasons,
  lastAired,
  next,
  watched,
  lastWatchedAt,
  levelOf,
  ready,
  signedIn,
}: {
  showId: string;
  showName: string;
  seasons: SeasonInfo[];
  lastAired: Ep | null;
  next: Ep | null;
  watched: Set<string>;
  lastWatchedAt: string | null;
  levelOf: (s: number, e: number) => SpoilerLevel;
  ready: boolean;
  signedIn: boolean;
}) {
  const { data } = useSWR<{ episodes?: SeasonEpisode[] }>(next ? `/api/tv-season-episodes?showId=${encodeURIComponent(showId)}&season=${next.s}` : null, swrFetcher, {
    revalidateOnFocus: false,
  });
  if (!ready) return <div aria-hidden className="h-28 rounded-card bg-raised" />;
  const progress = progressOf(seasons, watched, lastAired);
  if (!next) {
    if (!signedIn || progress.seen === 0) return null;
    return (
      <section aria-label="Where you are" className="rounded-card bg-raised p-5 ring-1 ring-inset ring-line">
        <p className="text-base font-medium text-ink-0">You&apos;ve seen every episode that&apos;s out.</p>
        <p className="mt-1 text-sm text-ink-400">
          {progress.seen} of {progress.aired} episodes{shortDate(lastWatchedAt) ? ` · last watched ${shortDate(lastWatchedAt)}` : ""}
        </p>
      </section>
    );
  }
  const ep = data?.episodes?.find((e) => e.episode_number === next.e);
  const level = levelOf(next.s, next.e);
  const title = level !== "hidden" ? ep?.name?.trim() : null;
  const started = signedIn && progress.seen > 0;
  const line = started
    ? [`${progress.seen} of ${progress.aired} seen`, shortDate(lastWatchedAt) ? `last watched ${shortDate(lastWatchedAt)}` : null].filter(Boolean).join(" · ")
    : `${progress.aired} episode${progress.aired === 1 ? "" : "s"} out`;

  return (
    <section aria-labelledby="up-next-h" className="flex flex-wrap items-center gap-4 rounded-card bg-raised p-4 ring-1 ring-inset ring-line sm:p-5">
      <div className="min-w-0 flex-1">
        <p className="font-mono text-xs uppercase tracking-wide text-ink-500">
          {started ? "Up next for you" : "Start with"} · S{next.s} E{next.e}
          {ep?.runtime ? ` · ${ep.runtime}m` : ""}
        </p>
        <h2 id="up-next-h" className="mt-1 text-xl font-medium text-ink-0">
          <Link href={episodePath(showId, next.s, next.e, showName)} className="hover:underline hover:decoration-line-input hover:underline-offset-4">
            {title || `Season ${next.s}, episode ${next.e}`}
          </Link>
        </h2>
        <p className="mt-1 text-sm text-ink-400">{line}</p>
      </div>
      <Link href={episodePath(showId, next.s, next.e, showName)} className="btn-secondary shrink-0">
        Open the episode <ArrowRight className="size-4" aria-hidden />
      </Link>
    </section>
  );
}
