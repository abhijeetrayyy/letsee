import React from "react";
import Link from "@components/ui/AppLink";
import { notFound, unstable_rethrow } from "next/navigation";
import MediaGallery from "@components/detail/MediaGallery";
import VideoShelf from "@components/detail/VideoShelf";
import MarkEpisodeWatched from "@components/tv/MarkEpisodeWatched";
import EpisodeSpoilerGate from "@components/tv/EpisodeSpoilerGate";
import EpisodePeople from "@components/tv/EpisodePeople";
import EpisodeBackdrop from "@components/tv/EpisodeBackdrop";
import EpisodeHeading from "@components/tv/EpisodeHeading";
import EpisodeShield from "@components/tv/EpisodeShield";
import EpisodeSynopsis from "@components/tv/EpisodeSynopsis";
import EpisodeTalk from "@components/tv/EpisodeTalk";
import EpisodeGuests from "@components/tv/EpisodeGuests";
import EpisodeNeighbours from "@components/tv/EpisodeNeighbours";
import Fold from "@components/ds/Fold";
import Avatar from "@components/ui/Avatar";
import { getTvShowWithSeasons } from "@/utils/tmdbTvShow";
import { fetchTmdb, tmdbConfigured } from "@/utils/tmdbClient";
import { episodePath, parseRouteId, personPath, titlePath } from "@/utils/urls";
import { formatLongDate, parseTmdbDate } from "@/utils/person/dates";
import type { Metadata } from "next";
import JsonLd from "@components/seo/JsonLd";
import { tvEpisodeLd, breadcrumbLd } from "@/utils/structuredData";

interface EpisodeDetails {
  id: number;
  episode_number: number;
  name: string;
  air_date: string | null;
  overview: string;
  still_path: string | null;
  runtime: number | null;
  vote_average: number;
  vote_count: number;
  guest_stars: {
    id: number;
    name: string;
    character: string;
    profile_path: string | null;
  }[];
  crew: {
    id: number;
    name: string;
    job: string;
    profile_path: string | null;
  }[];
  images: { stills: { file_path: string }[] };
  videos: { key: string; name: string; type: string; site: string; official?: boolean; published_at?: string }[];
}

interface PageProps {
  params: Promise<{ id: string; seasonNumber: string; episodeId: string }>;
}


/**
 * Six hours, up from five minutes, and the route below is cached for the same
 * window — deliberately the same number, because Next takes the *minimum* of a
 * route's `revalidate` and every fetch inside its render. Leaving this at 300
 * while setting `revalidate = 21600` would have produced a page that looks
 * cached in the config and is re-rendered every five minutes in production,
 * which is the exact trap commit 6d539ed had to measure its way out of on the
 * movie and series pages.
 *
 * An aired episode's TMDB record — its name, overview, still, runtime, guest
 * cast — does not change again. Six hours is conservative for it; it is chosen
 * to match `TMDB_REVALIDATE_SEC` in `tmdbTvShow.ts`, which this render also
 * calls into for the series name and season length, and which is therefore the
 * real ceiling regardless of what is written here.
 */
const EPISODE_REVALIDATE_SEC = 86400;

/**
 * ── Cached, now that nothing here reads a session ─────────────────────────
 *
 * See the note in the component below: this page opened a session and read the
 * viewer's own episode rating into a variable that nothing rendered. With that
 * gone, every byte this route produces is TMDB data that is identical for
 * every visitor, so there is no longer a reason to rebuild it per request.
 *
 * `generateStaticParams` returning `[]` is not optional next to `revalidate`.
 * On a `[param]` route without it, Next treats the route as fully dynamic and
 * emits `no-store` no matter what `revalidate` says — R3 in the incident
 * document, and the reason the first attempt at that fix appeared to do
 * nothing. Empty means "prerender none of them at build time, and cache each
 * one the first time somebody asks for it".
 */
/**
 * A day, up from six hours.
 *
 * Six hours meant four ISR write units per page per day for anything still
 * being visited — and season and episode pages are the deepest, most numerous
 * routes in the app, so they are the ones where a short window costs the most.
 * A newly aired episode showing up a few hours later than it might have is not
 * a defect anyone will report.
 */
export const revalidate = 86400;

export async function generateStaticParams() {
  return [];
}

const fetchEpisodeData = async (
  id: string,
  seasonNumber: string,
  episodeId: string,
) => {
  if (!tmdbConfigured()) {
    throw new Error("TMDB_READ_TOKEN is missing");
  }

  const url = `https://api.themoviedb.org/3/tv/${id}/season/${seasonNumber}/episode/${episodeId}?append_to_response=images,videos,credits`;
  const response = await fetchTmdb(url, { revalidate: EPISODE_REVALIDATE_SEC });

  if (!response.ok) {
    if (response.status === 404) notFound();
    throw new Error(`Failed to fetch episode data: ${response.status}`);
  }

  const data = await response.json();

  const seriesData = await getTvShowWithSeasons(id);
  const seriesName = (seriesData?.name as string) ?? "Series";
  const seasons = (seriesData?.seasons as any[]) || [];
  const currentSeasonData = seasons.find(
    (s) => s.season_number === parseInt(seasonNumber, 10),
  );
  const episodeCount = currentSeasonData?.episode_count || 0;
  const n = parseInt(seasonNumber, 10);
  // The season after this one with episodes in it, so the last episode of a
  // season can point at the first of the next.
  const nextSeason = seasons
    .filter((s) => s.season_number > n && (s.episode_count ?? 0) > 0)
    .sort((a, b) => a.season_number - b.season_number)[0]?.season_number ?? null;
  const prevSeason = seasons
    .filter((s) => s.season_number > 0 && s.season_number < n && (s.episode_count ?? 0) > 0)
    .sort((a, b) => b.season_number - a.season_number)[0] ?? null;

  const person = (c: { id: number; name: string; character?: string; profile_path?: string | null }) => ({
    id: c.id,
    name: c.name,
    character: c.character?.trim() || null,
    profile_path: c.profile_path ?? null,
  });
  const last = seriesData?.last_episode_to_air as { season_number?: number; episode_number?: number } | null | undefined;

  return {
    seriesName,
    // The band's picture until the episode is open to you: the series' own.
    backdrop: (seriesData?.backdrop_path as string | null | undefined) ?? null,
    seasonNumber: n,
    episodeCount,
    // For the shield: your place and next episode need the season list (sizes only).
    seasonInfos: seasons
      .filter((s) => s.season_number > 0 && (s.episode_count ?? 0) > 0)
      .map((s) => ({ season_number: s.season_number as number, episode_count: s.episode_count as number })),
    lastAired: last?.season_number != null && last.episode_number != null ? { s: last.season_number, e: last.episode_number } : null,
    regulars: ((data.credits?.cast ?? []) as { id: number; name: string; character?: string; profile_path?: string | null }[]).slice(0, 8).map(person),
    nextSeason: n > 0 ? nextSeason : null,
    prevSeason: n > 0 && prevSeason ? { s: prevSeason.season_number as number, last: prevSeason.episode_count as number } : null,
    episode: {
      id: data.id,
      episode_number: data.episode_number,
      name: data.name,
      air_date: data.air_date,
      overview: data.overview,
      still_path: data.still_path,
      runtime: data.runtime,
      vote_average: data.vote_average,
      vote_count: data.vote_count,
      guest_stars: ((data.guest_stars || []) as EpisodeDetails["guest_stars"]).map(person),
      crew: (data.crew || []) as EpisodeDetails["crew"],
      images: data.images || { stills: [] },
      videos: data.videos?.results || [],
    },
  };
};


/**
 * An episode page is the most specific thing this app has, and it was the least
 * described: every one of them inherited the site title. A person searching an
 * episode by name got nothing here, which is the search a TV tracker should win.
 */
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id: rawId, seasonNumber, episodeId } = await params;
  const id = parseRouteId(rawId);
  if (!id) return { title: "Episode" };

  try {
    // fetchTmdb is revalidate-cached, so this rides along on the page's own fetch.
    const { seriesName, episode } = await fetchEpisodeData(id, seasonNumber, episodeId);
    const seasonNum = parseInt(seasonNumber, 10);
    // Spoiler-safe on purpose: the tab title, link previews and share cards
    // are seen before anyone can say how far they are, so none of them carry
    // the episode's name, synopsis or still (the page itself folds those
    // behind the spoiler shield).
    const title = `${seriesName} · S${seasonNum} E${episode.episode_number}`;
    const description = `Season ${seasonNum}, episode ${episode.episode_number} of ${seriesName}${
      episode.air_date ? `, first aired ${episode.air_date}` : ""
    }. Log it and see what your people thought, without spoilers.`;

    const canonical = episodePath(id, seasonNum, episode.episode_number, seriesName);

    return {
      title,
      description,
      alternates: { canonical },
      openGraph: { type: "video.episode", title, description, url: canonical },
      twitter: { card: "summary", title, description },
    };
  } catch {
    return { title: "Episode" };
  }
}

const EpisodePage = async ({ params }: PageProps) => {
  const rawId = (await params).id;
  const id = parseRouteId(rawId);
  const seasonNumber = (await params).seasonNumber;
  const episodeId = (await params).episodeId;

  if (!id) {
    return notFound();
  }

  /**
   * ── What was removed here, and why it mattered more than it looked ───────
   *
   * This used to open a session (`auth.getUser()` — a network round trip to
   * Supabase) and then, for a signed-in visitor, read their own score and note
   * for this episode out of `episode_ratings`. The result was assigned to a
   * local called `userRating`.
   *
   * Nothing read `userRating`. Not one line. The variable was assigned and
   * dropped, and the rating widget on this page gets its own state from the
   * client.
   *
   * Two round trips per render for a value nobody used is bad on its own. The
   * expensive part is what the *first* of them did to the page: reading a
   * session forces a dynamic render, so this route emitted `no-store` and
   * rebuilt itself from scratch on every hit. Episode pages are deliberately
   * left out of the sitemap because there are tens of thousands of them — but
   * they are linked from every season page, so a crawler walks into all of
   * them anyway. The most numerous page on the site was uncacheable in order
   * to compute a dead variable.
   */
  const episodeRes = await fetchEpisodeData(id, seasonNumber, episodeId).catch((e) => {
    // `notFound()` inside the fetch throws; let Next turn it into a 404.
    unstable_rethrow(e);
    return { error: e };
  });

  if ((episodeRes as any).error) {
    return (
      <div className="mx-auto flex w-full max-w-read flex-col items-start gap-4 px-4 py-16">
        <h1 className="text-2xl text-ink-0">This episode didn&apos;t load.</h1>
        <p className="text-sm text-ink-400">TMDB didn&apos;t answer. Try again in a moment.</p>
        <Link href={`${titlePath("tv", id)}?season=${encodeURIComponent(seasonNumber)}#episodes`} className="text-sm font-medium text-ink-0 underline decoration-line-input underline-offset-4">
          Back to the series
        </Link>
      </div>
    );
  }

  const data = episodeRes as Awaited<ReturnType<typeof fetchEpisodeData>>;
  const { seriesName, backdrop, seasonNumber: seasonNum, episode, episodeCount, nextSeason, prevSeason, seasonInfos, lastAired, regulars } = data;
  const n = episode.episode_number;
  const aired = parseTmdbDate(episode.air_date);
  const stamp = [`S${seasonNum} E${n}`, episode.runtime ? `${episode.runtime}m` : null, aired ? formatLongDate(aired) : null].filter(Boolean).join(" · ");
  const prev = n > 1 ? { s: seasonNum, e: n - 1 } : prevSeason?.last ? { s: prevSeason.s, e: prevSeason.last } : null;
  const next = episodeCount && n < episodeCount ? { s: seasonNum, e: n + 1 } : nextSeason != null ? { s: nextSeason, e: 1 } : null;
  const gate = { showId: id, seasonNumber: seasonNum, episodeNumber: n };
  const people = (job: string) => {
    const seen = new Set<number>();
    return episode.crew.filter((c) => c.job === job && !seen.has(c.id) && seen.add(c.id));
  };
  const directors = people("Director");
  const writers = people("Writer");
  const byline = [directors.length ? `Directed by ${directors.map((c) => c.name).join(", ")}` : null, writers.length ? `Written by ${writers.map((c) => c.name).join(", ")}` : null].filter(Boolean);
  const makers = [...directors.map((c) => ({ ...c, role: "Director" })), ...writers.map((c) => ({ ...c, role: "Writer" }))].slice(0, 4);
  const guestIds = new Set(regulars.map((r) => r.id));
  const guests = episode.guest_stars.filter((g) => !guestIds.has(g.id));
  // One still is the band's own picture; a set is worth opening.
  const hasStills = episode.images.stills.length > 1;
  const held = ["what people wrote", hasStills ? "the stills" : null, episode.videos.length > 0 ? "the clips" : null].filter((h): h is string => !!h);

  return (
    <>
      <JsonLd
        data={[
          tvEpisodeLd({
            showId: id,
            showName: seriesName,
            seasonNumber: seasonNum,
            episodeNumber: n,
            name: episode.name,
            overview: episode.overview,
            stillPath: episode.still_path,
            airDate: episode.air_date,
            runtime: episode.runtime,
          }),
          breadcrumbLd([
            { name: "Series", path: "/app/search?browse=1&type=tv" },
            { name: seriesName, path: titlePath("tv", id, seriesName) },
            { name: episode.name, path: episodePath(id, seasonNum, n, seriesName) },
          ]),
        ]}
      />
      {/*
        The episode page (EpisodePhone board), spoiler-safe: a dark film band
        with what you came for — the title when it's yours to see, the synopsis
        kept back until you ask, and marking it — over the series' backdrop.
        Beneath it, one card keeps what gives the hour away (your people's
        words, the stills, the clips) until you've watched it, and the guests
        fold. With the shield off (Settings → Spoilers) everything is open.
      */}
      <header data-theme="dark" data-film-top className="relative isolate bg-page text-ink-300">
        <EpisodeBackdrop {...gate} backdrop={backdrop} still={episode.still_path} />
        <div className={`relative mx-auto max-w-app px-gutter pb-6 sm:pb-14 ${backdrop || episode.still_path ? "pt-35 sm:pt-32" : "pt-20 sm:pt-24"}`}>
          <EpisodeShield showId={id} />
          <div className="flex max-w-read flex-col gap-4 sm:gap-5">
            <EpisodeHeading
              showId={id}
              seriesName={seriesName}
              seasonNumber={seasonNum}
              episodeNumber={n}
              name={episode.name}
              seasons={seasonInfos}
              lastAired={lastAired}
            />
            <div className="-mt-1.5">
              <p className="font-mono text-sm text-ink-400">{stamp}</p>
              {byline.length > 0 && <p className="mt-1 text-sm text-ink-500">{byline.join(" · ")}</p>}
            </div>
            <EpisodeSynopsis {...gate} overview={episode.overview ?? ""} />
            <MarkEpisodeWatched {...gate} after={next} seasons={seasonInfos} lastAired={lastAired} />
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-app items-start gap-9 px-gutter pb-16 pt-7 sm:pt-12 lg:grid-cols-3 lg:gap-12">
        <div className="grid min-w-0 gap-9 sm:gap-12 lg:col-span-2">
          {/* One gate for the page. It names what it holds; the other gated
              blocks stay out of the way until the episode is watched or
              revealed, and are not in the DOM until then. */}
          <EpisodeSpoilerGate {...gate} primary holds={held} lead={<EpisodePeople {...gate} />}>
            <EpisodeTalk {...gate} name={episode.name} />
          </EpisodeSpoilerGate>

          <EpisodeGuests {...gate} regulars={regulars} guests={guests} />

          {(hasStills || episode.videos.length > 0) && (
            <EpisodeSpoilerGate {...gate}>
              <div className="flex flex-col gap-3">
                {hasStills && (
                  <Fold title="Stills" count={episode.images.stills.length}>
                    <MediaGallery backdrops={episode.images.stills} title={`${seriesName}: ${episode.name}`} />
                  </Fold>
                )}
                {episode.videos.length > 0 && (
                  <Fold title="Clips" count={episode.videos.length}>
                    <VideoShelf videos={episode.videos} />
                  </Fold>
                )}
              </div>
            </EpisodeSpoilerGate>
          )}
        </div>

        <div className="grid min-w-0 gap-9 sm:gap-12">
          {(makers.length > 0 || episode.crew.length > 0) && (
            <section aria-labelledby="ep-made" className="grid gap-3">
              <h2 id="ep-made" className="font-display text-2xl text-ink-0 sm:text-3xl">
                Who made it
              </h2>
              {makers.length > 0 && (
                <ul className="grid grid-cols-2 gap-2.5">
                  {makers.map((c) => (
                    <li key={`${c.id}-${c.role}`} className="min-w-0">
                      <Link href={personPath(c.id, c.name)} className="flex h-full items-center gap-2.5 rounded-card bg-raised p-2.5 ring-1 ring-inset ring-line transition-colors hover:bg-hover">
                        {/* Hidden from the reader: the name is written right beside it. */}
                        <span aria-hidden className="flex shrink-0">
                          <Avatar src={c.profile_path ? `https://image.tmdb.org/t/p/w185${c.profile_path}` : null} name={c.name} size={44} />
                        </span>
                        <span className="min-w-0">
                          <strong className="block text-sm font-semibold leading-snug text-ink-0">{c.name}</strong>
                          <span className="block text-xs text-ink-500">{c.role}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              {episode.crew.length > makers.length && (
                <Fold title="Crew" count={episode.crew.length}>
                  <ul className="flex flex-col">
                    {episode.crew.map((c) => (
                      <li key={`${c.id}-${c.job}`}>
                        <Link href={personPath(c.id, c.name)} className="flex min-h-11 items-center justify-between gap-3 border-b border-line py-2 text-sm last:border-b-0 hover:bg-hover">
                          <span className="truncate font-medium text-ink-0">{c.name}</span>
                          <span className="shrink-0 text-ink-500">{c.job}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </Fold>
              )}
            </section>
          )}

          <EpisodeNeighbours showId={id} showName={seriesName} prev={prev} next={next} seasons={seasonInfos} lastAired={lastAired} />
        </div>

        <p className="text-xs text-ink-500 lg:col-span-3">Episode details and images from TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
      </div>
    </>
  );
};

export default EpisodePage;
