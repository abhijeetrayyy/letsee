"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import { Calendar, Send } from "lucide-react";
import { releaseInfo } from "@/utils/releaseInfo";
import { useMediaInteraction } from "@/app/contextAPI/MediaInteractionProvider";
import { swrFetcher } from "@/utils/swrFetcher";

import { TitleHero } from "@components/detail/TitleChrome";
import TitleIdentity, { movieIdentity } from "@components/detail/TitleIdentity";
import PeopleMarked from "@components/detail/PeopleMarked";
import Availability from "@components/detail/Availability";
import TakesSection from "@components/takes/TakesSection";
import TheRoom from "@components/detail/TheRoom";
import FranchiseStrip from "@components/detail/FranchiseStrip";
import { FilmGlance } from "@components/detail/AtAGlance";
import BeforeYouPlay from "@components/detail/BeforeYouPlay";
import Trailer from "@components/detail/Trailer";
import { keyCrew } from "@components/detail/CrewBlock";
import { movieFacts } from "@components/detail/TitleFacts";
import TitleVitals from "@components/detail/TitleVitals";
import PageNav from "@components/detail/PageNav";
import WhyForYou, { type ShownReason } from "@components/detail/WhyForYou";
import FacesYouKnow from "@components/detail/FacesYouKnow";
import FitsTonight from "@components/detail/FitsTonight";
import TonightButton from "@components/detail/TonightButton";
import { heroCredits, sagaName } from "@components/detail/titleWords";
import MakersShelf from "@components/detail/MakersShelf";
import MediaBand from "@components/detail/MediaBand";
import HowItCameOut from "@components/detail/HowItCameOut";
import CastSheet from "@components/detail/CastSheet";
import { usePeopleWork } from "@components/detail/usePeopleWork";
import { useQueryValue } from "@components/detail/useQueryFlag";
import SaveContext from "@components/buttons/SaveContext";
import PhoneBar from "@components/ds/PhoneBar";
import TitleActions, { heroButtonBare, useTitleShare } from "@components/ds/TitleActions";
import { useMounted } from "@/hooks/useMounted";
import { getPosterUrl } from "@/utils/imageUrl";
import { castReasons, collectionReasons, isSeen, makerReason, numberWord } from "@/utils/title/forYou";
import type { CollectionResponse } from "@/app/api/collection/route";

/**
 * A film page (Main and FilmPhone boards).
 *
 * The hero is the decision — save it, log it, pass it, the trailer — and the
 * rest reads in the board's order: why this one is for you, the short of it
 * and what to know before you press play beside where to watch and whether it
 * fits tonight, the watch order, the faces you know, who made it, the footage
 * in a dark band, the takes, how it came out, and more like this with a reason
 * on each (streamed in by the page, as `children`).
 *
 * On a phone the two columns come apart and their pieces take the phone
 * board's order, from one set of markup (`contents`, and an `order` on each).
 *
 * Everything personal is computed here in the browser from marks the page
 * already has, plus edge-cached reads that are shared by every visitor (a
 * person's work, a collection). Nothing about you is in the cached HTML, and
 * the person lookups wait for first paint and a signed-in reader.
 */

/** Where to watch and Does it fit tonight are two cards beside the film, and one card on a phone. */
const JOINED = "p-4 lg:rounded-card lg:bg-raised lg:p-5 lg:ring-1 lg:ring-inset lg:ring-line";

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
  children,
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

  const cast = useMemo(() => credits?.cast ?? [], [credits]);
  const director = directors[0] ?? null;
  const current = useMemo(() => ({ id: Number(movie.id), type: "movie" as const }), [movie.id]);
  const genreNames = useMemo(() => (movie.genres ?? []).map((g: { name: string }) => g.name) as string[], [movie.genres]);
  const imageUrl = movie.poster_path ? getPosterUrl(movie.poster_path, "w342") : null;

  const creditLines = useMemo(() => heroCredits(credits?.crew, { label: "Directed by", people: directors }), [credits, directors]);
  const directorWrote = !!director && (credits?.crew ?? []).some((c: { id: number; job?: string }) => c.id === director.id && ["Screenplay", "Writer", "Story"].includes(c.job ?? ""));

  const facts = useMemo(() => {
    const dropped = new Set(["released", "status"]);
    if (creditLines.length > 0) dropped.add("director");
    return movieFacts(movie, { directors, countryNames }).filter((f) => !dropped.has(f.key));
  }, [movie, directors, countryNames, creditLines]);

  // The people this page looks up: the director and the top-billed cast, at
  // most twelve, after first paint, and only for someone with marks to match.
  const lookupIds = useMemo(() => [director?.id, ...cast.map((c: { id: number }) => c.id)].filter((x): x is number => typeof x === "number"), [director, cast]);
  const { work, loaded } = usePeopleWork(lookupIds, mounted && isAuthenticated);

  // Edge-cached and the same for everyone: the line over the title, the watch
  // order and "it's part two of three" all read it.
  const { data: saga, error: sagaError } = useSWR<CollectionResponse>(collection?.id ? `/api/collection?id=${collection.id}` : null, swrFetcher, { revalidateOnFocus: false });
  // A collection of one is the same fact the page already states.
  const parts = saga && saga.parts.length > 1 && saga.parts.some((p) => p.id === current.id) ? saga.parts : null;
  const hasSaga = !!parts || (!!collection?.id && !saga && !sagaError);
  const part = parts ? parts.findIndex((p) => p.id === current.id) + 1 : 0;
  const kicker = part > 0 && parts ? `Film · Part ${numberWord(part)} of ${numberWord(parts.length)}` : "Film";

  const reasons = useMemo<ShownReason[]>(() => {
    if (!isAuthenticated || !mounted) return [];
    const today = new Date().toLocaleDateString("en-CA");
    const ordered = parts ? collectionReasons(parts, current.id, state, today) : [];
    const before = parts ? parts[parts.findIndex((p) => p.id === current.id) - 1] : undefined;
    const prev = ordered.find((r) => r.key === "saga-prev");
    const next = ordered.find((r) => r.key === "saga-next");
    const maker = director ? makerReason(director, work.get(director.id), state, current, "director") : null;
    const faces = castReasons(cast.slice(0, 8), work, state, current, 2);
    return [
      prev && { ...prev, seen: !!before && isSeen(state, "movie", before.id) },
      // About the director, so their face rather than one of their posters.
      maker && (director?.profile_path ? { ...maker, image: { kind: "profile" as const, path: director.profile_path as string } } : maker),
      faces[0],
      next,
      faces[1],
    ]
      .filter((r): r is ShownReason => !!r)
      .slice(0, 4);
  }, [isAuthenticated, mounted, parts, current, state, director, work, cast]);

  const crewKey = useMemo(() => keyCrew(credits?.crew), [credits]);
  const hasMedia = videos.length > 0 || backdrops.length > 0 || posters.length > 0;
  const year = movie.release_date ? String(movie.release_date).slice(0, 4) : null;
  const sagaWords = sagaName(saga?.name ?? collection?.name);

  const links = [
    reasons.length > 0 ? { id: "for-you", label: "For you" } : null,
    hasSaga ? { id: "watch-order", label: "Watch order" } : null,
    cast.length > 0 ? { id: "faces", label: isAuthenticated ? "Faces you know" : "Cast" } : null,
    { id: "makers", label: "Who made it" },
    hasMedia ? { id: "media", label: "Trailers and stills" } : null,
    { id: "takes", label: "Takes" },
    releaseDates.length > 0 ? { id: "release", label: "Release" } : null,
    { id: "more", label: "More like this" },
  ].filter((l): l is { id: string; label: string } => !!l);

  const remember = <SaveContext itemId={String(movie.id)} itemType="movie" itemName={movie.title} imageUrl={imageUrl} genres={genreNames} />;

  return (
    // Both bars stay while you read, so whatever a link lands on clears the two of them.
    <div className="min-h-screen bg-page md:[&_[id]]:scroll-mt-34">
      {sharing.sheet}
      {isAuthenticated && (
        <PhoneBar>
          <button type="button" onClick={sharing.share} aria-label="Pass to someone" className="bar-disc grid size-11 place-items-center rounded-full text-ink-0 transition-colors hover:bg-hover">
            <Send className="size-4.5" aria-hidden />
          </button>
        </PhoneBar>
      )}

      <TitleHero
        backdropPath={movie.backdrop_path ?? null}
        posterPath={movie.poster_path ?? null}
        actions={
          <TitleActions
            itemId={String(movie.id)}
            itemType="movie"
            itemName={movie.title}
            posterPath={movie.poster_path ?? null}
            genres={genreNames}
            adult={movie.adult ?? false}
            onPass={sharing.share}
            trailer={trailer ? <Trailer videoKey={trailer.key} title={movie.title} className={heroButtonBare} /> : null}
          />
        }
        foot={<PeopleMarked itemId={String(movie.id)} itemType="movie" />}
      >
        <TitleIdentity
          kind="movie"
          view={movieIdentity(movie, releaseDates)}
          kicker={kicker}
          creditLines={creditLines}
          notice={
            showsNotice ? (
              <p className="flex items-start gap-2 text-sm text-ink-0">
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

      <PageNav links={links} sticky />

      <div className="mx-auto flex w-full max-w-app flex-col gap-10 px-gutter pb-12 pt-7 md:gap-14 md:pb-16 md:pt-12 lg:gap-18">
        <WhyForYou reasons={reasons} heading="Why this one, for you" personal className="max-lg:order-1" />

        <div className="contents lg:flex lg:items-start lg:gap-10">
          <div className="contents lg:flex lg:min-w-0 lg:flex-1 lg:flex-col lg:gap-14">
            {/* The phone board has no room for it up here: there it comes after your people. */}
            <FilmGlance movie={movie} keywords={keywords} countryNames={countryNames} className="max-lg:order-7" />
            <BeforeYouPlay
              movie={movie}
              keywords={keywords}
              releaseDates={releaseDates}
              parts={parts}
              seen={mounted && isAuthenticated ? (id) => isSeen(state, "movie", id) : null}
              className="max-lg:order-5"
            />
            {hasSaga && (
              <section id="watch-order" aria-labelledby="watch-order-h" className="scroll-mt-24 max-lg:order-3">
                <h2 id="watch-order-h" className="mb-4 font-display text-2xl text-ink-0">
                  Watch order{sagaWords && <span className="hidden md:inline">: {sagaWords}</span>}
                </h2>
                {parts ? (
                  <FranchiseStrip parts={parts} currentId={current.id} />
                ) : (
                  <div aria-hidden className="grid grid-cols-3 gap-2.5 md:gap-4">
                    {[0, 1, 2].map((i) => (
                      <div key={i} className="aspect-2/3 rounded-card bg-raised md:aspect-auto md:h-31" />
                    ))}
                  </div>
                )}
              </section>
            )}
            {/* Without a watch order this side is the short one, so the last card of the other joins it. */}
            {!hasSaga && <div className="empty:hidden max-lg:order-7">{remember}</div>}
          </div>
          <aside aria-label="Watching it" className="contents lg:flex lg:w-85 lg:shrink-0 lg:flex-col lg:gap-4">
            <div className="rounded-card bg-raised ring-1 ring-inset ring-line max-lg:order-2 lg:contents">
              <Availability mediaId={movie.id} mediaType="movie" className={JOINED} />
              <FitsTonight
                runtime={movie.runtime}
                released={!inProduction && !(mounted && release.isUpcoming)}
                action={<TonightButton itemId={String(movie.id)} itemName={movie.title} imageUrl={imageUrl} genres={genreNames} adult={movie.adult ?? false} />}
                className={`${JOINED} max-lg:border-t max-lg:border-line`}
              />
            </div>
            <div className="empty:hidden max-lg:order-6">
              <TheRoom itemId={movie.id} itemType="movie" />
            </div>
            {hasSaga && <div className="empty:hidden max-lg:order-7">{remember}</div>}
          </aside>
        </div>

        <div className="empty:hidden max-lg:order-4">
          <FacesYouKnow
            cast={cast}
            current={current}
            work={work}
            loaded={loaded}
            marks={state}
            signedIn={isAuthenticated}
            onOpenCast={() => setCastOpen(true)}
          />
        </div>

        <div className="empty:hidden max-lg:order-8">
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
      </div>

      <MediaBand title={movie.title} videos={videos} backdrops={backdrops} posters={posters} />

      <div className="mx-auto max-w-app flex flex-col gap-10 px-gutter pb-12 pt-10 md:gap-14 md:pb-16 md:pt-14 lg:gap-18 lg:pt-18">
        <TakesSection
          itemId={String(movie.id)}
          itemType="movie"
          itemName={movie.title}
          posterPath={movie.poster_path ?? null}
          genres={genreNames}
          isAuthenticated={isAuthenticated}
          reviews={reviews}
        />

        <HowItCameOut releaseDates={releaseDates}>
          <TitleVitals facts={facts} mediaType="movie" />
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

      {children}
    </div>
  );
}
