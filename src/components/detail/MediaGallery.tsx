"use client";

import { useState } from "react";
import Lightbox from "@components/ui/Lightbox";

import Rail from "@components/ds/Rail";
type TmdbImage = { file_path: string };

export type GalleryImage = { path: string; wide: boolean };

/** Backdrops first (they read better as a strip), then posters. */
export function galleryImages(backdrops: TmdbImage[] = [], posters: TmdbImage[] = []): GalleryImage[] {
  return [...backdrops.map((b) => ({ path: b.file_path, wide: true })), ...posters.map((p) => ({ path: p.file_path, wide: false }))];
}

/** The same pictures full size, for the viewer. */
export const toLightbox = (images: GalleryImage[], title: string) => images.map((img) => ({ src: `https://image.tmdb.org/t/p/original${img.path}`, alt: title }));

/**
 * Backdrop/poster gallery. Thumbnails are large enough to actually read, and
 * open full-size in a zoomable viewer — previously these were small, static
 * and unclickable, which made the gallery decorative rather than useful.
 */
export default function MediaGallery({
  backdrops = [],
  posters = [],
  title,
}: {
  backdrops?: TmdbImage[];
  posters?: TmdbImage[];
  title: string;
}) {
  const [openAt, setOpenAt] = useState<number | null>(null);

  // As many as the title pages send (utils/title/trim); an episode can carry more stills.
  const images = galleryImages(backdrops.slice(0, 12), posters.slice(0, 8));
  if (images.length === 0) return null;

  return (
    <>
      <Rail>
        {/* Room on every side for the focus ring, which the scroller would clip. */}
        <div className="no-scrollbar -mx-1 flex gap-4 overflow-x-auto px-1 pb-2 pt-1">
          {images.map((img, i) => (
            <button
              key={img.path}
              type="button"
              onClick={() => setOpenAt(i)}
              aria-label={`Open image ${i + 1} of ${images.length}`}
              className={`group relative shrink-0 overflow-hidden rounded-media bg-raised ${
                img.wide ? "aspect-video w-88 sm:w-112" : "aspect-2/3 w-40 sm:w-48"
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`https://image.tmdb.org/t/p/${img.wide ? "w780" : "w342"}${img.path}`}
                alt=""
                loading="lazy"
                decoding="async"
                className="size-full object-cover transition-opacity group-hover:opacity-90"
              />
              {/* A hairline inside the edge, over the picture, so dark art doesn't melt into the band. */}
              <span aria-hidden className="pointer-events-none absolute inset-0 rounded-media ring-1 ring-inset ring-line-strong" />
            </button>
          ))}
        </div>
      </Rail>

      <Lightbox
        images={toLightbox(images, title)}
        index={openAt}
        onClose={() => setOpenAt(null)}
        onIndexChange={setOpenAt}
      />
    </>
  );
}
