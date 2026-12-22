"use client";

import { useState } from "react";
import { EyeOff, Play } from "lucide-react";
import VideoShelf, { isAwards, playableVideos, useVideoDialog, videoKind, videoThumb, type TmdbVideo } from "@components/detail/VideoShelf";
import MediaGallery, { galleryImages, toLightbox } from "@components/detail/MediaGallery";
import Lightbox from "@components/ui/Lightbox";
import { seasonNamedIn } from "@/utils/title/spoilers";

/**
 * Trailers and stills (Main, FilmPhone, Series boards): a dark film band with
 * one large picture to press play on, four clips beside it, four stills
 * beneath, and the whole set behind See them all, opened in place. On a phone
 * it's the large one, then the stills in a sideways row.
 *
 * On a series (`hiddenFromSeason` given, null once the shield is down),
 * the opening titles lead when there are any — they give nothing away — and
 * trailers named for a season past yours stay folded while the spoiler shield
 * is up, with an honest way to show them.
 */
const GROUPS = [
  { key: "trailers", label: "Trailers", has: (v: TmdbVideo) => v.type === "Trailer" || v.type === "Teaser" },
  { key: "clips", label: "Clips", has: (v: TmdbVideo) => v.type === "Clip" && !isAwards(v) },
  { key: "behind", label: "Behind the scenes", has: (v: TmdbVideo) => ["Featurette", "Behind the Scenes", "Bloopers"].includes(v.type) && !isAwards(v) },
  { key: "titles", label: "Titles", has: (v: TmdbVideo) => v.type === "Opening Credits" },
  { key: "awards", label: "Awards night", has: isAwards },
] as const;
type GroupKey = (typeof GROUPS)[number]["key"];

/** Beside the large one: one of each kind first, so four clips are four different things. */
const BESIDE = 4;
const MIX = ["Clip", "Behind the scenes", "Featurette", "Awards night", "Trailer", "Teaser", "Titles"];
function besides(list: TmdbVideo[], mixed: boolean): TmdbVideo[] {
  if (!mixed) return list.slice(0, BESIDE);
  const firsts = MIX.map((k) => list.find((v) => videoKind(v) === k)).filter((v): v is TmdbVideo => !!v);
  return [...firsts, ...list.filter((v) => !firsts.includes(v))].slice(0, BESIDE);
}

export default function MediaBand({
  title,
  videos,
  backdrops,
  posters,
  heading = "Trailers and stills",
  hiddenFromSeason,
}: {
  title: string;
  videos: TmdbVideo[];
  backdrops: { file_path: string }[];
  posters: { file_path: string }[];
  heading?: string;
  hiddenFromSeason?: number | null;
}) {
  const [anyway, setAnyway] = useState(false);
  const [everything, setEverything] = useState(false);
  const [filter, setFilter] = useState<GroupKey | "all">("all");
  const [openAt, setOpenAt] = useState<number | null>(null);
  const { play, dialog } = useVideoDialog();

  const ahead = (v: TmdbVideo) => {
    if (hiddenFromSeason == null) return false;
    const s = seasonNamedIn(v.name ?? "");
    return s !== null && s >= hiddenFromSeason;
  };
  const every = playableVideos(videos);
  const folded = anyway ? [] : every.filter(ahead);
  const shown = every.filter((v) => !folded.includes(v));
  if (every.length === 0 && backdrops.length === 0 && posters.length === 0) return null;

  const groups = GROUPS.filter((g) => shown.some(g.has));
  const picked = groups.find((g) => g.key === filter);
  const list = picked ? shown.filter(picked.has) : shown;
  const titles = hiddenFromSeason !== undefined && !picked ? list.find((v) => v.type === "Opening Credits") : undefined;
  const lead = titles ?? list[0] ?? null;
  const clips = lead ? besides(list.filter((v) => v !== lead), !picked) : [];

  const images = galleryImages(backdrops, posters);
  // The large picture is a still from the film: a trailer's own thumbnail has
  // its title printed on it, right where ours goes, and opening titles freeze
  // on a black card. The second still, since the hero usually has the first.
  // Under a filter it's the video's own frame, so the picture says which.
  const leadStill = lead && !picked && clips.length > 0 ? (backdrops[1] ?? backdrops[0])?.file_path : undefined;
  // With one video and nothing to sit beside it, two stills do.
  const besideStills = lead && clips.length === 0 ? backdrops.slice(0, 2) : [];
  const row = backdrops.filter((b) => b.file_path !== leadStill && !besideStills.includes(b)).slice(0, lead ? 6 : 8);

  const still = (path: string, className: string) => {
    const at = images.findIndex((i) => i.path === path);
    return (
      <button type="button" onClick={() => setOpenAt(at)} aria-label={`Open still ${at + 1} of ${backdrops.length}`} className={`group relative block aspect-video overflow-hidden rounded-media bg-raised sm:rounded-control ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`https://image.tmdb.org/t/p/w780${path}`} alt="" loading="lazy" decoding="async" className="size-full object-cover transition-opacity group-hover:opacity-90" />
      </button>
    );
  };

  const counts = [
    every.length ? `${every.length} video${every.length === 1 ? "" : "s"}` : null,
    backdrops.length ? `${backdrops.length} still${backdrops.length === 1 ? "" : "s"}` : null,
    posters.length ? `${posters.length} poster${posters.length === 1 ? "" : "s"}` : null,
  ].filter(Boolean);

  return (
    <section id="media" aria-labelledby="media-h" data-theme="dark" className="scroll-mt-14 bg-page py-10 text-ink-0 sm:py-16">
      {dialog}
      <Lightbox images={toLightbox(images, title)} index={openAt} onClose={() => setOpenAt(null)} onIndexChange={setOpenAt} />
      <div className="mx-auto grid max-w-app gap-3.5 px-gutter sm:gap-6">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <h2 id="media-h" className="font-display text-2xl text-ink-0 sm:text-3xl">
            {heading}
          </h2>
          {groups.length > 1 && every.length > BESIDE + 1 && (
            <div role="group" aria-label="Filter videos" className="hidden flex-wrap gap-2 sm:flex">
              {[{ key: "all" as const, label: "All" }, ...groups].map((g) => {
                const on = g.key === (picked?.key ?? "all");
                return (
                  <button
                    key={g.key}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setFilter(g.key)}
                    className={`inline-flex h-11 items-center rounded-full px-3.5 text-sm transition-colors pointer-fine:h-9 ${on ? "bg-inverse font-medium text-ink-900" : "text-ink-0 ring-1 ring-inset ring-line-strong hover:bg-hover"}`}
                  >
                    {g.label}
                  </button>
                );
              })}
            </div>
          )}
          {folded.length > 0 && (
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-500">
              <EyeOff className="size-4" aria-hidden />
              {folded.length === 1 ? "A trailer for a season ahead of you stays folded away." : `${folded.length} trailers for seasons ahead of you stay folded away.`}
              <button type="button" onClick={() => setAnyway(true)} className="inline-flex min-h-11 items-center font-medium text-ink-0 underline decoration-line-input underline-offset-4 pointer-fine:min-h-0">
                Show them anyway
              </button>
            </p>
          )}
        </div>

        {lead && (
          <div className="grid gap-4 lg:grid-cols-3">
            <button
              type="button"
              onClick={(e) => play(lead, e.currentTarget)}
              aria-label={`Play ${lead.name}`}
              className="group relative block aspect-video w-full overflow-hidden rounded-card bg-raised text-left lg:col-span-2"
            >
              <Poster key={lead.key} video={lead} still={leadStill} />
              <span aria-hidden className="absolute inset-0 bg-linear-to-t from-page/95 via-page/20 via-45% to-transparent" />
              {/* A hairline inside the edge, so a dark frame doesn't melt into the band. */}
              <span aria-hidden className="absolute inset-0 rounded-card ring-1 ring-inset ring-line-strong" />
              <span aria-hidden className="absolute left-4 top-4 grid size-12 place-items-center rounded-full bg-inverse text-ink-900 transition-colors group-hover:bg-inverse-2 sm:left-6 sm:top-6 sm:size-16">
                <Play className="ml-0.5 size-5 fill-current sm:size-6" />
              </span>
              <span className="absolute inset-x-4 bottom-3.5 sm:inset-x-6 sm:bottom-5.5">
                <span className="block font-mono text-xs uppercase tracking-wider text-ink-400">{videoKind(lead)}</span>
                <strong className="mt-0.5 line-clamp-2 text-lg font-semibold leading-snug text-ink-0 sm:text-2xl">{lead.name}</strong>
              </span>
            </button>
            {clips.length > 0 && (
              <ul className={`gap-4 sm:grid sm:grid-cols-2 lg:flex lg:flex-col ${row.length > 0 ? "hidden" : "grid"}`}>
                {clips.map((v) => (
                  <li key={v.key}>
                    <button type="button" onClick={(e) => play(v, e.currentTarget)} aria-label={`Play ${v.name}`} className="group flex w-full gap-3 rounded-media text-left">
                      <span className="relative block aspect-video w-37 shrink-0 overflow-hidden rounded-media bg-raised">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={videoThumb(v.key)} alt="" loading="lazy" decoding="async" className="size-full object-cover transition-opacity group-hover:opacity-90" />
                      </span>
                      <span className="min-w-0">
                        <span className="block font-mono text-xs uppercase tracking-wider text-ink-500">{videoKind(v)}</span>
                        <span className="mt-0.5 line-clamp-3 text-sm leading-snug text-ink-0 group-hover:underline group-hover:decoration-line-input group-hover:underline-offset-4">{v.name}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {besideStills.length > 0 && (
              <div className="hidden content-start gap-4 lg:grid">
                {besideStills.map((b) => (
                  <div key={b.file_path}>{still(b.file_path, "w-full")}</div>
                ))}
              </div>
            )}
          </div>
        )}

        {row.length > 0 && (
          <ul className="no-scrollbar -mx-gutter flex gap-3 overflow-x-auto px-gutter sm:mx-0 sm:grid sm:grid-cols-4 sm:overflow-visible sm:px-0">
            {row.map((b, i) => (
              <li key={b.file_path} className={`shrink-0 ${lead && i >= 4 ? "sm:hidden" : ""}`}>
                {still(b.file_path, "w-50 sm:w-full")}
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-ink-500">
          <span>{counts.join(" · ")}</span>
          <button
            type="button"
            onClick={() => setEverything((v) => !v)}
            aria-expanded={everything}
            aria-controls="media-all"
            className="-my-2 inline-flex min-h-11 items-center font-medium text-ink-0 underline-offset-4 hover:underline"
          >
            {everything ? "Fold them away" : "See them all"}
          </button>
        </div>
        {everything && (
          <div id="media-all" className="grid gap-8 border-t border-line pt-6">
            <VideoShelf videos={shown} />
            <MediaGallery backdrops={backdrops} posters={posters} title={title} />
          </div>
        )}
      </div>
    </section>
  );
}

/**
 * The large picture: the still it was given, or the video's own frame. YouTube
 * keeps a full-size frame for most videos but not all, and answers with a small
 * grey placeholder when there's none, so a picture that small means asking for
 * the one every video has. A phone takes that one straight away: it's as large
 * as the frame there.
 */
function Poster({ video, still }: { video: TmdbVideo; still?: string }) {
  const [small, setSmall] = useState(false);
  const check = (img: HTMLImageElement | null) => {
    if (img?.complete && img.naturalWidth > 0 && img.naturalWidth <= 120) setSmall(true);
  };
  if (still) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={`https://image.tmdb.org/t/p/w780${still}`}
        srcSet={`https://image.tmdb.org/t/p/w780${still} 780w, https://image.tmdb.org/t/p/w1280${still} 1280w`}
        sizes="(min-width: 64rem) 62vw, 100vw"
        alt=""
        loading="lazy"
        decoding="async"
        className="absolute inset-0 size-full object-cover transition-opacity group-hover:opacity-90"
      />
    );
  }
  return (
    <picture>
      {!small && <source media="(min-width: 40rem)" srcSet={videoThumb(video.key, "maxresdefault")} />}
      <img
        ref={check}
        src={videoThumb(video.key, "hqdefault")}
        alt=""
        loading="lazy"
        decoding="async"
        onLoad={(e) => check(e.currentTarget)}
        onError={() => setSmall(true)}
        className="absolute inset-0 size-full object-cover transition-opacity group-hover:opacity-90"
      />
    </picture>
  );
}
