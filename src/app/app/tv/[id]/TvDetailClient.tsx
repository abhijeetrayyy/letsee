"use client";

import { useMemo, useState } from "react";
import { Clock } from "lucide-react";
import { releaseInfo } from "@/utils/releaseInfo";
import { useMediaInteraction } from "@/app/contextAPI/MediaInteractionProvider";
import { useCountry } from "@/app/contextAPI/countryContext";
import type { MediaStatus } from "@/app/contextAPI/userPrefrence";

import { Section, TitleHero } from "@components/detail/TitleChrome";
import TitleIdentity, { tvIdentity } from "@components/detail/TitleIdentity";
import { SeriesGlance } from "@components/detail/AtAGlance";
import Trailer from "@components/detail/Trailer";
import Availability from "@components/detail/Availability";
import TitleTalk from "@components/takes/TitleTalk";
import TheRoom from "@components/detail/TheRoom";
import WeWatched from "@components/detail/WeWatched";
import { keyCrew } from "@components/detail/CrewBlock";
import TmdbReviews, { prepareReviews } from "@components/detail/TmdbReviews";
import { tvFacts } from "@components/detail/TitleFacts";
import TitleVitals from "@components/detail/TitleVitals";
import PageNav from "@components/detail/PageNav";
import WhyForYou from "@components/detail/WhyForYou";
import FacesYouKnow from "@components/detail/FacesYouKnow";
import MakersShelf from "@components/detail/MakersShelf";
import MediaBand from "@components/detail/MediaBand";
import CastSheet from "@components/detail/CastSheet";
import { usePeopleWork } from "@components/detail/usePeopleWork";
import { useQueryValue } from "@components/detail/useQueryFlag";
import Fold from "@components/ds/Fold";
import EpisodeManagementModal from "@components/tv/EpisodeManagementModal";
import SeasonMap, { useSeasonMap } from "@components/tv/SeasonMap";
import SeriesEpisodes from "@components/tv/SeriesEpisodes";
import YourPace from "@components/tv/YourPace";
import UpNextCard from "@components/tv/UpNextCard";
import ShieldSwitch from "@components/tv/ShieldSwitch";
import { useEpisodeShield } from "@components/tv/useEpisodeShield";
import { useTitleShare } from "@components/ds/TitleActions";
import { useMounted } from "@/hooks/useMounted";
import { castReasons, climbReason, makerReason, type Reason } from "@/utils/title/forYou";
import { seasonNamedIn } from "@/utils/title/spoilers";

/**
 * A series page (Series and SeriesPhone boards): a place you're inside of.
 *
 * Under the hero: what's up next for you, why it's worth carrying on, the
 * season map beside your pace and a recap of only what you've seen, the
 * episodes with season tabs (this replaced the season page), the faces you
 * know, who made it, the footage, the takes and the details.
 *
 * The spoiler shield (useSpoilerShield, migration 129) runs through all of
 * it: future titles, stills, synopses, ratings, cast episode counts and
 * trailers for seasons ahead stay hidden while it's up, decided by your own
 * marks. The switch in the section bar lifts it for this visit.
 */

const REVIEW_MAX = 12;

type SeasonRow = { season_number: number; episode_count: number; name?: string | null; air_date?: string | null };

export default function TvDetailClient({
  show,
  credits,
  cast = [],
  trailer,
  videos = [],
  contentRatings = [],
  backdrops = [],
  posters = [],
  keywords = [],
  seasons = [],
  createdBy = [],
  countryNames = [],
  reviews = [],
}: any) {
  const { isAuthenticated, state } = useMediaInteraction();
  const { country } = useCountry();

  const [markWatchedOpen, setMarkWatchedOpen] = useState(false);
  const [pendingStatus, setPendingStatus] = useState<MediaStatus | null>(null);
  const sharing = useTitleShare({ itemId: String(show.id), itemType: "tv", itemName: show.name, imageUrl: show.poster_path ?? null });
  const castParam = useQueryValue("cast");
  const seasonParam = useQueryValue("season");
  const [castOpen, setCastOpen] = useState(false);
  const sheetOpen = castOpen || castParam.value !== null;

  const mounted = useMounted();
  const firstAir = releaseInfo(show.first_air_date);
  const premiereAhead = mounted && firstAir.isUpcoming && Boolean(firstAir.full);

  const backdropUrl = show.backdrop_path ? `https://image.tmdb.org/t/p/w1280${show.backdrop_path}` : null;
  const posterUrl = show.poster_path ? `https://image.tmdb.org/t/p/w500${show.poster_path}` : "/no-photo.svg";

  const showId = String(show.id);
  const current = useMemo(() => ({ id: Number(show.id), type: "tv" as const }), [show.id]);
  const lastAired = useMemo(
    () => (show.last_episode_to_air ? { s: show.last_episode_to_air.season_number, e: show.last_episode_to_air.episode_number } : null),
    [show.last_episode_to_air],
  );
  const regular: SeasonRow[] = useMemo(() => (seasons as SeasonRow[]).filter((s) => s.season_number > 0 && (s.episode_count ?? 0) > 0), [seasons]);
  const infos = useMemo(() => regular.map((s) => ({ season_number: s.season_number, episode_count: s.episode_count })), [regular]);
  const listed: SeasonRow[] = useMemo(() => (seasons as SeasonRow[]).filter((s) => (s.episode_count ?? 0) > 0), [seasons]);

  const shield = useEpisodeShield(showId, infos, lastAired);
  const { seasons: map } = useSeasonMap(showId, mounted);
  const lastWatchedAt = shield.lastWatchedAt;

  // The season the episode list opens on: the address (an old season link),
  // else the season of your next episode, else where you stopped, else the first.
  const [picked, setPicked] = useState<number | null>(null);
  const fromParam = seasonParam.value !== null && /^\d+$/.test(seasonParam.value) ? Number(seasonParam.value) : null;
  const [settled, setSettled] = useState<number | null>(null);
  if (settled === null && shield.ready) setSettled(shield.next?.s ?? shield.place?.s ?? regular[0]?.season_number ?? listed[0]?.season_number ?? 1);
  const activeSeason = picked ?? fromParam ?? settled ?? regular[0]?.season_number ?? 1;
  const pickSeason = (s: number, scroll = true) => {
    setPicked(s);
    if (scroll) document.getElementById("episodes")?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  };

  const creditLines = useMemo(
    () => (createdBy.length > 0 ? [{ label: "Created by", people: createdBy.map((c: { id: number; name: string }) => ({ id: c.id, name: c.name })) }] : []),
    [createdBy],
  );
  const facts = useMemo(
    () => tvFacts(show, { createdBy, countryNames }).filter((f) => f.key !== "next-episode" && f.key !== "status" && !(creditLines.length > 0 && f.key === "created-by")),
    [show, createdBy, countryNames, creditLines],
  );
  const hasReviews = useMemo(() => prepareReviews(reviews, REVIEW_MAX).length > 0, [reviews]);

  const creator = createdBy[0] ?? null;
  const faces = useMemo(
    () => (cast as { id: number; name: string; character?: string; profile_path?: string | null; episodeCount?: number }[]).map((c) => ({ ...c, character: c.character ?? null })),
    [cast],
  );
  const lookupIds = useMemo(() => [creator?.id, ...faces.map((c) => c.id)].filter((x): x is number => typeof x === "number"), [creator, faces]);
  const { work, loaded } = usePeopleWork(lookupIds, mounted && isAuthenticated);

  const reasons = useMemo<Reason[]>(() => {
    if (!mounted) return [];
    const climb = climbReason(map);
    if (!isAuthenticated) return climb ? [climb] : [];
    const people = castReasons(faces.slice(0, 8), work, state, current, 3);
    const maker = creator ? makerReason(creator, work.get(creator.id), state, current, "creator") : null;
    return [people[0], people[1], maker, people[2], climb].filter((r): r is Reason => !!r).slice(0, 4);
  }, [mounted, map, isAuthenticated, faces, work, state, current, creator]);

  const crewKey = useMemo(() => keyCrew(credits?.crew, createdBy), [credits, createdBy]);

  // The hero's trailer follows the shield too: a trailer named for a season
  // past yours gives way to one that isn't, or to none.
  const heroTrailer = useMemo(() => {
    const from = shield.hiddenFromSeason;
    const ahead = (v: { name?: string } | null | undefined) => {
      const n = v?.name ? seasonNamedIn(v.name) : null;
      return from !== null && n !== null && n >= from;
    };
    if (!trailer || !ahead(trailer)) return trailer ?? null;
    return (videos as { key: string; name?: string; site?: string; type?: string }[]).find((v) => v.site === "YouTube" && (v.type === "Trailer" || v.type === "Teaser") && !ahead(v)) ?? null;
  }, [trailer, videos, shield.hiddenFromSeason]);
  const started = shield.watched.size > 0;
  const ratingRows = useMemo(() => {
    const by = new Map((contentRatings as { iso_3166_1?: string; rating?: string }[]).filter((r) => r.iso_3166_1 && r.rating?.trim()).map((r) => [r.iso_3166_1!, r.rating!.trim()]));
    const codes = [country, ...["US", "GB", "IN", "FR", "DE", "AU", "CA"].filter((c) => c !== country)];
    return codes.filter((c) => by.has(c)).slice(0, 5).map((c) => ({ country: c, rating: by.get(c)! }));
  }, [contentRatings, country]);
  const year = show.first_air_date ? String(show.first_air_date).slice(0, 4) : null;

  const links = [
    { id: "season-map", label: "Season map" },
    { id: "episodes", label: "Episodes" },
    faces.length > 0 ? { id: "faces", label: isAuthenticated ? "Faces you know" : "Cast" } : null,
    { id: "together", label: "Watching together" },
    { id: "makers", label: "Who made it" },
    videos.length || backdrops.length || posters.length ? { id: "media", label: "Trailers and stills" } : null,
    { id: "more", label: "More like this" },
    { id: "details", label: "Details" },
  ].filter((l): l is { id: string; label: string } => !!l);

  return (
    <div className="bg-page">
      {markWatchedOpen && (
        <EpisodeManagementModal
          showId={showId}
          showName={show.name}
          isOpen={markWatchedOpen}
          intendedStatus={pendingStatus}
          onClose={() => {
            setMarkWatchedOpen(false);
            setPendingStatus(null);
          }}
          onSuccess={() => {
            setMarkWatchedOpen(false);
            setPendingStatus(null);
          }}
        />
      )}

      {sharing.sheet}

      <TitleHero compactOnPhone backdropUrl={backdropUrl} posterUrl={posterUrl} title={show.name} aside={heroTrailer ? <Trailer videoKey={heroTrailer.key} title={show.name} /> : null}>
        <TitleIdentity
          kind="tv"
          view={tvIdentity(show, contentRatings)}
          onShare={sharing.share}
          creditLines={creditLines}
          onAddWatchedTv={(intended) => {
            setPendingStatus(intended);
            setMarkWatchedOpen(true);
          }}
          series={{ seasons: infos, lastAired }}
          notice={
            premiereAhead ? (
              <p className="mt-3 flex items-start gap-2 text-sm text-ink-0">
                <Clock className="mt-0.5 size-4 shrink-0 text-ink-400" aria-hidden />
                <span>Premieres {firstAir.full}</span>
              </p>
            ) : null
          }
        />
      </TitleHero>

      <PageNav links={links} trailing={<ShieldSwitch on={shield.shield} overridden={shield.overridden} onToggle={shield.toggleShield} />} />

      <div className="mx-auto max-w-app space-y-12 px-4 pb-12 pt-8 sm:px-6 sm:pt-10 lg:px-8">
        <UpNextCard
          showId={showId}
          showName={show.name}
          seasons={infos}
          lastAired={lastAired}
          next={shield.next}
          watched={shield.watched}
          lastWatchedAt={lastWatchedAt}
          levelOf={shield.levelOf}
          ready={shield.ready}
          signedIn={shield.signedIn}
        />

        <WhyForYou reasons={reasons} heading={started ? "Why it's worth carrying on" : "Why this one, for you"} />

        <section id="season-map" aria-labelledby="season-map-h" className="grid scroll-mt-24 grid-cols-1 gap-8 lg:grid-cols-3">
          <div className="min-w-0 lg:col-span-2">
            <h2 id="season-map-h" className="font-display text-2xl text-ink-0 sm:text-3xl">
              The season map
            </h2>
            <p className="mb-4 mt-1 text-sm text-ink-500">
              Every episode, shaded by how TMDB viewers rated it. Ticks are yours. Pick a square to jump to its season
              {shield.shield ? "; titles stay hidden until you reach them." : "."}
            </p>
            <SeasonMap
              showId={showId}
              inView={mounted}
              levelOf={shield.levelOf}
              watched={shield.watched}
              next={shield.next}
              shield={shield.shield}
              activeSeason={activeSeason}
              onPick={(s) => pickSeason(s)}
            />
          </div>
          <aside aria-label="Your pace" className="min-w-0">
            <YourPace
              showId={showId}
              map={map}
              watched={shield.watched}
              lastAired={lastAired}
              place={shield.place}
              next={shield.next}
              lastWatchedAt={lastWatchedAt}
              signedIn={shield.signedIn}
              onRecap={(s) => pickSeason(s)}
            />
          </aside>
        </section>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
          <section id="episodes" aria-labelledby="episodes-h" className="min-w-0 scroll-mt-24 lg:col-span-2">
            <h2 id="episodes-h" className="mb-4 font-display text-2xl text-ink-0 sm:text-3xl">
              Episodes
            </h2>
            {listed.length > 0 ? (
              <SeriesEpisodes
                showId={showId}
                showName={show.name}
                seasons={listed}
                lastAired={lastAired}
                season={activeSeason}
                onSeason={(s) => pickSeason(s, false)}
                levelOf={shield.levelOf}
                watchedAt={shield.watchedAt}
                shield={shield.shield}
                signedIn={shield.signedIn}
              />
            ) : (
              <p className="text-sm text-ink-500">TMDB lists no episodes for this series yet.</p>
            )}
          </section>
          <aside id="together" aria-label="Watching together" className="min-w-0 scroll-mt-24">
            <TheRoom itemId={show.id} itemType="tv" />
          </aside>
        </div>

        <FacesYouKnow
          cast={faces}
          current={current}
          work={work}
          loaded={loaded}
          marks={state}
          signedIn={isAuthenticated}
          hideCounts={shield.shield}
          onOpenCast={() => setCastOpen(true)}
        />

        <MakersShelf
          person={creator ? { id: creator.id, name: creator.name, profile_path: creator.profile_path ?? null } : null}
          role="creator"
          credit="Created it"
          current={current}
          work={creator ? work.get(creator.id) : undefined}
          marks={state}
          signedIn={isAuthenticated}
          crew={crewKey}
        />
      </div>

      <MediaBand title={show.name} videos={videos} backdrops={backdrops} posters={posters} heading="Trailers, titles and stills" hiddenFromSeason={shield.hiddenFromSeason} />

      <div className="mx-auto max-w-app space-y-12 px-4 pb-12 pt-12 sm:px-6 lg:px-8">
        <section id="takes" aria-labelledby="takes-h" className="scroll-mt-24 space-y-6">
          <h2 id="takes-h" className="font-display text-2xl text-ink-0 sm:text-3xl">
            Takes
          </h2>
          <TitleTalk
            itemId={showId}
            itemType="tv"
            itemName={show.name}
            imageUrl={show.poster_path ? `https://image.tmdb.org/t/p/w342${show.poster_path}` : null}
            genres={(show.genres ?? []).map((g: { name: string }) => g.name)}
            isAuthenticated={isAuthenticated}
          />
          <WeWatched itemId={showId} itemType="tv" itemName={show.name} posterPath={show.poster_path ?? null} />
          {hasReviews && (
            <Fold title="From TMDB reviewers" count={reviews.length}>
              <TmdbReviews reviews={reviews} max={REVIEW_MAX} />
            </Fold>
          )}
        </section>
      </div>

      <CastSheet
        open={sheetOpen}
        onClose={() => {
          setCastOpen(false);
          castParam.clear();
        }}
        type="tv"
        id={current.id}
        title={show.name}
        year={year}
        work={work}
        marks={state}
        signedIn={isAuthenticated}
        hideCounts={shield.shield}
      />

      <DetailsSection>
        <SeriesGlance show={show} keywords={keywords} countryNames={countryNames} />
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          <Section title="Where to watch">
            <Availability mediaId={show.id} mediaType="tv" compact />
          </Section>
          {ratingRows.length > 0 && (
            <Section title="Rated">
              <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
                {ratingRows.map((r) => (
                  <div key={r.country}>
                    <dt className="font-mono text-xs uppercase tracking-wide text-ink-500">{r.country}</dt>
                    <dd className="text-ink-0">{r.rating}</dd>
                  </div>
                ))}
              </dl>
            </Section>
          )}
        </div>
        <TitleVitals genres={show.genres ?? []} facts={facts} keywords={keywords} mediaType="tv" />
      </DetailsSection>
    </div>
  );
}

/** Details: the glance tiles, where to watch, ratings by country, and the facts. More like this streams in after it (page.tsx). */
function DetailsSection({ children }: { children: React.ReactNode }) {
  return (
    <section id="details" aria-labelledby="details-h" className="mx-auto max-w-app scroll-mt-24 space-y-8 px-4 pb-16 sm:px-6 lg:px-8">
      <h2 id="details-h" className="font-display text-2xl text-ink-0 sm:text-3xl">
        Details
      </h2>
      {children}
    </section>
  );
}
