"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import { Calendar } from "lucide-react";
import { releaseInfo } from "@/utils/releaseInfo";
import { useMediaInteraction } from "@/app/contextAPI/MediaInteractionProvider";
import { swrFetcher } from "@/utils/swrFetcher";

import { Section, TitleHero } from "@components/detail/TitleChrome";
import TitleIdentity, { movieIdentity } from "@components/detail/TitleIdentity";
import Availability from "@components/detail/Availability";
import TitleTalk from "@components/takes/TitleTalk";
import TheRoom from "@components/detail/TheRoom";
import WeWatched from "@components/detail/WeWatched";
import FranchiseStrip from "@components/detail/FranchiseStrip";
import { FilmGlance } from "@components/detail/AtAGlance";
import Trailer from "@components/detail/Trailer";
import { keyCrew } from "@components/detail/CrewBlock";
import TmdbReviews, { prepareReviews } from "@components/detail/TmdbReviews";
import { movieFacts } from "@components/detail/TitleFacts";
import TitleVitals from "@components/detail/TitleVitals";
import PageNav from "@components/detail/PageNav";
import WhyForYou from "@components/detail/WhyForYou";
import FacesYouKnow from "@components/detail/FacesYouKnow";
import FitsTonight from "@components/detail/FitsTonight";
import MakersShelf from "@components/detail/MakersShelf";
import MediaBand from "@components/detail/MediaBand";
import HowItCameOut from "@components/detail/HowItCameOut";
import CastSheet from "@components/detail/CastSheet";
import { usePeopleWork } from "@components/detail/usePeopleWork";
import { useQueryValue } from "@components/detail/useQueryFlag";
import Fold from "@components/ds/Fold";
import { useTitleShare } from "@components/ds/TitleActions";
import { useMounted } from "@/hooks/useMounted";
import { castReasons, collectionReasons, makerReason, type Reason } from "@/utils/title/forYou";
import type { CollectionResponse } from "@/app/api/collection/route";

/**
 * A film page (Main and FilmPhone boards).
 *
 * The hero is the decision — log it, save it, pass it, the trailer — and the
 * rest reads in the board's order: why this one is for you, the short of it
 * beside where to watch and whether it fits tonight, the watch order, the
 * faces you know, who made it, the footage in a dark band, the takes, how it
 * came out, and more like this with a reason on each (streamed in by the
 * page, below this component).
 *
 * Everything personal is computed here in the browser from marks the page
 * already has, plus edge-cached reads that are shared by every visitor (a
 * person's work, a collection). Nothing about you is in the cached HTML, and
 * the person lookups wait for first paint and a signed-in reader.
 */

/** The busiest title measured carried 16 reviews; twelve is where a section stops being one. */
const REVIEW_MAX = 12;

export default function MovieDetailClient({
  movie,
  directors = [],
  credits,
  trailer,
  videos = [],
  releaseDates = [],
  countryNames = [],
  backdrops = [],
  posters = [],
  keywords = [],
  collection = null,
  reviews = [],
}: any) {
  const { isAuthenticated, state } = useMediaInteraction();
  const sharing = useTitleShare({ itemId: String(movie.id), itemType: "movie", itemName: movie.title, imageUrl: movie.poster_path ?? null });
  const castParam = useQueryValue("cast");
  const [castOpen, setCastOpen] = useState(false);
  const sheetOpen = castOpen || castParam.value !== null;

  /**
   * Whether a film is "out yet" is read from the clock, and the server's clock
   * is not the reader's. The date comparison waits for mount.
   */
  const mounted = useMounted();

  const release = releaseInfo(movie.release_date);
  const inProduction = Boolean(movie.status && movie.status !== "Released");
  const showsNotice = inProduction || (mounted && release.isUpcoming);

  const backdropUrl = movie.backdrop_path ? `https://image.tmdb.org/t/p/w1280${movie.backdrop_path}` : null;
  const posterUrl = movie.poster_path ? `https://image.tmdb.org/t/p/w500${movie.poster_path}` : "/no-photo.svg";

  const cast = useMemo(() => credits?.cast ?? [], [credits]);
  const director = directors[0] ?? null;
  const current = useMemo(() => ({ id: Number(movie.id), type: "movie" as const }), [movie.id]);

  /** "Directed by", "Written by" — merged into one line when the same people did both. */
  const creditLines = useMemo(() => {
    const crew = credits?.crew ?? [];
    const by = (jobs: string[]) => {
      const seen = new Set<number>();
      return crew
        .filter((c: { id: number; job?: string }) => jobs.includes(c.job ?? ""))
        .filter((c: { id: number }) => (seen.has(c.id) ? false : (seen.add(c.id), true)))
        .map((c: { id: number; name: string }) => ({ id: c.id, name: c.name }));
    };
    const writers = by(["Screenplay", "Writer", "Story"]);
    const ids = (xs: { id: number }[]) => xs.map((x) => x.id).sort().join(",");
    if (directors.length > 0 && writers.length > 0 && ids(directors) === ids(writers)) {
      return [{ label: "Written and directed by", people: directors }];
    }
    return [
      directors.length > 0 ? { label: "Directed by", people: directors } : null,
      writers.length > 0 ? { label: "Written by", people: writers } : null,
    ].filter(Boolean) as { label: string; people: { id: number; name: string }[] }[];
  }, [credits, directors]);

  const directorWrote = !!director && (credits?.crew ?? []).some((c: { id: number; job?: string }) => c.id === director.id && ["Screenplay", "Writer", "Story"].includes(c.job ?? ""));

  const facts = useMemo(() => {
    const dropped = new Set(["released", "status"]);
    if (creditLines.length > 0) dropped.add("director");
    return movieFacts(movie, { directors, countryNames }).filter((f) => !dropped.has(f.key));
  }, [movie, directors, countryNames, creditLines]);

  const hasReviews = useMemo(() => prepareReviews(reviews, REVIEW_MAX).length > 0, [reviews]);

  // The people this page looks up: the director and the top-billed cast, at
  // most twelve, after first paint, and only for someone with marks to match.
  const lookupIds = useMemo(() => [director?.id, ...cast.map((c: { id: number }) => c.id)].filter((x): x is number => typeof x === "number"), [director, cast]);
  const { work, loaded } = usePeopleWork(lookupIds, mounted && isAuthenticated);
  const { data: saga } = useSWR<CollectionResponse>(mounted && isAuthenticated && collection?.id ? `/api/collection?id=${collection.id}` : null, swrFetcher, { revalidateOnFocus: false });

  const reasons = useMemo<Reason[]>(() => {
    if (!isAuthenticated || !mounted) return [];
    const today = new Date().toLocaleDateString("en-CA");
    const fromSaga = saga ? collectionReasons(saga.parts, current.id, state, today) : [];
    const prev = fromSaga.find((r) => r.key === "saga-prev");
    const next = fromSaga.find((r) => r.key === "saga-next");
    const maker = director ? makerReason(director, work.get(director.id), state, current, "director") : null;
    const faces = castReasons(cast.slice(0, 8), work, state, current, 2);
    return [prev, maker, faces[0], next, faces[1]].filter((r): r is Reason => !!r).slice(0, 4);
  }, [isAuthenticated, mounted, saga, current, state, director, work, cast]);

  const crewKey = useMemo(() => keyCrew(credits?.crew), [credits]);
  const hasMedia = videos.length > 0 || backdrops.length > 0 || posters.length > 0;
  const year = movie.release_date ? String(movie.release_date).slice(0, 4) : null;

  const links = [
    collection?.id ? { id: "watch-order", label: "Watch order" } : null,
    cast.length > 0 ? { id: "faces", label: isAuthenticated ? "Faces you know" : "Cast" } : null,
    { id: "makers", label: "Who made it" },
    hasMedia ? { id: "media", label: "Trailers and stills" } : null,
    { id: "takes", label: "Takes" },
    releaseDates.length > 0 ? { id: "release", label: "Release" } : null,
    { id: "more", label: "More like this" },
  ].filter((l): l is { id: string; label: string } => !!l);

  return (
    <div className="bg-page">
      {sharing.sheet}

      <TitleHero
        compactOnPhone
        backdropUrl={backdropUrl}
        posterUrl={posterUrl}
        title={movie.title}
        aside={trailer ? <Trailer videoKey={trailer.key} title={movie.title} /> : null}
      >
        <TitleIdentity
          kind="movie"
          view={movieIdentity(movie, releaseDates)}
          onShare={sharing.share}
          creditLines={creditLines}
          notice={
            showsNotice ? (
              <p className="mt-3 flex items-start gap-2 text-sm text-ink-0">
                <Calendar className="mt-0.5 size-4 shrink-0 text-ink-400" aria-hidden />
                <span>
                  {release.full ? `In cinemas ${release.full}` : "Release date to be announced"}
                  {inProduction && <span className="text-ink-500"> · {movie.status}</span>}
                </span>
              </p>
            ) : null
          }
        />
      </TitleHero>

      <PageNav links={links} />

      <div className="mx-auto max-w-app space-y-12 px-4 pb-12 pt-8 sm:px-6 sm:pt-10 lg:px-8">
        <WhyForYou reasons={reasons} heading="Why this one, for you" />

        <div className="grid grid-cols-1 gap-10 lg:grid-cols-3 lg:gap-8">
          <div className="min-w-0 space-y-10 lg:col-span-2">
            <FilmGlance movie={movie} keywords={keywords} collection={collection} countryNames={countryNames} />
            {collection?.id && (
              <section id="watch-order" aria-labelledby="watch-order-h" className="scroll-mt-24">
                <h2 id="watch-order-h" className="mb-4 font-display text-2xl text-ink-0 sm:text-3xl">
                  Watch order{collection.name ? `: ${collection.name.replace(/ Collection$/, "")}` : ""}
                </h2>
                <FranchiseStrip collection={collection} currentId={movie.id} bare />
              </section>
            )}
          </div>
          <aside aria-label="Watching it" className="min-w-0 space-y-6">
            <Section title="Where to watch">
              <Availability mediaId={movie.id} mediaType="movie" compact />
            </Section>
            <FitsTonight runtime={movie.runtime} />
            <TheRoom itemId={movie.id} itemType="movie" />
          </aside>
        </div>

        <FacesYouKnow
          cast={cast}
          current={current}
          work={work}
          loaded={loaded}
          marks={state}
          signedIn={isAuthenticated}
          onOpenCast={() => setCastOpen(true)}
        />

        <MakersShelf
          person={director ? { id: director.id, name: director.name, profile_path: director.profile_path ?? null } : null}
          role="director"
          credit={directorWrote ? "Directed and wrote it" : "Directed it"}
          current={current}
          work={director ? work.get(director.id) : undefined}
          marks={state}
          signedIn={isAuthenticated}
          crew={crewKey}
        />
      </div>

      <MediaBand title={movie.title} videos={videos} backdrops={backdrops} posters={posters} />

      <div className="mx-auto max-w-app space-y-12 px-4 pb-16 pt-12 sm:px-6 lg:px-8">
        <section id="takes" aria-labelledby="takes-h" className="scroll-mt-24 space-y-6">
          <h2 id="takes-h" className="font-display text-2xl text-ink-0 sm:text-3xl">
            Takes
          </h2>
          <TitleTalk
            itemId={String(movie.id)}
            itemType="movie"
            itemName={movie.title}
            imageUrl={movie.poster_path ? `https://image.tmdb.org/t/p/w342${movie.poster_path}` : null}
            genres={(movie.genres ?? []).map((g: { name: string }) => g.name)}
            isAuthenticated={isAuthenticated}
          />
          <WeWatched itemId={String(movie.id)} itemType="movie" itemName={movie.title} posterPath={movie.poster_path ?? null} />
          {hasReviews && (
            <Fold title="From TMDB reviewers" count={reviews.length}>
              <TmdbReviews reviews={reviews} max={REVIEW_MAX} />
            </Fold>
          )}
        </section>

        <HowItCameOut releaseDates={releaseDates}>
          <TitleVitals genres={movie.genres ?? []} facts={facts} keywords={keywords} mediaType="movie" />
        </HowItCameOut>
      </div>

      <CastSheet
        open={sheetOpen}
        onClose={() => {
          setCastOpen(false);
          castParam.clear();
        }}
        type="movie"
        id={current.id}
        title={movie.title}
        year={year}
        work={work}
        marks={state}
        signedIn={isAuthenticated}
        hideCounts={false}
      />
    </div>
  );
}
