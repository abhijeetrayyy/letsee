import { Metadata } from "next";
import { tmdbFetchJson, tmdbMissing } from "@/utils/tmdb";
import { POSTERS_SHOWN, STILLS_SHOWN, trimReviews, trimVideos } from "@/utils/title/trim";
import { crewForSummaries } from "@components/detail/CrewBlock";
import { notFound } from "next/navigation";
import TvDetailClient from "./TvDetailClient";
import { Suspense, cache } from "react";
import RelatedStream from "@components/detail/RelatedStream";
import { seriesCast } from "@/utils/title/tvCast";
import { seriesCrew } from "@/utils/title/tvCrew";
import { getSeriesPeople } from "@/utils/title/seriesPeople";
import { Countrydata } from "@/staticData/countryName";
import { parseRouteId } from "@/utils/urls";
import { pickLogoEntry } from "@/utils/title/logo";
import { absoluteUrl } from "@/utils/siteUrl";
import { titlePath } from "@/utils/urls";
import JsonLd from "@components/seo/JsonLd";
import { tvSeriesLd, breadcrumbLd } from "@/utils/structuredData";
import { shareImage } from "@/utils/shareImage";

/** Impersonal HTML; see the movie page for why this is cached. */
/**
 * A day, not an hour.
 *
 * Raised from 3600 after the deployment pause, and the reason it is safe is
 * that this cached HTML holds almost nothing that changes: TMDB facts, the
 * credits, the structured data. Everything live on the page — who is here,
 * your rating, watch providers, the takes — is fetched by the client after
 * hydration and is never part of what gets cached.
 *
 * So the trade is 24x fewer renders against a TMDB fact being at most a day
 * old, and TMDB facts do not change hourly. A deploy invalidates the whole
 * cache anyway, so the staleness window only ever runs from the last deploy.
 */
/**
 * A week. This is TMDB data about a finished thing — a cast list, a runtime, a
 * release year — and it does not change on any cadence a person would notice.
 *
 * The number is a write frequency, not a freshness setting. Every time this
 * window expires and the page is requested again, Vercel bills another ISR
 * write unit. At 24h a page somebody visits weekly costs 7 writes a week; at
 * 7d it costs 1. That difference was invisible next to crawler traffic and is
 * most of the remaining bill without it.
 *
 * Redeploy to purge if TMDB corrects something and the wait is too long.
 */
export const revalidate = 604800;

/** Empty on purpose — see the movie page: this is what enables ISR. */
export async function generateStaticParams() {
  return [];
}

type PageProps = { params: Promise<{ id: string }> };


/**
 * Nine appended keys, well inside the twenty-remote-call cap append_to_response
 * enforces with a 400.
 *
 * `external_ids` is back on this list, and the round trip is worth recording.
 * It was dropped once for being fetched, handed to the client and read by
 * nothing — correct at the time. It returns because something now reads it: a
 * series payload carries no `imdb_id` of its own, and this is the only way to
 * offer the IMDb link that films have had for free all along.
 *
 * Watch providers cannot be appended at all — TMDB serves them
 * from `watch/providers`, with a slash, which append rejects — so Availability
 * fetches them itself, keyed on the reader's region so switching regions
 * actually changes the answer.
 *
 * `aggregate_credits` is not on it, though the page needs it more than any
 * key here — a series' `credits.cast` is a stub, eight people for Breaking
 * Bad against 348 there. It is also 2.6MB of SVU's 2.7MB, which put this
 * response over Next's 2MB data-cache limit, so it is fetched and reduced on
 * its own in `getPeople`. Without it the largest show measured is 125KB.
 * `images` carries the logo artwork the hero prints as its heading.
 */
// React.cache'd: generateMetadata and the page share one request and one throttle slot.
const getShow = cache(async (id: string) => {
  return tmdbFetchJson<any>(
    `https://api.themoviedb.org/3/tv/${id}?append_to_response=credits,videos,images,recommendations,similar,keywords,content_ratings,reviews,external_ids`,
    "TV detail",
    {
      // Six hours, not a day: a running series carries `next_episode_to_air`,
      // which is the one fact here with a clock on it. Ten minutes was far
      // shorter than anything on this page actually changes, and it was capping
      // the whole page's cache at ten minutes.
      revalidate: 21600,
    }
  );
});

/** Twenty cast and eight crew per department, on the same six hours as `getShow`. */
async function getPeople(id: string) {
  return getSeriesPeople(id, { castLimit: 20, crewPerDepartment: 8, revalidate: 21600 });
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const numericId = parseRouteId(id);
  if (!numericId) return { title: "TV Show Not Found" };
  const result = await getShow(numericId);
  const show = result.data;
  if (!show) return { title: "TV Show Not Found" };

  const year = show.first_air_date ? String(show.first_air_date).slice(0, 4) : null;
  const title = year ? `${show.name} (${year})` : show.name;
  const description =
    (show.tagline && String(show.tagline).trim()) ||
    (show.overview ? String(show.overview).slice(0, 200) : "") ||
    `Where to watch ${show.name}, episode by episode, and what people thought.`;
  const canonical = absoluteUrl(titlePath("tv", show.id, show.name));
  const share = shareImage(show.backdrop_path, show.poster_path, show.name);

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      type: "video.tv_show",
      title,
      description,
      url: canonical,
      images: share.images,
    },
    twitter: {
      card: share.card,
      title,
      description,
      images: share.urls,
    },
  };
}

export default async function TvPage({ params }: PageProps) {
  const { id } = await params;
  const numericId = parseRouteId(id);
  if (!numericId) return notFound();

  const [result, people] = await Promise.all([getShow(numericId), getPeople(numericId)]);
  const show = result.data;
  // Not found only when TMDB says so; anything passing throws, so it isn't
  // cached and the next visit tries again (this used to cache "unavailable").
  if (!show) {
    if (tmdbMissing(result)) return notFound();
    throw new Error(result.error ?? "TMDB didn't answer");
  }

  const credits = show.credits ?? { cast: [], crew: [] };
  // Series-level `credits.cast` is a stub — 8 people for Breaking Bad against
  // 348 in aggregate_credits, with no notion of how much of the show anyone is
  // actually in. `getPeople` has already reduced that to 20; the stub is only
  // for a show TMDB holds no aggregate for, or a failed fetch.
  const cast = people.data?.cast.length ? people.data.cast : seriesCast(undefined, credits.cast);
  // `credits.crew` is the same stub — zero rows on Grey's Anatomy against 247
  // in aggregate_credits, which is why the Crew section used to be missing
  // entirely on the longest-running show tested.
  const crew = people.data?.crew.length ? people.data.crew : seriesCrew(undefined, credits.crew);
  // Only what the components read, and only as many as they show (utils/title/trim).
  const videos = trimVideos(show.videos?.results);
  // Same trim as the movie page: MediaGallery reads `file_path` and nothing
  // else, and TMDB ships seven other fields per image.
  const justPath = (i: any) => ({ file_path: i.file_path });
  const backdrops = (show.images?.backdrops ?? []).slice(0, STILLS_SHOWN).map(justPath);
  const posters = (show.images?.posters ?? []).slice(0, POSTERS_SHOWN).map(justPath);
  const keywords = show.keywords?.results ?? show.keywords?.keywords ?? [];
  const contentRatings = show.content_ratings?.results ?? [];
  const reviews = trimReviews(show.reviews?.results);

  const createdBy = show.created_by ?? [];
  const seasons = (show.seasons ?? []).filter((s: any) => s.name !== "Specials");
  const countryNames = (show.origin_country ?? []).flatMap((c: string) =>
    Countrydata.filter((item: any) => item.iso_3166_1 === c).map((i: any) => i.english_name)
  );

  const trailer = videos.find((v: any) => v.type === "Trailer" && v.site === "YouTube")
    ?? videos.find((v: any) => v.site === "YouTube");

  // "49 hours to watch it all" is read by the at-a-glance tiles in the browser
  // (/api/series-runtime): summing it here was a TMDB call per season, and the
  // build waited for the slowest (up to ~1s on a long series).

  /**
   * Every appended blob is already extracted into a prop of its own above, so
   * shipping the raw object to the browser sends each of them a second time.
   * Only `images.logos` survives the trim, because the hero reads it; backdrops
   * and posters travel as their own props and would otherwise be duplicated
   * too.
   */
  const { images, ...base } = show;
  const showForClient = {
    ...base,
    credits: undefined,
    videos: undefined,
    recommendations: undefined,
    similar: undefined,
    keywords: undefined,
    content_ratings: undefined,
    reviews: undefined,
    // One logo, chosen here. TMDB returns every language's wordmark — 61 for
    // The Matrix — and the client used to receive all of them so `pickLogo`
    // could throw sixty away. Selecting server-side is safe precisely because
    // that function is deterministic: one candidate, same answer.
    images: { logos: [pickLogoEntry(images)].filter(Boolean) },
  };

  // One ranked section replacing the two rails. `created_by` stands in for the
  // director here: series-level `credits.crew` lists one Directing entry out of
  // fifty, because who directed an episode is not a fact about the show.
  const relatedArgs = {
    id: Number(numericId),
    mediaType: "tv",
    title: show.name,
    keywords,
    people: createdBy.map((c: { id: number; name: string }) => ({ id: c.id, name: c.name })),
    collection: null,
    recommendations: show.recommendations?.results ?? [],
    similar: show.similar?.results ?? [],
  } as const;

  return (
    <>
      <JsonLd
        data={[
          tvSeriesLd(show),
          breadcrumbLd([
            { name: "Series", path: "/app/search?browse=1&type=tv" },
            { name: show.name, path: titlePath("tv", show.id, show.name) },
          ]),
        ]}
      />
      <TvDetailClient
        show={showForClient}
        credits={{ crew: crewForSummaries(crew) }}
        cast={cast}
        trailer={trailer}
        videos={videos}
        contentRatings={contentRatings}
        backdrops={backdrops}
        posters={posters}
        keywords={keywords}
        seasons={seasons}
        createdBy={createdBy}
        countryNames={countryNames}
        reviews={reviews}
      >
        {/* Streamed: getRelated is 2.1–5.4s cold and sits near the bottom
            of the page. Nothing above it should wait. MoreLikeThis sets its
            own width and gutter. Inside the client component, so Details can
            come after it (Series board) and the section row stays to the end. */}
        <Suspense fallback={null}>
          <RelatedStream
            {...relatedArgs}
            maker={createdBy[0] ? { id: createdBy[0].id, name: createdBy[0].name, role: "creator" } : null}
          />
        </Suspense>
      </TvDetailClient>
    </>
  );
}
