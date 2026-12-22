"use client";

import { useMemo, useState } from "react";
import { Clock } from "lucide-react";
import { releaseInfo } from "@/utils/releaseInfo";
import { useMediaInteraction } from "@/app/contextAPI/MediaInteractionProvider";
import { useAuth } from "@/app/contextAPI/AuthProvider";

import { TitleHero } from "@components/detail/TitleChrome";
import TitleIdentity, { tvIdentity } from "@components/detail/TitleIdentity";
import { heroCredits, seriesKicker } from "@components/detail/titleWords";
import Trailer from "@components/detail/Trailer";
import TakesSection from "@components/takes/TakesSection";
import TheRoom from "@components/detail/TheRoom";
import { keyCrew } from "@components/detail/CrewBlock";
import SeriesDetails from "@components/detail/SeriesDetails";
import PageNav from "@components/detail/PageNav";
import WhyForYou, { type ShownReason } from "@components/detail/WhyForYou";
import FacesYouKnow from "@components/detail/FacesYouKnow";
import MakersShelf from "@components/detail/MakersShelf";
import MediaBand from "@components/detail/MediaBand";
import CastSheet from "@components/detail/CastSheet";
import { usePeopleWork } from "@components/detail/usePeopleWork";
import { useQueryValue } from "@components/detail/useQueryFlag";
import SaveContext from "@components/buttons/SaveContext";
import HouseholdPositions from "@components/ds/HouseholdPositions";
import PhoneBar from "@components/ds/PhoneBar";
import EpisodeManagementModal from "@components/tv/EpisodeManagementModal";
import SeasonMap, { useSeasonMap } from "@components/tv/SeasonMap";
import SeriesEpisodes from "@components/tv/SeriesEpisodes";
import YourPace from "@components/tv/YourPace";
import UpNextCard from "@components/tv/UpNextCard";
import ShieldSwitch, { ShieldBarButton } from "@components/tv/ShieldSwitch";
import PlaceSheet from "@components/tv/PlaceSheet";
import { useEpisodeShield } from "@components/tv/useEpisodeShield";
import TitleActions, { heroButtonBare, useTitleShare } from "@components/ds/TitleActions";
import { useMounted } from "@/hooks/useMounted";
import { getPosterUrl } from "@/utils/imageUrl";
import { castReasons, climbReason, makerReason } from "@/utils/title/forYou";
import { seasonNamedIn } from "@/utils/title/spoilers";

/**
 * A series page (Series and SeriesPhone boards): a place you're inside of.
 *
 * The hero leads with the episode you're about to watch: the green button
 * says so, and the Up next card over the still shows it. Under it: why it's
 * worth carrying on, the season map beside your pace and a recap of only what
 * you've seen, the episodes with season tabs (this replaced the season page),
 * the faces you know, who made it, the footage, the takes, more like this
 * (streamed in by the page, as `children`) and the details.
 *
 * The spoiler shield (useSpoilerShield, migration 129) runs through all of
 * it: future titles, stills, synopses, ratings, cast episode counts and
 * trailers for seasons ahead stay hidden while it's up, decided by your own
 * marks. The switch in the section row (the phone's bar) lifts it for this visit.
 */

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
  children,
}: any) {
  const { isAuthenticated, state } = useMediaInteraction();
  const { user } = useAuth();

  const [markWatchedOpen, setMarkWatchedOpen] = useState(false);
  const [placeOpen, setPlaceOpen] = useState(false);
  const sharing = useTitleShare({ itemId: String(show.id), itemType: "tv", itemName: show.name, imageUrl: show.poster_path ?? null });
  const castParam = useQueryValue("cast");
  const seasonParam = useQueryValue("season");
  const [castOpen, setCastOpen] = useState(false);
  const sheetOpen = castOpen || castParam.value !== null;

  const mounted = useMounted();
  const firstAir = releaseInfo(show.first_air_date);
  const premiereAhead = mounted && firstAir.isUpcoming && Boolean(firstAir.full);

  const genreNames = useMemo(() => (show.genres ?? []).map((g: { name: string }) => g.name) as string[], [show.genres]);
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
  const { seasons: mapRows, loaded: mapLoaded } = useSeasonMap(showId, mounted);
  // A season TMDB didn't answer for is missing from the map. The map can show
  // what it has; "33 to go" and "every later season scores higher" can't.
  const map = useMemo(
    () => (mapRows && infos.every((s) => s.season_number > (lastAired?.s ?? 0) || mapRows.some((m) => m.s === s.season_number)) ? mapRows : null),
    [mapRows, infos, lastAired],
  );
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
    () => heroCredits(credits?.crew, { label: "Created by", people: createdBy.map((c: { id: number; name: string }) => ({ id: c.id, name: c.name })) }),
    [credits, createdBy],
  );

  const creator = createdBy[0] ?? null;
  const faces = useMemo(
    () => (cast as { id: number; name: string; character?: string; profile_path?: string | null; episodeCount?: number }[]).map((c) => ({ ...c, character: c.character ?? null })),
    [cast],
  );
  const lookupIds = useMemo(() => [creator?.id, ...faces.map((c) => c.id)].filter((x): x is number => typeof x === "number"), [creator, faces]);
  const { work, loaded } = usePeopleWork(lookupIds, mounted && isAuthenticated);

  const reasons = useMemo<ShownReason[]>(() => {
    if (!mounted) return [];
    const rises = climbReason(map);
    const climb: ShownReason | null = rises ? { ...rises, badge: String(map?.length ?? "") } : null;
    if (!isAuthenticated) return climb ? [climb] : [];
    const people = castReasons(faces.slice(0, 8), work, state, current, 3);
    const maker = creator ? makerReason(creator, work.get(creator.id), state, current, "creator") : null;
    const made = maker && creator?.profile_path ? { ...maker, image: { kind: "profile" as const, path: creator.profile_path as string } } : maker;
    return [people[0], people[1], made, people[2], climb].filter((r): r is ShownReason => !!r).slice(0, 4);
  }, [mounted, map, isAuthenticated, faces, work, state, current, creator]);
  const personal = reasons.some((r) => r.key !== "climb");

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
  const year = show.first_air_date ? String(show.first_air_date).slice(0, 4) : null;

  const status = state.statuses[`tv:${show.id}`] ?? null;
  const comingUp = show.next_episode_to_air?.air_date
    ? { s: show.next_episode_to_air.season_number, e: show.next_episode_to_air.episode_number, airDate: String(show.next_episode_to_air.air_date).slice(0, 10) }
    : null;

  const links = [
    { id: "season-map", label: "Season map" },
    { id: "episodes", label: "Episodes" },
    faces.length > 0 ? { id: "faces", label: isAuthenticated ? "Faces you know" : "Cast" } : null,
    { id: "together", label: "Watching together" },
    { id: "makers", label: "Who made it" },
    videos.length || backdrops.length || posters.length ? { id: "media", label: "Trailers and stills" } : null,
    { id: "takes", label: "Takes" },
    { id: "more", label: "More like this" },
    { id: "details", label: "Details" },
  ].filter((l): l is { id: string; label: string } => !!l);

  // The season tabs sit on the heading's own line, so the list draws both.
  const episodesHeading = (
    <h2 id="episodes-h" className="font-display text-2xl text-ink-0 md:text-3xl">
      Episodes
    </h2>
  );

  return (
    // Both bars stay while you read, so whatever a link lands on clears the two of them.
    <div className="min-h-screen bg-page md:[&_[id]]:scroll-mt-34">
      {markWatchedOpen && <EpisodeManagementModal showId={showId} showName={show.name} isOpen={markWatchedOpen} onClose={() => setMarkWatchedOpen(false)} onSuccess={() => setMarkWatchedOpen(false)} />}
      <PlaceSheet
        open={placeOpen}
        onClose={() => setPlaceOpen(false)}
        showId={showId}
        showName={show.name}
        seasons={infos}
        lastAired={lastAired}
        onEpisodes={() => {
          setPlaceOpen(false);
          setMarkWatchedOpen(true);
        }}
      />

      {sharing.sheet}
      <PhoneBar>
        <ShieldBarButton on={shield.shield} onToggle={shield.toggleShield} compact={!isAuthenticated} />
      </PhoneBar>

      <TitleHero
        backdropPath={show.backdrop_path ?? null}
        posterPath={show.poster_path ?? null}
        card={
          infos.length > 0 ? (
            <UpNextCard
              showId={showId}
              showName={show.name}
              backdropPath={show.backdrop_path ?? null}
              seasons={infos}
              lastAired={lastAired}
              comingUp={comingUp}
              status={show.status ?? null}
              next={shield.next}
              watched={shield.watched}
              lastWatchedAt={lastWatchedAt}
              levelOf={shield.levelOf}
              map={map}
              ready={shield.ready}
              signedIn={shield.signedIn}
            />
          ) : null
        }
        actions={
          <TitleActions
            itemId={showId}
            itemType="tv"
            itemName={show.name}
            posterPath={show.poster_path ?? null}
            genres={genreNames}
            adult={show.adult ?? false}
            onPass={sharing.share}
            trailer={heroTrailer ? <Trailer videoKey={heroTrailer.key} title={show.name} className={heroButtonBare} /> : null}
            onPlace={() => setPlaceOpen(true)}
            onEpisodes={() => setMarkWatchedOpen(true)}
            series={{ seasons: infos, lastAired }}
          />
        }
      >
        <TitleIdentity
          kind="tv"
          view={tvIdentity(show, contentRatings)}
          kicker={seriesKicker(show)}
          creditLines={creditLines}
          notice={
            premiereAhead ? (
              <p className="flex items-start gap-2 text-sm text-ink-0">
                <Clock className="mt-0.5 size-4 shrink-0 text-ink-400" aria-hidden />
                <span>Premieres {firstAir.full}</span>
              </p>
            ) : null
          }
        />
      </TitleHero>

      <PageNav sticky links={links} trailing={<ShieldSwitch on={shield.shield} overridden={shield.overridden} onToggle={shield.toggleShield} />} />

      <div className="mx-auto flex w-full max-w-app flex-col gap-10 px-gutter pb-12 pt-7 md:gap-14 md:pb-16 md:pt-12 lg:gap-18">
        <WhyForYou reasons={reasons} heading={!personal ? "Why this one" : started ? "Why it's worth carrying on" : "Why this one, for you"} personal={personal} className="max-lg:order-1" />

        <div className="flex flex-col gap-6 max-lg:order-2 lg:flex-row lg:items-start lg:gap-8">
          <section id="season-map" aria-labelledby="season-map-h" className="min-w-0 scroll-mt-24 lg:flex-1">
            <h2 id="season-map-h" className="font-display text-2xl text-ink-0 md:text-3xl">
              The season map
            </h2>
            <p className="mb-4 mt-1.5 max-w-read text-sm text-ink-400 md:text-base">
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
          </section>
          <aside aria-label="Your pace" className="grid min-w-0 gap-4 lg:w-80 lg:shrink-0">
            <YourPace
              showId={showId}
              map={map}
              mapLoaded={mapLoaded}
              watched={shield.watched}
              lastAired={lastAired}
              place={shield.place}
              next={shield.next}
              lastWatchedAt={lastWatchedAt}
              signedIn={shield.signedIn}
              onRecap={(s) => pickSeason(s)}
              onPlace={() => setPlaceOpen(true)}
            />
            {/* Why you saved it, when, and with whom: once it's on Watch later. */}
            {status === "watchlist" && <SaveContext itemId={showId} itemType="tv" itemName={show.name} imageUrl={show.poster_path ? getPosterUrl(show.poster_path, "w342") : null} genres={genreNames} />}
          </aside>
        </div>

        <div className="contents lg:flex lg:items-start lg:gap-8">
          <section id="episodes" aria-labelledby="episodes-h" className="min-w-0 scroll-mt-24 max-lg:order-3 lg:flex-1">
            {listed.length === 0 && episodesHeading}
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
                heading={episodesHeading}
              />
            ) : (
              <p className="mt-3 text-sm text-ink-500">TMDB lists no episodes for this series yet.</p>
            )}
          </section>
          <aside id="together" aria-label="Watching together" className="grid min-w-0 scroll-mt-24 gap-4 max-lg:order-5 lg:w-80 lg:shrink-0">
            {user && shield.ready && (
              <HouseholdPositions me={{ id: user.id, username: user.username ?? "you", avatarUrl: user.avatar_url ?? null }} showId={showId} seasons={infos} lastAired={lastAired} watched={shield.watched} />
            )}
            <TheRoom itemId={show.id} itemType="tv" />
          </aside>
        </div>

        <div className="empty:hidden max-lg:order-4">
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
        </div>

        <div className="empty:hidden max-lg:order-6">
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
      </div>

      <MediaBand title={show.name} videos={videos} backdrops={backdrops} posters={posters} heading="Trailers, titles and stills" hiddenFromSeason={shield.hiddenFromSeason} />

      <div className="mx-auto max-w-app flex flex-col gap-10 px-gutter pb-12 pt-10 md:gap-14 md:pb-16 md:pt-14 lg:gap-18 lg:pt-18">
        <TakesSection
          itemId={showId}
          itemType="tv"
          itemName={show.name}
          posterPath={show.poster_path ?? null}
          genres={genreNames}
          isAuthenticated={isAuthenticated}
          reviews={reviews}
        />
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

      {children}

      <SeriesDetails show={show} contentRatings={contentRatings} keywords={keywords} countryNames={countryNames} />
    </div>
  );
}
