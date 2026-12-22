"use client";

import { Fragment, useEffect } from "react";
import Link from "@components/ui/AppLink";
import { rememberOpened } from "@/lib/people/lastNight";
import { useCountry } from "@/app/contextAPI/countryContext";
import { movieCertification, tvCertification } from "@/utils/title/certification";
import { pickLogo, formatRuntime, type LogoSource } from "@/utils/title/logo";
import { compactCount } from "@/utils/title/glance";
import { buildBrowseUrl } from "@/utils/browseUrl";
import { personPath } from "@/utils/urls";
import { releaseInfo } from "@/utils/releaseInfo";
import type { CreditLine } from "./titleWords";

/**
 * Who this title is, said once, at the left of the hero (Main, Series,
 * FilmPhone, SeriesPhone boards): a small line saying what it is, the title in
 * its own lettering, one line of facts, the tagline, the synopsis, and who
 * made it. The controls are ds/TitleActions, placed under this by the frame
 * (TitleChrome).
 *
 * The heading is the title's own artwork wherever TMDB has it, which measured
 * 12 titles out of 12 — including the Indian ones, which is where a feature
 * like this usually falls over — and the display serif where it doesn't.
 *
 * A phone has less room and the still above it: no small line, no credits,
 * and a series names its network instead of its genres.
 */

export type TitleIdentityView = {
  id: number | string;
  title: string;
  tagline: string | null;
  overview: string | null;
  /** Raw TMDB path. */
  posterPath: string | null;
  adult: boolean;
  genres: { id: number; name: string }[];
  /** TMDB `images`, or the `logos` array off it. */
  logos: LogoSource;
  /** Release year (film) or first-air year (series). */
  year: string | null;
  /** Series only, and only when the show has stopped and it differs. */
  endYear: string | null;
  /** Series only: still being made, so its years are left open ("2022–"). */
  running: boolean;
  /** Film only, in minutes. */
  runtime: number | null;
  /** Series only. */
  seasonCount: number | null;
  episodeCount: number | null;
  /** Series only: minutes an episode, when TMDB gives one. */
  episodeRuntime: number | null;
  /** Series only. */
  network: string | null;
  voteAverage: number | null;
  voteCount: number | null;
  /** Film certification source: `release_dates.results`. */
  releaseDates?: { iso_3166_1?: string; release_dates?: { certification?: string }[] }[];
  /** Series certification source: `content_ratings.results`. */
  contentRatings?: { iso_3166_1?: string; rating?: string }[];
};

/**
 * Four lines of synopsis is roughly 300 characters in the 560px column and
 * roughly 200 on a phone. Overviews measured across twelve titles run 100-385
 * characters, median 198. Nothing here can measure the rendered text, so the
 * control is rendered for anything over the phone figure and hidden at `md`
 * for the middle band, where there is nothing left to reveal.
 */
const EXPAND_ALWAYS = 300;
const EXPAND_ON_PHONE = 200;

/** Fewer votes than this and an average is a handful of people, not a score. */
const MIN_VOTES = 50;

type Segment = { key: string; node: React.ReactNode; title?: string; on?: "wide" | "phone" };

export default function TitleIdentity({
  kind,
  view,
  kicker,
  creditLines = [],
  notice,
}: {
  kind: "movie" | "tv";
  view: TitleIdentityView;
  /** "Film · Part two of three", "Series · Apple TV · Still running". */
  kicker: string;
  /** One line: "Directed by … · From the novel by … · Score by …". */
  creditLines?: CreditLine[];
  /** Sits under the facts: "In cinemas 16 December". */
  notice?: React.ReactNode;
}) {
  // Client-side, so the route stays static and the certificate follows the
  // country selector without a round trip.
  const { country } = useCountry();
  const cert = kind === "movie" ? movieCertification(view.releaseDates, country) : tvCertification(view.contentRatings, country);

  const logo = pickLogo(view.logos);
  // An evening visit is an intent; tomorrow morning Home asks how it went.
  useEffect(() => {
    rememberOpened({
      itemId: String(view.id),
      itemType: kind === "tv" ? "tv" : "movie",
      itemName: view.title,
      imageUrl: view.posterPath ?? null,
    });
  }, [view.id, view.title, view.posterPath, kind]);

  const overview = view.overview?.trim() ?? "";
  // It's set in italics, so it needs no quote marks of its own.
  const tagline = (view.tagline ?? "").trim().replace(/^["“”']+|["“”']+$/g, "");

  const segments: Segment[] = [];
  const years = view.running ? `${view.year}–` : view.endYear && view.endYear !== view.year ? `${view.year}–${view.endYear}` : view.year;
  if (view.year && years) segments.push({ key: "years", node: years });
  if (cert) {
    segments.push({
      key: "cert",
      // The country travels with a borrowed rating. A US certificate shown
      // unlabelled to an Indian reader is a confident lie; labelled, it is a
      // useful approximation.
      node: (
        <>
          <span className="rounded border border-line-input px-1.5 py-0.5 font-mono text-xs text-ink-0">{cert.value}</span>
          {!cert.isLocal && <span className="ml-1.5 font-mono text-xs text-ink-500">{cert.country}</span>}
        </>
      ),
      title: cert.isLocal ? undefined : `Certificate issued in ${cert.country}`,
    });
  }
  if (kind === "movie") {
    const runtime = formatRuntime(view.runtime);
    if (runtime) segments.push({ key: "runtime", node: runtime });
  } else {
    const seasons = count(view.seasonCount, "season");
    const episodes = count(view.episodeCount, "episode");
    if (seasons || episodes) {
      segments.push({
        key: "size",
        node: (
          <>
            {seasons ?? episodes}
            {seasons && episodes && <span className="hidden md:inline"> · {episodes}</span>}
          </>
        ),
      });
    }
    if (view.episodeRuntime) segments.push({ key: "each", node: `About ${formatRuntime(view.episodeRuntime)} each`, on: "wide" });
    if (view.network) segments.push({ key: "network", node: view.network, on: "phone" });
  }
  if (view.genres.length > 0) {
    segments.push({
      key: "genres",
      on: kind === "tv" && view.network ? "wide" : undefined,
      // Still links: a genre is a door to more of this. Three is the whole
      // line's width, and TMDB hands out five.
      node: view.genres.slice(0, 3).map((g, i) => (
        <Fragment key={g.id}>
          {i > 0 && ", "}
          <Link href={buildBrowseUrl({ type: kind, genre: String(g.id) })} className="transition-colors hover:text-ink-0">
            {i === 0 && g.name === "Science Fiction" ? (
              // The board's own shorthand: a phone's line has room for one long word.
              <>
                <span className="md:hidden">Sci-fi</span>
                <span className="hidden md:inline">Science fiction</span>
              </>
            ) : i === 0 ? (
              sentence(g.name)
            ) : (
              lower(g.name)
            )}
          </Link>
        </Fragment>
      )),
    });
  }
  if (view.voteAverage && (view.voteCount ?? 0) >= MIN_VOTES) {
    segments.push({
      key: "score",
      title: `${compactCount(view.voteCount!)} votes on TMDB`,
      node: (
        <>
          <span className="font-mono text-xs text-ink-500">TMDB</span> <span className="text-ink-0">{view.voteAverage.toFixed(1)}</span>
        </>
      ),
    });
  }

  const expandable = overview.length > EXPAND_ON_PHONE;
  const phoneOnlyExpand = overview.length <= EXPAND_ALWAYS;
  const body = "text-sm leading-relaxed text-ink-400 md:text-base md:leading-relaxed";

  return (
    <div className="flex flex-col items-start gap-3 md:gap-4.5">
      <p className="hidden font-mono text-xs uppercase tracking-widest text-ink-400 md:block">{kicker}</p>

      {logo ? (
        <div className="w-67.5 max-w-full md:w-110">
          {/* The outline must not depend on an image loading, or on TMDB
              having one. The <h1> is always here and always carries the name;
              the artwork is decorative beside it, so its alt stays empty
              rather than reading the same words twice. */}
          <h1 className="sr-only">{view.title}</h1>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={logo.url}
            alt=""
            className="h-auto max-h-28 w-auto max-w-full object-contain object-left drop-shadow-[0_2px_12px_color-mix(in_oklab,var(--color-page)_60%,transparent)] md:max-h-44"
            decoding="async"
          />
        </div>
      ) : (
        <h1 className="text-balance font-display text-4xl font-medium leading-tight text-ink-0 md:text-6xl md:leading-none">{view.title}</h1>
      )}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-ink-400 md:gap-x-4 md:gap-y-2.5 md:text-base">
        {segments.map((s) => (
          <span key={s.key} title={s.title} className={s.on === "wide" ? "hidden md:inline" : s.on === "phone" ? "md:hidden" : undefined}>
            {s.node}
          </span>
        ))}
      </div>

      {notice}

      {/* A series' first screen on a phone belongs to its next episode. */}
      {tagline && <p className={`font-display text-2xl italic leading-tight text-ink-0 ${kind === "tv" ? "hidden md:block" : ""}`}>{tagline}</p>}

      {/* A <details> rather than a useState, because this is the hero of a
          server-rendered page and an expander is exactly what the element is
          for. No hydration, no layout read, works before the JS lands. */}
      {overview &&
        (expandable ? (
          <details className="group">
            <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
              <span className={`line-clamp-4 whitespace-pre-line text-pretty group-open:hidden ${body} ${phoneOnlyExpand ? "md:line-clamp-none" : ""}`}>{overview}</span>
              <span className={`mt-1 inline-block text-sm font-medium text-ink-0 underline decoration-line-input underline-offset-4 group-open:hidden ${phoneOnlyExpand ? "md:hidden" : ""}`}>
                Read more
              </span>
              <span className="hidden text-sm font-medium text-ink-0 underline decoration-line-input underline-offset-4 group-open:inline-block">Show less</span>
            </summary>
            <p className={`mt-1 whitespace-pre-line text-pretty ${body}`}>{overview}</p>
          </details>
        ) : (
          <p className={`whitespace-pre-line text-pretty ${body}`}>{overview}</p>
        ))}

      {/* Two names a role at most: the full list is in the cast sheet. */}
      {creditLines.length > 0 && (
        <p className="hidden text-sm text-ink-500 md:block">
          {creditLines.map((line, i) => (
            <Fragment key={line.label}>
              {i > 0 && " · "}
              {line.label}{" "}
              {line.people.slice(0, line.people.length === 2 ? 2 : 1).map((person, n) => (
                <Fragment key={person.id}>
                  {n > 0 && " and "}
                  <Link href={personPath(person.id, person.name)} className="text-ink-0 underline-offset-4 hover:underline">
                    {person.name}
                  </Link>
                </Fragment>
              ))}
              {line.people.length > 2 && ` and ${line.people.length - 1} others`}
            </Fragment>
          ))}
        </p>
      )}
    </div>
  );
}

const count = (n: number | null, word: string) => (n && n > 0 ? `${n} ${word}${n === 1 ? "" : "s"}` : null);

/** "Science Fiction" → "science fiction", leaving "TV" and "Sci-Fi" readable. */
const lower = (s: string) =>
  s
    .split(" ")
    .map((w) => (w === w.toUpperCase() && /[A-Z]/.test(w) ? w : w.toLowerCase()))
    .join(" ");
const sentence = (s: string) => {
  const t = lower(s);
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/* ── Normalisers ──
   The two clients hand over TMDB's shapes; the component sees one shape. These
   live here so the field names can never drift apart from the view model. */

type MovieSource = {
  id: number | string;
  title?: string | null;
  tagline?: string | null;
  overview?: string | null;
  poster_path?: string | null;
  adult?: boolean;
  genres?: { id: number; name: string }[] | null;
  images?: { logos?: unknown } | null;
  release_date?: string | null;
  runtime?: number | null;
  vote_average?: number | null;
  vote_count?: number | null;
};

export function movieIdentity(movie: MovieSource, releaseDates?: TitleIdentityView["releaseDates"]): TitleIdentityView {
  return {
    id: movie.id,
    title: movie.title ?? "",
    tagline: movie.tagline ?? null,
    overview: movie.overview ?? null,
    posterPath: movie.poster_path ?? null,
    adult: movie.adult ?? false,
    genres: movie.genres ?? [],
    logos: (movie.images ?? null) as LogoSource,
    year: releaseInfo(movie.release_date).year,
    endYear: null,
    running: false,
    runtime: movie.runtime ?? null,
    seasonCount: null,
    episodeCount: null,
    episodeRuntime: null,
    network: null,
    voteAverage: movie.vote_average ?? null,
    voteCount: movie.vote_count ?? null,
    releaseDates,
  };
}

type TvSource = {
  id: number | string;
  name?: string | null;
  tagline?: string | null;
  overview?: string | null;
  poster_path?: string | null;
  adult?: boolean;
  genres?: { id: number; name: string }[] | null;
  images?: { logos?: unknown } | null;
  first_air_date?: string | null;
  last_air_date?: string | null;
  number_of_seasons?: number | null;
  number_of_episodes?: number | null;
  episode_run_time?: number[] | null;
  networks?: { name?: string }[] | null;
  in_production?: boolean;
  vote_average?: number | null;
  vote_count?: number | null;
};

export function tvIdentity(show: TvSource, contentRatings?: TitleIdentityView["contentRatings"]): TitleIdentityView {
  const first = releaseInfo(show.first_air_date).year;
  const last = releaseInfo(show.last_air_date).year;
  return {
    id: show.id,
    title: show.name ?? "",
    tagline: show.tagline ?? null,
    overview: show.overview ?? null,
    posterPath: show.poster_path ?? null,
    adult: show.adult ?? false,
    genres: show.genres ?? [],
    logos: (show.images ?? null) as LogoSource,
    year: first,
    // A running show's last_air_date is only its most recent episode, and
    // "2016–2025" on something still airing reads as finished.
    endYear: show.in_production ? null : last,
    running: show.in_production === true,
    runtime: null,
    seasonCount: show.number_of_seasons ?? null,
    episodeCount: show.number_of_episodes ?? null,
    episodeRuntime: show.episode_run_time?.find((m) => m > 0) ?? null,
    network: show.networks?.[0]?.name?.trim() || null,
    voteAverage: show.vote_average ?? null,
    voteCount: show.vote_count ?? null,
    contentRatings,
  };
}
