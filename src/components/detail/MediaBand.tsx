"use client";

import { useState } from "react";
import { EyeOff } from "lucide-react";
import VideoShelf, { type TmdbVideo } from "@components/detail/VideoShelf";
import MediaGallery from "@components/detail/MediaGallery";
import { seasonNamedIn } from "@/utils/title/spoilers";

/**
 * Trailers and stills (Main, Series boards): a dark film band, so the footage
 * sits on a screen. On a series, trailers named for a season past yours stay
 * folded while the spoiler shield is up (`hiddenFromSeason`), with an honest
 * way to show them.
 */
export default function MediaBand({
  title,
  videos,
  backdrops,
  posters,
  heading = "Trailers and stills",
  hiddenFromSeason = null,
}: {
  title: string;
  videos: TmdbVideo[];
  backdrops: { file_path: string }[];
  posters: { file_path: string }[];
  heading?: string;
  hiddenFromSeason?: number | null;
}) {
  const [showAll, setShowAll] = useState(false);
  const ahead = (v: TmdbVideo) => {
    if (hiddenFromSeason === null) return false;
    const s = seasonNamedIn(v.name ?? "");
    return s !== null && s >= hiddenFromSeason;
  };
  const folded = showAll ? [] : videos.filter(ahead);
  const shown = showAll ? videos : videos.filter((v) => !ahead(v));
  if (videos.length === 0 && backdrops.length === 0 && posters.length === 0) return null;

  return (
    <section id="media" aria-labelledby="media-h" data-theme="dark" className="scroll-mt-24 bg-page py-12 text-ink-0">
      <div className="mx-auto grid max-w-app grid-cols-1 gap-8 px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="media-h" className="font-display text-2xl text-ink-0 sm:text-3xl">
            {heading}
          </h2>
          <span className="font-mono text-xs uppercase tracking-wide text-ink-500">
            {[videos.length ? `${videos.length} video${videos.length === 1 ? "" : "s"}` : null, backdrops.length ? `${backdrops.length} stills` : null, posters.length ? `${posters.length} posters` : null]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </div>
        {folded.length > 0 && (
          <p className="flex flex-wrap items-center gap-3 text-sm text-ink-400">
            <EyeOff className="size-4" aria-hidden />
            {folded.length === 1 ? "A trailer for a season ahead of you stays folded away." : `${folded.length} trailers for seasons ahead of you stay folded away.`}
            <button type="button" onClick={() => setShowAll(true)} className="font-medium text-ink-0 underline decoration-line-input underline-offset-4">
              Show them anyway
            </button>
          </p>
        )}
        {shown.length > 0 && <VideoShelf videos={shown} />}
        <MediaGallery backdrops={backdrops} posters={posters} title={title} />
      </div>
    </section>
  );
}
