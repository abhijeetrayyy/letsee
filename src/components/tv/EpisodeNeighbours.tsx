"use client";

import useSWR from "swr";
import { Check, EyeOff } from "lucide-react";
import Link from "@components/ui/AppLink";
import { swrFetcher } from "@/utils/swrFetcher";
import { episodePath } from "@/utils/urls";
import type { Ep, SeasonInfo } from "@/lib/logging/episodes";
import { useEpisodeShield } from "./useEpisodeShield";
import type { SeasonEpisode } from "./SeriesEpisodes";

const shortDate = (iso: string | null) => {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
};

/**
 * Before and after (EpisodePhone board): the episodes either side, each
 * through the shield — the one behind you with its still and title, the one
 * ahead with its title hidden while it's past your place.
 */
export default function EpisodeNeighbours({ showId, showName, prev, next, seasons, lastAired }: { showId: string; showName: string; prev: Ep | null; next: Ep | null; seasons: SeasonInfo[]; lastAired: Ep | null }) {
  const shield = useEpisodeShield(showId, seasons.length ? seasons : null, lastAired);
  if (!prev && !next) return null;
  return (
    <nav aria-labelledby="ep-around" className="grid gap-3">
      <h2 id="ep-around" className="font-display text-2xl text-ink-0">
        Before and after
      </h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {prev && <Card showId={showId} showName={showName} ep={prev} label="Previous" shield={shield} />}
        {next && <Card showId={showId} showName={showName} ep={next} label="Next" shield={shield} />}
      </div>
    </nav>
  );
}

function Card({ showId, showName, ep, label, shield }: { showId: string; showName: string; ep: Ep; label: string; shield: ReturnType<typeof useEpisodeShield> }) {
  const { data } = useSWR<{ episodes?: SeasonEpisode[] }>(`/api/tv-season-episodes?showId=${encodeURIComponent(showId)}&season=${ep.s}`, swrFetcher, { revalidateOnFocus: false });
  const row = data?.episodes?.find((x) => x.episode_number === ep.e);
  const level = shield.ready ? shield.levelOf(ep.s, ep.e) : "hidden";
  const open = level === "open";
  const title = level !== "hidden" ? row?.name?.trim() : null;
  const watched = shield.watched.has(`${ep.s}:${ep.e}`);
  const seen = shortDate(shield.watchedAt(ep.s, ep.e));
  return (
    <Link href={episodePath(showId, ep.s, ep.e, showName)} className="flex items-center gap-3 rounded-card bg-raised p-3 ring-1 ring-inset ring-line transition-colors hover:bg-hover">
      <span className="relative flex aspect-video w-28 shrink-0 items-center justify-center overflow-hidden rounded-media bg-raised-2">
        {open && row?.still_path ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={`https://image.tmdb.org/t/p/w300${row.still_path}`} alt="" loading="lazy" className="h-full w-full object-cover" />
        ) : level === "hidden" ? (
          <EyeOff className="size-4 text-ink-500" aria-hidden />
        ) : null}
      </span>
      <span className="min-w-0">
        <span className="block font-mono text-xs uppercase tracking-wide text-ink-500">
          {label} · S{ep.s} E{ep.e}
        </span>
        <strong className={`block truncate text-sm font-medium ${title ? "text-ink-0" : "italic text-ink-500"}`}>{title ?? (level === "hidden" ? "Title hidden for now" : `Episode ${ep.e}`)}</strong>
        <span className="mt-0.5 flex items-center gap-1 text-xs text-ink-500">
          {watched ? (
            <>
              <Check className="size-3" aria-hidden />
              {seen ? `Watched ${seen}` : "Watched"}
            </>
          ) : (
            [row?.runtime ? `${row.runtime}m` : null, label === "Next" && level !== "open" ? "opens after this one" : null].filter(Boolean).join(" · ")
          )}
        </span>
      </span>
    </Link>
  );
}
