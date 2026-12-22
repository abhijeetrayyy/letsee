import { Metadata } from "next";
import { tmdbFetchJson, tmdbMissing } from "@/utils/tmdb";
import { crewForSummaries } from "@components/detail/CrewBlock";
import { CAST_SHOWN, POSTERS_SHOWN, STILLS_SHOWN, trimReleaseDates, trimReviews, trimVideos } from "@/utils/title/trim";
import { notFound } from "next/navigation";
import MovieDetailClient from "./MovieDetailClient";
import { Countrydata } from "@/staticData/countryName";
import { Suspense, cache } from "react";
import RelatedStream from "@components/detail/RelatedStream";
import { parseRouteId } from "@/utils/urls";
import { pickLogoEntry } from "@/utils/title/logo";
import { absoluteUrl } from "@/utils/siteUrl";
import { titlePath } from "@/utils/urls";
import JsonLd from "@components/seo/JsonLd";
import { movieLd, breadcrumbLd } from "@/utils/structuredData";
import { shareImage } from "@/utils/shareImage";

/**
 * Cached, not re-rendered for every visitor.
 *
 * This page reads nothing about who is asking — every byte it renders comes
 * from TMDB, and the reader's own state (watched, rating, the room) is fetched
 * client-side after hydration. So the HTML is identical for everyone, and
 * re-rendering it per request was buying nothing.
 *
 * It was buying nothing at a price. Every request was a function invocation
 * plus a full origin transfer from Compute to the CDN, and once the sitemap
 * invited crawlers to 1021 of these URLs that became the whole hosting bill:
 * 13.01GB of Fast Origin Transfer against a 10GB limit, and 1.1M invocations
 * against 1M. With ISR the second hit on a URL is served from the edge and
 * costs neither.
 *
 * An hour is chosen against what actually changes here: TMDB facts, which the
 * data-cache calls below already hold for 600-3600s anyway.
 */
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

/**
 * Empty on purpose, and it is the line that actually enables caching.
 *
 * `revalidate` alone does nothing on a dynamic segment: without
 * `generateStaticParams` Next treats `[id]` as fully dynamic and answers every
 * request with `Cache-Control: private, no-store`. Measured — the static `/`
 * returned `s-maxage=31536000` from the same build while this route returned
 * no-store.
 *
 * Returning `[]` prerenders nothing at build time (there is no sensible list of
 * films to bake in) while telling Next the route is statically generated with
 * an on-demand fallback. The first request for a URL renders and caches it; the
 * rest are served from the edge until `revalidate` expires.
 */
export async function generateStaticParams() {
  return [];
}

type PageProps = { params: Promise<{ id: string }> };


/**
 * Eight appended keys on one request.
 *
 * `append_to_response` caps at twenty remote calls — a twenty-first returns a
 * 400 rather than dropping the extra quietly — so there is room here, but the
 * budget is worth stating because two things people reach for cannot use it at
 * all. Watch providers live at `watch/providers`, with a slash, which append
 * does not accept; and a collection is its own resource. Both are fetched from
 * the client instead, by the components that need them.
 *
 * `images` is what carries the title's logo artwork. TMDB returns every
 * language's logo under that key with no `include_image_language` parameter,
 * which is why the hero can print a film's own wordmark without a second call.
 */
// React.cache'd: generateMetadata and the page share one request and one throttle slot.
const getMovie = cache(async (id: string) => {
  return tmdbFetchJson<any>(
    `https://api.themoviedb.org/3/movie/${id}?append_to_response=credits,videos,images,recommendations,similar,keywords,release_dates,reviews`,
    "Movie detail",
    {
      // A day. This caps the page's own cache — Next takes the minimum of the
      // route revalidate and every fetch inside it, so leaving this at an hour
      // silently held the page at an hour too. A released film's facts do not
      // change within a day.
      revalidate: 86400,
    }
  );
});

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const numericId = parseRouteId(id);
  if (!numericId) return { title: "Movie Not Found" };
  const result = await getMovie(numericId);
  const movie = result.data;
  if (!movie) return { title: "Movie Not Found" };

  const year = movie.release_date ? String(movie.release_date).slice(0, 4) : null;
  // The year disambiguates the many films that share a title, in the one place
  // a person scanning results actually reads.
  const title = year ? `${movie.title} (${year})` : movie.title;
  const description =
    (movie.tagline && String(movie.tagline).trim()) ||
    (movie.overview ? String(movie.overview).slice(0, 200) : "") ||
    `Where to watch ${movie.title}, what people thought of it, and who made it.`;
  const canonical = absoluteUrl(titlePath("movie", movie.id, movie.title));
  const share = shareImage(movie.backdrop_path, movie.poster_path, movie.title);

  return {
    title,
    description,
    // Points at the slugged form, so an index consolidates there rather than
    // treating /app/movie/550 and /app/movie/550-fight-club as two pages.
    alternates: { canonical },
    openGraph: {
      type: "video.movie",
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

export default async function MoviePage({ params }: PageProps) {
  const { id } = await params;
  const numericId = parseRouteId(id);
  if (!numericId) return notFound();

  const result = await getMovie(numericId);
  const movie = result.data;
  // Not found only when TMDB says so; anything passing throws, so it isn't
  // cached and the next visit tries again (this used to cache "unavailable").
  if (!movie) {
    if (tmdbMissing(result)) return notFound();
    throw new Error(result.error ?? "TMDB didn't answer");
  }

  /**
   * Trimmed at the boundary, not passed straight through.
   *
   * Measured on the live page: 432 image objects at 184 bytes each and 214
   * people at 315 bytes each — about 143KB of the 221KB script payload, most of
   * it fields nothing renders. A TMDB image carries aspect_ratio, iso_639_1,
   * iso_3166_1, vote_average, vote_count, width and height; MediaGallery reads
   * `file_path`. A credit carries adult, gender, popularity,
   * known_for_department, original_name and credit_id; CastRow reads four
   * fields and CrewBlock five.
   *
   * Same move as the season episode lists, and the same reasoning: the cheapest
   * bytes are the ones never sent. Every field kept below was found by reading
   * what the components actually dereference, not by guessing.
   */
  /**
   * And only as many as are shown (25 Oct 2026). The cast row shows twenty
   * (the count travels on its own), the crew block shows the first six of each
   * department and the ranked jobs (`crewForSummaries`), the gallery twelve
   * stills and eight posters. Inception sent its whole cast, its whole crew and
   * ~150 posters: 130KB of the page's data, for a row of twenty faces.
   */
  const rawCredits = movie.credits ?? { cast: [], crew: [] };
  const credits = {
    cast: (rawCredits.cast ?? []).slice(0, CAST_SHOWN).map((c: any) => ({
      id: c.id,
      name: c.name,
      character: c.character,
      profile_path: c.profile_path,
    })),
    crew: crewForSummaries(
      (rawCredits.crew ?? []).map((c: any) => ({
        id: c.id,
        name: c.name,
        job: c.job,
        department: c.department,
        profile_path: c.profile_path,
      })),
    ),
  };
  const videos = trimVideos(movie.videos?.results);
  const justPath = (i: any) => ({ file_path: i.file_path });
  const backdrops = (movie.images?.backdrops ?? []).slice(0, STILLS_SHOWN).map(justPath);
  const posters = (movie.images?.posters ?? []).slice(0, POSTERS_SHOWN).map(justPath);
  const keywords = movie.keywords?.keywords ?? movie.keywords?.results ?? [];
  const collection = movie.belongs_to_collection ?? null;
  const directors = credits.crew.filter((c: { job?: string }) => c.job === "Director");
  const originCountries = movie.origin_country ?? [];
  const countryNames = originCountries.flatMap((c: string) =>
    Countrydata.filter((item: any) => item.iso_3166_1 === c).map((i: any) => i.english_name)
  );

  const releaseDates = trimReleaseDates(movie.release_dates?.results);
  const reviews = trimReviews(movie.reviews?.results);

  /**
   * Every appended blob above is already extracted into a prop of its own, so
   * handing the raw object to the browser would send each of them a second
   * time — `images` in particular carries every backdrop and poster TMDB holds,
   * which MediaGallery already receives directly. Only `images.logos` survives,
   * because the hero reads it to print the film's own wordmark.
   */
  const { images, ...base } = movie;
  const movieForClient = {
    ...base,
    credits: undefined,
    videos: undefined,
    recommendations: undefined,
    similar: undefined,
    keywords: undefined,
    release_dates: undefined,
    reviews: undefined,
    // One logo, chosen here. TMDB returns every language's wordmark — 61 for
    // The Matrix — and the client used to receive all of them so `pickLogo`
    // could throw sixty away. Selecting server-side is safe precisely because
    // that function is deterministic: one candidate, same answer.
    images: { logos: [pickLogoEntry(images)].filter(Boolean) },
  };

  // One ranked, reasoned section in place of the two rails that used to render
  // TMDB's `recommendations` and `similar` lists side by side without saying
  // why anything was in either. Both lists already arrive on the single
  // append_to_response call above, so the pool costs nothing.
  const relatedArgs = {
    // `numericId`, not `id` — the route param is "497-The-Green-Mile", and
    // Number() of that is NaN, which would stop the seed excluding itself.
    id: Number(numericId),
    mediaType: "movie",
    title: movie.title,
    keywords,
    people: directors.map((d: { id: number; name: string }) => ({ id: d.id, name: d.name })),
    collection: collection ? { id: collection.id, name: collection.name } : null,
    recommendations: movie.recommendations?.results ?? [],
    similar: movie.similar?.results ?? [],
  } as const;


  const trailer = videos.find((v: any) => v.type === "Trailer" && v.site === "YouTube")
    ?? videos.find((v: any) => v.site === "YouTube");

  return (
    <>
      {/* Served in the HTML, not added on hydration — crawlers read the former. */}
      <JsonLd
        data={[
          movieLd(movie),
          breadcrumbLd([
            { name: "Films", path: "/app/search?browse=1" },
            { name: movie.title, path: titlePath("movie", movie.id, movie.title) },
          ]),
        ]}
      />
      <MovieDetailClient
        movie={movieForClient}
        directors={directors}
        credits={credits}
        trailer={trailer}
        videos={videos}
        releaseDates={releaseDates}
        countryNames={countryNames}
        backdrops={backdrops}
        posters={posters}
        keywords={keywords}
        collection={collection}
        reviews={reviews}
      >
        {/* Streamed: getRelated is 2.1–5.4s cold and sits at the bottom
            of the page. Nothing above it should wait. MoreLikeThis sets its
            own width and gutter. Inside the client component, so the section
            row stays under the bar to the end of the page. */}
        <Suspense fallback={null}>
          <RelatedStream
            {...relatedArgs}
            maker={directors[0] ? { id: directors[0].id, name: directors[0].name, role: "director" } : null}
          />
        </Suspense>
      </MovieDetailClient>
    </>
  );
}
