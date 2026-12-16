"use client";

import { opensLabel } from "@/utils/cinema";
import { useContext } from "react";
import Link from "@components/ui/AppLink";
import UserPrefrenceContext from "@/app/contextAPI/userPrefrence";
import { languageLabel } from "@/staticData/browseFilters";
import { getPosterUrl } from "@/utils/imageUrl";
import { titlePath } from "@/utils/urls";
import { backReason, nextAirLabel, regionName, useBackThisWeek, useInCinemas, useShowNext, type BackShow } from "@components/search/v2/browseData";
import type { CinemaFilm } from "@/app/api/in-cinemas/route";
import BecauseYouLove from "./BecauseYouLove";

const TMDB = "https://image.tmdb.org/t/p";

/**
 * Something new to watch (Home board): what's in cinemas where you are,
 * because you love one of your favourites, and the series you follow that
 * are back this week. Every part is edge-cached for everyone and crossed with
 * your own marks in the browser (search/v2/browseData); each part stays away
 * when it has nothing real to show.
 */
export default function SomethingNew({ me }: { me: string }) {
  const cinemas = useInCinemas();
  const { shows } = useBackThisWeek(4);
  const where = regionName(cinemas.region);
  return (
    <section aria-labelledby="something-new-h" className="flex flex-col gap-10">
      <div>
        <h2 id="something-new-h" className="font-display text-3xl text-ink-0">
          Something new to watch
        </h2>
        <p className="mt-1 text-sm text-ink-500">Chosen from your diary and your favourites. Cinemas are for {where}.</p>
      </div>
      {cinemas.films && cinemas.films.length > 0 && <Cinemas films={cinemas.films} where={where} />}
      <BecauseYouLove me={me} />
      {shows && shows.length > 0 && <BackThisWeek shows={shows} />}
    </section>
  );
}

function Cinemas({ films, where }: { films: CinemaFilm[]; where: string }) {
  const { getStatus } = useContext(UserPrefrenceContext);
  const [lead, ...rest] = films;
  const leadSaved = getStatus(String(lead.id), "movie") === "watchlist";
  return (
    <div>
      <h3 className="mb-3 text-lg font-semibold text-ink-0">In cinemas in {where}</h3>
      <div className="flex flex-wrap gap-4">
        <Link href={titlePath("movie", lead.id, lead.title)} data-theme="dark" className="relative isolate flex min-w-0 grow-999 basis-120 flex-col justify-end overflow-hidden rounded-card bg-page p-5 sm:min-h-72">
          {lead.backdropPath && (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`${TMDB}/w780${lead.backdropPath}`} alt="" loading="lazy" className="absolute inset-0 -z-10 h-full w-full object-cover opacity-60" />
              <span aria-hidden className="absolute inset-0 -z-10 bg-linear-to-t from-page via-page/70 to-transparent" />
            </>
          )}
          <span className="font-mono text-xs uppercase tracking-wider text-ink-400">{opensLabel(lead.releaseDate) ?? "In cinemas now"}{lead.language && lead.language !== "en" && languageLabel(lead.language) ? ` · ${languageLabel(lead.language)}` : ""}</span>
          <span className="mt-1 font-display text-3xl leading-tight text-ink-0">{lead.title}</span>
          {leadSaved ? <span className="mt-1 text-sm text-accent">It&apos;s on your Watch later.</span> : lead.overview && <span className="mt-1 line-clamp-2 max-w-read text-sm text-ink-300">{lead.overview}</span>}
        </Link>
        <ul className="grid min-w-0 grow basis-72 content-start gap-2">
          {rest.slice(0, 4).map((f) => (
            <li key={f.id}>
              <Link href={titlePath("movie", f.id, f.title)} className="flex items-center gap-3 rounded-card p-1.5 transition-colors hover:bg-hover">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={getPosterUrl(f.posterPath, "w92")} alt="" loading="lazy" className="aspect-2/3 w-11 shrink-0 rounded-media bg-hover object-cover" />
                <span className="min-w-0">
                  <strong className="block truncate font-medium text-ink-0">{f.title}</strong>
                  <span className="block truncate text-sm text-ink-500">
                    {[f.language && f.language !== "en" ? languageLabel(f.language) : null, getStatus(String(f.id), "movie") === "watchlist" ? "On your Watch later" : opensLabel(f.releaseDate) ?? "In cinemas now"].filter(Boolean).join(" · ")}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function BackThisWeek({ shows }: { shows: BackShow[] }) {
  const [lead, ...rest] = shows;
  return (
    <div>
      <h3 className="mb-3 text-lg font-semibold text-ink-0">Back this week</h3>
      <div className="flex flex-wrap gap-4">
        <BackLead show={lead} />
        {rest.length > 0 && (
          <ul className="grid min-w-0 grow basis-72 content-start gap-2">
            {rest.map((s) => (
              <BackRow key={s.id} show={s} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function BackLead({ show }: { show: BackShow }) {
  const next = useShowNext(show.id);
  return (
    <Link href={titlePath("tv", show.id, show.name)} className="flex min-w-0 grow-999 basis-120 gap-4 rounded-card border border-line bg-raised p-4 transition-colors hover:bg-hover">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={getPosterUrl(show.posterPath, "w185")} alt="" loading="lazy" className="aspect-2/3 w-20 shrink-0 rounded-media bg-hover object-cover" />
      <span className="flex min-w-0 flex-col gap-1">
        <span className="font-mono text-xs uppercase tracking-wider text-ink-500">{nextAirLabel(next?.next ?? null) ?? "On the air this week"}</span>
        <span className="font-display text-2xl leading-tight text-ink-0">{show.name}</span>
        <span className="text-sm text-ink-400">{backReason(show.status)}</span>
      </span>
    </Link>
  );
}

function BackRow({ show }: { show: BackShow }) {
  const next = useShowNext(show.id);
  return (
    <li>
      <Link href={titlePath("tv", show.id, show.name)} className="flex items-center gap-3 rounded-card p-1.5 transition-colors hover:bg-hover">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={getPosterUrl(show.posterPath, "w92")} alt="" loading="lazy" className="aspect-2/3 w-11 shrink-0 rounded-media bg-hover object-cover" />
        <span className="min-w-0">
          <strong className="block truncate font-medium text-ink-0">{show.name}</strong>
          <span className="block truncate text-sm text-ink-500">{nextAirLabel(next?.next ?? null) ?? backReason(show.status)}</span>
        </span>
      </Link>
    </li>
  );
}
