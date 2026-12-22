"use client";

import { useMemo } from "react";
import TitleTalk from "@components/takes/TitleTalk";
import WeWatched from "@components/detail/WeWatched";
import TmdbReviews, { prepareReviews, type TmdbReview } from "@components/detail/TmdbReviews";

/** The busiest title measured carried 16 reviews; twelve is where a section stops being one. */
const REVIEW_MAX = 12;

/**
 * Takes on a film or a series (Main board): two columns. What people here
 * wrote, as serif quotes on white cards, with your own rating and words under
 * them; and what TMDB's reviewers wrote, as a plain ruled list. On a phone the
 * people come first.
 */
export default function TakesSection({
  itemId,
  itemType,
  itemName,
  posterPath,
  genres,
  isAuthenticated,
  reviews = [],
}: {
  itemId: string;
  itemType: "movie" | "tv";
  itemName: string;
  posterPath: string | null;
  genres: string[];
  isAuthenticated: boolean;
  reviews?: TmdbReview[];
}) {
  const hasReviews = useMemo(() => prepareReviews(reviews, REVIEW_MAX).length > 0, [reviews]);
  return (
    <section id="takes" aria-labelledby="takes-h" className="scroll-mt-24">
      <h2 id="takes-h" className="mb-3.5 font-display text-2xl text-ink-0 sm:mb-5 sm:text-3xl">
        Takes
      </h2>
      <div className={hasReviews ? "grid items-start gap-8 lg:grid-cols-2" : "max-w-read"}>
        <div className="min-w-0 space-y-4">
          <TitleTalk
            itemId={itemId}
            itemType={itemType}
            itemName={itemName}
            imageUrl={posterPath ? `https://image.tmdb.org/t/p/w342${posterPath}` : null}
            genres={genres}
            isAuthenticated={isAuthenticated}
          />
          <WeWatched itemId={itemId} itemType={itemType} itemName={itemName} posterPath={posterPath} />
        </div>
        {hasReviews && (
          <div className="min-w-0">
            <h3 className="mb-3.5 font-mono text-xs font-medium uppercase tracking-wider text-ink-500">From TMDB reviewers</h3>
            <TmdbReviews reviews={reviews} max={REVIEW_MAX} />
          </div>
        )}
      </div>
    </section>
  );
}
