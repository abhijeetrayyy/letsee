"use client";

import { useContext } from "react";
import Link from "@components/ui/AppLink";
import UserPrefrenceContext from "@/app/contextAPI/userPrefrence";
import { useInView } from "@/hooks/useInView";
import { languageLabel } from "@/staticData/browseFilters";
import { getPosterUrl } from "@/utils/imageUrl";
import { titlePath } from "@/utils/urls";
import { backReason, nextAirLabel, inRegion, stillUrl, useBackThisWeek, useInCinemas, useRegion, useShowNext, type BackShow } from "@components/search/v2/browseData";
import { cinemaWhen } from "@components/search/v2/dates";
import type { CinemaFilm } from "@/app/api/in-cinemas/route";
import NewOnYourServices from "@components/home/NewOnYourServices";
import BecauseYouLove from "./BecauseYouLove";
import { PosterTile, card } from "./parts";

/**
 * Something new to watch (Home board): what's in cinemas where you are, one
 * of them large; because you love one of your favourites; and the series you
 * follow that are back this week. Every part is edge-cached for everyone and
 * crossed with your own marks in the browser (search/v2/browseData); each
 * stays away when it has nothing real to show, and none of it is asked for
 * until the page is scrolled near it.
 */
export default function SomethingNew({ me }: { me: string }) {
  const { ref, inView } = useInView<HTMLElement>();
  const where = inRegion(useRegion());
  const { userPrefrence } = useContext(UserPrefrenceContext);
  // Said only once there is something of yours to choose from.
  const yours = Object.keys(userPrefrence.statuses).length > 0;
  return (
    <section ref={ref} aria-labelledby="something-new-h" className="flex flex-col gap-5 md:gap-8">
      <div>
        <h2 id="something-new-h" className="text-2xl text-ink-0 md:text-3xl">
          Something new to watch
        </h2>
        <p className="mt-1 text-sm text-ink-500 max-md:hidden">{yours ? "Chosen from your diary and your favourites. " : ""}Dates and cinemas are for {where}.</p>
      </div>
      {inView ? (
        <>
          <Cinemas />
          <BecauseYouLove me={me} />
          <BackThisWeek />
          <NewOnYourServices />
        </>
      ) : (
        <div className="h-80" aria-hidden />
      )}
    </section>
  );
}

const heading = "mb-2 font-semibold text-ink-0 md:mb-3.5 md:text-xl";
/** A row that runs off a phone's edge and sits still on a wide screen. */
const row = "no-scrollbar -mx-gutter flex snap-x scroll-px-gutter gap-3 overflow-x-auto px-gutter md:mx-0 md:overflow-visible md:px-0";

/* ── In cinemas ─────────────────────────────────────────────────────────── */

function cinemaLine(f: CinemaFilm, saved: boolean): string {
  const language = f.language && f.language !== "en" ? languageLabel(f.language) : null;
  return [language, saved ? "On your Watch later" : cinemaWhen(f).line].filter(Boolean).join(" · ");
}

function Cinemas() {
  const { films, region } = useInCinemas();
  const { getStatus } = useContext(UserPrefrenceContext);
  const saved = (f: CinemaFilm) => getStatus(String(f.id), "movie") === "watchlist";
  if (!films?.length) return null;
  // The large one needs a still; the busiest film that has one leads.
  const lead = films.find((f) => f.backdropPath) ?? films[0];
  const rest = films.filter((f) => f !== lead).slice(0, 4);
  return (
    <div>
      <h3 className={heading}>In cinemas in {inRegion(region)}</h3>
      <div className="flex flex-col gap-4 md:flex-row md:flex-wrap">
        <Link href={titlePath("movie", lead.id, lead.title)} data-theme="dark" className="group relative isolate flex h-50 min-w-0 items-end overflow-hidden rounded-card bg-page md:h-auto md:min-h-80 md:grow-2 md:basis-130">
          {lead.backdropPath && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={stillUrl(lead.backdropPath)} alt="" loading="lazy" className="absolute inset-0 -z-10 h-full w-full object-cover object-[60%_40%]" />
          )}
          <span aria-hidden className="absolute inset-0 -z-10 bg-linear-to-t from-page/94 via-page/55 via-40% to-transparent to-75%" />
          <span className="flex items-end gap-4.5 px-4 py-3.5 md:px-6 md:py-5.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={getPosterUrl(lead.posterPath, "w185")} alt="" loading="lazy" className="aspect-2/3 w-21 shrink-0 rounded-media object-cover shadow-xl max-md:hidden" />
            <span className="flex min-w-0 flex-col gap-1 md:gap-1.5">
              <span className="font-mono text-xs uppercase tracking-wider text-ink-400">{cinemaLine(lead, saved(lead))}</span>
              <span className="font-display text-2xl font-medium leading-tight text-ink-0 group-hover:underline group-hover:underline-offset-4 md:text-3xl md:leading-tight">{lead.title}</span>
              {lead.overview && <span className="line-clamp-2 text-sm text-ink-400 max-md:hidden">{lead.overview}</span>}
            </span>
          </span>
        </Link>
        <ul className={`${row} md:min-w-0 md:grow-4 md:basis-150 md:gap-4`}>
          {rest.map((f) => (
            <li key={f.id} className="w-30 shrink-0 snap-start md:w-auto md:min-w-0 md:flex-1">
              <PosterTile title={{ itemId: String(f.id), itemType: "movie", itemName: f.title, posterPath: f.posterPath }} line={cinemaLine(f, saved(f))} />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/* ── Back this week ─────────────────────────────────────────────────────── */

function BackThisWeek() {
  const { shows } = useBackThisWeek(3);
  if (!shows?.length) return null;
  const [lead, ...rest] = shows;
  return (
    <div>
      <h3 className={heading}>Back this week</h3>
      <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-stretch md:gap-4">
        <BackLead show={lead} />
        {rest.length > 0 && (
          <div className="flex min-w-0 flex-col gap-3 md:grow md:basis-80">
            <span className="font-mono text-xs uppercase tracking-wider text-ink-500 max-md:hidden">Also back</span>
            <ul className="flex flex-1 flex-col gap-3">
              {rest.map((s) => (
                <BackRow key={s.id} show={s} />
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

function BackLead({ show }: { show: BackShow }) {
  const next = useShowNext(show.id);
  return (
    <Link href={titlePath("tv", show.id, show.name)} className={`group flex min-w-0 flex-wrap overflow-hidden transition-colors hover:bg-hover md:grow-2 md:basis-140 ${card}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={show.backdropPath ? stillUrl(show.backdropPath) : getPosterUrl(show.posterPath, "w500")} alt="" loading="lazy" className="h-40 min-w-0 grow basis-70 bg-hover object-cover object-[60%_30%] md:h-55" />
      <span className="flex min-w-0 grow basis-65 flex-col justify-center gap-2 px-4 py-3.5 md:px-5.5 md:py-5">
        <span className="font-mono text-xs uppercase tracking-wider text-accent">{nextAirLabel(next?.next ?? null) ?? "On the air this week"}</span>
        <span className="font-display text-2xl font-medium leading-tight text-ink-0 group-hover:underline group-hover:underline-offset-4 md:text-3xl md:leading-tight">{show.name}</span>
        <span className="text-sm text-ink-400">{backReason(show.status)}</span>
      </span>
    </Link>
  );
}

function BackRow({ show }: { show: BackShow }) {
  const next = useShowNext(show.id);
  return (
    <li className="flex-1">
      <Link href={titlePath("tv", show.id, show.name)} className={`group flex h-full items-center gap-3.5 p-3 transition-colors hover:bg-hover ${card}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={getPosterUrl(show.posterPath, "w154")} alt="" loading="lazy" className="aspect-2/3 w-10 shrink-0 rounded-media bg-hover object-cover md:w-13" />
        <span className="flex min-w-0 flex-col gap-0.5">
          <strong className="font-semibold leading-snug text-ink-0">{show.name}</strong>
          <span className="text-sm text-ink-400">{nextAirLabel(next?.next ?? null) ?? backReason(show.status)}</span>
        </span>
      </Link>
    </li>
  );
}
