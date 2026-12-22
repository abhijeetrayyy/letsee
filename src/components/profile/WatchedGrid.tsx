"use client";

import { formatStars } from "@/utils/ratingScale";
import Link from "@components/ui/AppLink";
import TitleCard from "@components/ds/TitleCard";
import { LoaderCircle } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import useSWRInfinite from "swr/infinite";
import { fetchWatchedPage, type WatchedPage } from "@/lib/db/profileGrid";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { SwrFetchError } from "@/utils/swrFetcher";
import { getPosterUrl } from "@/utils/imageUrl";

function formatWatchedDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return "";
  }
}

const genreList = [
  "Action",
  "Adventure",
  "Animation",
  "Comedy",
  "Crime",
  "Documentary",
  "Drama",
  "Family",
  "Fantasy",
  "History",
  "Horror",
  "Music",
  "Mystery",
  "Romance",
  "Science Fiction",
  "TV Movie",
  "Thriller",
  "War",
  "Western",
  "Action & Adventure",
  "Reality",
  "Sci-Fi & Fantasy",
  "Soap",
  "War & Politics",
];

/**
 * Straight to Postgres. `/api/UserWatchedPagination` was a **POST**, which no
 * CDN caches and every scroll paid for — a function invocation per page of a
 * grid whose rows RLS scopes to what this viewer may see anyway. See
 * `@/lib/db/profileGrid` for what the visibility read is still doing there.
 */
export default function WatchedGrid({
  userId,
  isOwner = false,
  days = true,
  preview,
}: {
  userId: string;
  isOwner?: boolean;
  /** Whether this viewer may see the day each was watched (the diary switch). */
  days?: boolean;
  /** Show this many first, with "Show all" for the rest (the profile, open by default). */
  preview?: number;
}) {
  const [expanded, setExpanded] = useState(!preview);
  const { user } = useAuth();
  const viewerId = user?.id ?? null;
  const [genreFilter, setGenreFilter] = useState<string | null>(null);
  const [activeType, setActiveType] = useState<string | undefined>(undefined);

  const getKey = (
    pageIndex: number,
    previousPageData: WatchedPage | null,
  ): [string, number, string | null, string | undefined] | null => {
    if (previousPageData && previousPageData.data.length === 0) return null;
    return [userId, pageIndex + 1, genreFilter, activeType];
  };

  const { data, error, size, setSize, isLoading, isValidating, mutate } =
    useSWRInfinite<WatchedPage>(getKey, (key) => {
      const [ownerId, page, genre, itemType] = key as [
        string,
        number,
        string | null,
        string | undefined,
      ];
      return fetchWatchedPage(ownerId, viewerId, page, genre, itemType);
    });

  // Back to one page when a filter changes — not on mount, where it only
  // fetched page one a second time. The grid is open on every profile visit
  // now, so that duplicate would be paid on every one.
  const lastFilter = useRef({ genreFilter, activeType });
  useEffect(() => {
    if (lastFilter.current.genreFilter === genreFilter && lastFilter.current.activeType === activeType) return;
    lastFilter.current = { genreFilter, activeType };
    setSize(1);
  }, [genreFilter, activeType, setSize]);

  const memoizedMovies = useMemo(
    () => (data ? data.flatMap((p) => p.data) : []),
    [data],
  );
  const totalItems = data?.[0]?.totalItems ?? 0;
  const shown = expanded || !preview ? memoizedMovies : memoizedMovies.slice(0, preview);
  const loading = isLoading;
  const loadingMore = isValidating && size > 1;
  const hasMore = expanded && memoizedMovies.length < totalItems;
  const clipped = !expanded && !!preview && totalItems > preview;

  const handlePageChange = useCallback(() => {
    if (hasMore && !loadingMore) {
      setSize((prev) => prev + 1);
    }
  }, [hasMore, loadingMore, setSize]);

  const handleGenreFilter = useCallback((genre: string) => {
    setGenreFilter(genre);
  }, []);

  const handleClearFilter = useCallback(() => {
    setGenreFilter(null);
  }, []);

  const chip = (on: boolean) =>
    `inline-flex h-9 shrink-0 items-center rounded-full px-3.5 text-sm font-medium transition-colors ${
      on ? "bg-action text-on-action" : "text-ink-300 ring-1 ring-inset ring-line-input hover:bg-hover hover:text-ink-0"
    }`;

  return (
    <div className="space-y-6">
      {/* Filters: the kind as pills, as the series list does (ProfileTvProgress), the genre as a select. */}
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Films or series" className="flex gap-2">
          {[
            { id: undefined, label: "All" },
            { id: "movie", label: "Films" },
            { id: "tv", label: "Series" },
          ].map((type) => (
            <button
              key={type.label}
              type="button"
              aria-pressed={activeType === type.id}
              onClick={() => setActiveType(type.id)}
              className={chip(activeType === type.id)}
            >
              {type.label}
            </button>
          ))}
        </div>

        <label>
          <span className="sr-only">Genre</span>
          <select
            value={genreFilter ?? ""}
            onChange={(e) => {
              if (e.target.value) {
                handleGenreFilter(e.target.value);
              } else {
                handleClearFilter();
              }
            }}
            className="h-9 rounded-control bg-raised px-3 text-sm text-ink-0 ring-1 ring-inset ring-line-input focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <option value="">Any genre</option>
            {genreList.map((genre) => (
              <option key={genre} value={genre}>
                {genre}
              </option>
            ))}
          </select>
        </label>

        {genreFilter && (
          <button type="button" onClick={handleClearFilter} className="btn-ghost min-h-9">
            Clear the genre
          </button>
        )}
      </div>

      {/* The grid's own shape while the first page is on its way. */}
      {loading && memoizedMovies.length === 0 && (
        <div role="status" aria-busy="true" aria-label="Loading what's been watched" className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
          {Array.from({ length: preview ?? 12 }, (_, i) => (
            <div key={i} aria-hidden className="min-w-0">
              <div className="aspect-2/3 w-full rounded-media bg-hover" />
              <div className="mt-2 h-3.5 w-4/5 rounded-full bg-hover" />
              <div className="mt-1.5 h-3 w-1/2 rounded-full bg-hover" />
            </div>
          ))}
        </div>
      )}
      {!loading && error && memoizedMovies.length === 0 && (
        <p className="text-sm text-ink-400">
          {isOwner ? "Your watched list didn't load." : "This watched list didn't load."}{" "}
          <button type="button" onClick={() => void mutate()} className="font-medium text-ink-0 underline decoration-line-input underline-offset-4">
            Try again
          </button>
        </p>
      )}
      {!loading && !error && memoizedMovies.length === 0 ? (
        <div className="w-full py-2">
          {isOwner && !genreFilter && !activeType ? (
            // Empty, yours: the two ways it fills, as taps (docs/IDEAS_2026-10.md §1.4).
            <div className="grid gap-3 text-sm text-ink-400">
              <p>Nothing watched yet. Find a film or series you&apos;ve seen and log it; one you saw years ago counts.</p>
              <div className="flex flex-wrap gap-2">
                <Link href="/app/search" className="btn-primary min-h-11">
                  Find something you&apos;ve seen
                </Link>
                <Link href="/app/import" className="btn-secondary min-h-11">
                  Bring your history in
                </Link>
              </div>
            </div>
          ) : (
            <p className="text-sm text-ink-500">
              {genreFilter || activeType ? "Nothing watched under that filter." : "Nothing watched here yet."}
              {(genreFilter || activeType) && (
                <>
                  {" "}
                  <button
                    type="button"
                    onClick={() => {
                      setGenreFilter(null);
                      setActiveType(undefined);
                    }}
                    className="font-medium text-ink-0 underline decoration-line-input underline-offset-4"
                  >
                    Show everything
                  </button>
                </>
              )}
            </p>
          )}
        </div>
      ) : !loading && !error ? (
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3">
          {shown.map((item: any) => {
            const tvStatusLabels: Record<string, string> = {
              watchlist: "Watch later",
              watching: "Watching",
              watched: "Watched",
              on_hold: "On hold",
              dropped: "Dropped",
            };
            const tvStatusLabel =
              item.item_type === "tv" && typeof item.tv_status === "string"
                ? (tvStatusLabels[item.tv_status] ?? item.tv_status)
                : null;
            // One quiet line: when, your stars, and for a series where it stands
            // if it isn't simply finished. On your own profile every card is
            // watched, so no mark; on someone else's, each poster carries
            // yours — seeing what they've watched is how you log your own.
            const line = [
              days && item.watched_at ? formatWatchedDate(item.watched_at) : null,
              item.score != null ? formatStars(item.score) : null,
              tvStatusLabel && tvStatusLabel !== "Watched" ? tvStatusLabel : null,
            ]
              .filter(Boolean)
              .join(" · ");
            return (
              <TitleCard
                key={`${item.item_type}:${item.item_id}`}
                id={item.item_id}
                title={item.item_name}
                mediaType={item.item_type}
                imageUrl={
                  item.item_adult
                    ? "/pixeled.webp"
                    : item.image_url
                      ? getPosterUrl(item.image_url, "w185")
                      : null
                }
                adult={item.item_adult}
                role={line || null}
                hideState={isOwner}
              />
            );
          })}

        </div>
      ) : null}
      {clipped && (
        <button type="button" onClick={() => setExpanded(true)} className="btn-secondary min-h-11 w-full">
          Show all <span className="font-mono tabular-nums">{totalItems.toLocaleString("en-GB")}</span>
        </button>
      )}
      {hasMore && (
        <button
          type="button"
          onClick={handlePageChange}
          disabled={loadingMore}
          aria-busy={loadingMore || undefined}
          className="btn-secondary min-h-11 w-full disabled:opacity-60"
        >
          {loadingMore && <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />}
          Show more
        </button>
      )}
    </div>
  );
}
