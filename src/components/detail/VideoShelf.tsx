"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { lockScroll } from "@/lib/ui/scrollLock";
import { Play, X } from "lucide-react";

import Rail from "@components/ds/Rail";
export type TmdbVideo = {
  key: string;
  name: string;
  site: string;
  type: string;
  official?: boolean;
  published_at?: string;
};

/**
 * Everything TMDB already sends, instead of one trailer.
 *
 * The detail page fetched `videos` and used a single `.find()` for the trailer
 * button, discarding the rest. Measured on *Interstellar*: **45 videos** come
 * back — 5 trailers, 13 teasers, 15 featurettes, 7 clips, 5 behind-the-scenes
 * — and 44 of them were thrown away on every render. The data was already paid
 * for by the same request.
 *
 * Grouped by kind rather than listed flat, because the kinds answer different
 * questions: a trailer tells you what it is, a featurette tells you how it was
 * made, a clip shows you what it actually plays like.
 *
 * Thumbnails come from YouTube's own image host, so a shelf of 45 costs no
 * extra API call and no TMDB throttle slot.
 */

/** The order people want them in, not the order TMDB returns them. */
const KIND_ORDER = [
  "Trailer",
  "Teaser",
  "Clip",
  "Featurette",
  "Behind the Scenes",
  "Bloopers",
  "Opening Credits",
];

const KIND_LABEL: Record<string, string> = {
  Trailer: "Trailers",
  Teaser: "Teasers",
  Clip: "Clips",
  Featurette: "Featurettes",
  "Behind the Scenes": "Behind the scenes",
  Bloopers: "Bloopers",
  "Opening Credits": "Opening credits",
};

/** Per kind, so one 15-featurette film cannot bury everything below it. */
const PER_KIND = 6;

export default function VideoShelf({ videos = [] }: { videos?: TmdbVideo[] }) {
  const [playing, setPlaying] = useState<TmdbVideo | null>(null);
  // The thumbnail that opened the player, so focus goes back to it.
  const opener = useRef<HTMLButtonElement | null>(null);

  const youtube = videos.filter((v) => v.site === "YouTube" && v.key);
  if (youtube.length === 0) return null;

  const grouped = KIND_ORDER.map((kind) => ({
    kind,
    label: KIND_LABEL[kind] ?? kind,
    // Official cuts first — fan uploads and reaction pieces sit under the same
    // `type` and are rarely what someone opening a film page wants first.
    items: youtube
      .filter((v) => v.type === kind)
      .sort((a, b) => Number(Boolean(b.official)) - Number(Boolean(a.official)))
      .slice(0, PER_KIND),
  })).filter((g) => g.items.length > 0);

  if (grouped.length === 0) return null;

  return (
    <div className="space-y-6">
      {playing &&
        createPortal(
          <VideoDialog
            video={playing}
            onClose={() => {
              setPlaying(null);
              opener.current?.focus();
            }}
          />,
          document.body,
        )}

      {grouped.map((group) => (
        <div key={group.kind}>
          <h3 className="mb-2 font-mono text-xs font-medium uppercase tracking-wider text-ink-500">{group.label}</h3>
          <Rail>
            {/* Room on every side for the focus ring, which the scroller would clip. */}
            <div className="no-scrollbar -mx-1 flex gap-3 overflow-x-auto px-1 pb-2 pt-1">
              {group.items.map((v) => (
                <button
                  key={v.key}
                  type="button"
                  onClick={(e) => {
                    opener.current = e.currentTarget;
                    setPlaying(v);
                  }}
                  aria-label={`Play ${v.name}`}
                  className="group w-52 shrink-0 rounded-media text-left"
                >
                  <span className="relative block aspect-video overflow-hidden rounded-media bg-raised">
                    {/* YouTube's own thumbnail host — no API call, no key. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`https://img.youtube.com/vi/${v.key}/mqdefault.jpg`}
                      alt=""
                      className="h-full w-full object-cover transition-opacity group-hover:opacity-90"
                      loading="lazy"
                      decoding="async"
                    />
                    {/* Always there, not only on hover: on a phone there is no
                        hover, and it is what says this plays. */}
                    <span aria-hidden className="absolute inset-0 grid place-items-center rounded-media ring-1 ring-inset ring-line-strong">
                      <span className="grid size-10 place-items-center rounded-full bg-page/70 text-ink-0 ring-1 ring-inset ring-line-strong transition-colors group-hover:bg-page">
                        <Play className="ml-0.5 size-4 fill-current" />
                      </span>
                    </span>
                  </span>
                  <span className="mt-1.5 block line-clamp-2 text-xs leading-snug text-ink-300 transition-colors group-hover:text-ink-0">
                    {v.name}
                  </span>
                </button>
              ))}
            </div>
          </Rail>
        </div>
      ))}
    </div>
  );
}

/**
 * The player, the same dialog as the hero's trailer (detail/Trailer): on the
 * dark palette wherever the shelf sits, portalled to <body> so no band's
 * stacking context draws over it, Close takes focus, Escape or a tap outside
 * closes it, and two focus guards keep Tab inside — the player's own keys go
 * to YouTube, so Escape can't be heard from in there. Sized to the screen's
 * height too, so Close stays on screen with a phone on its side.
 */
function VideoDialog({ video, onClose }: { video: TmdbVideo; onClose: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    close.current?.focus();
    const unlock = lockScroll();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      unlock();
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={video.name}
      data-theme="dark"
      className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-page/95 px-4 py-4"
      onClick={onClose}
    >
      {/* Focus guards: wrapping out of either end comes back in at the other. */}
      <span tabIndex={0} aria-hidden onFocus={() => frame.current?.focus()} />
      <div className="w-full max-w-app" style={{ maxWidth: "min(var(--container-app, 72rem), calc((100dvh - 8rem) * 16 / 9))" }} onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex justify-end">
          <button
            ref={close}
            type="button"
            onClick={onClose}
            className="inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-medium text-ink-200 ring-1 ring-inset ring-line-strong hover:bg-hover hover:text-ink-0"
          >
            <X className="size-4" aria-hidden />
            Close
          </button>
        </div>
        <div className="aspect-video overflow-hidden rounded-media bg-raised">
          <iframe
            ref={frame}
            title={video.name}
            className="h-full w-full"
            src={`https://www.youtube.com/embed/${video.key}?autoplay=1`}
            allow="autoplay; encrypted-media; picture-in-picture"
            allowFullScreen
          />
        </div>
        <p className="mt-3 text-sm text-ink-300">{video.name}</p>
      </div>
      <span tabIndex={0} aria-hidden onFocus={() => close.current?.focus()} />
    </div>
  );
}
