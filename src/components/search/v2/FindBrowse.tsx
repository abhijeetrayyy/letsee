"use client";

import { useContext } from "react";
import useSWR from "swr";
import { ArrowRight } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import FollowButton from "@components/profile/FollowButton";
import UserPrefrenceContext from "@/app/contextAPI/userPrefrence";
import { fetchRoomList, type RoomPerson } from "@/lib/db/rooms";
import { fetchMyNeighbours } from "@/lib/db/taste";
import { visibilityOf } from "@/lib/db/search";
import { fetchListsBy, fetchPopularLists, type ListCard } from "@/lib/db/lists";
import { buildBrowseUrl } from "@/utils/browseUrl";
import { getPosterUrl } from "@/utils/imageUrl";
import { listPath, titlePath } from "@/utils/urls";
import { languageLabel } from "@/staticData/browseFilters";
import type { CinemaFilm } from "@/app/api/in-cinemas/route";
import type { OnAirShow } from "@/app/api/on-air/route";
import MoodThreads from "./MoodThreads";
import { backReason, inRegion, stillUrl, useBackThisWeek, useInCinemas, useOnAir, useShowNext } from "./browseData";
import { cinemaWhen, nextAirParts, openingDay } from "./dates";
import { Later, SectionHead, scroller } from "./sections";

/** A short, opinionated set — the full genre list is a wall, not a prompt. */
const GENRES = [
  { id: 18, name: "Drama" },
  { id: 35, name: "Comedy" },
  { id: 53, name: "Thriller" },
  { id: 10749, name: "Romance" },
  { id: 878, name: "Sci-Fi" },
  { id: 27, name: "Horror" },
  { id: 16, name: "Animation" },
  { id: 99, name: "Documentary" },
  { id: 28, name: "Action" },
];

const container = "mx-auto w-full max-w-app px-gutter";
const paper = "rounded-card border border-line bg-raised transition-colors hover:bg-hover";

/**
 * Find before you type, and below an open search on a computer (Find board):
 * browsing by mood, what's in cinemas where you are, the series that are back
 * this week, people to find, and lists. Everything shared by everyone is
 * cached at the edge (threads, cinemas, on the air); everything about you is
 * read in the browser under your own RLS or taken from your marks, already
 * loaded. Past the moods, each part waits until it is scrolled near.
 */
export default function FindBrowse({ me, yourPeople, onOpenBrowse }: { me: string | null; yourPeople: RoomPerson[]; /** Browse is opening in this page's place: let go of the search. */ onOpenBrowse: () => void }) {
  // Browse opens in place: the History API, so the static Find page isn't fetched again.
  const openBrowse = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    window.history.pushState(null, "", e.currentTarget.getAttribute("href"));
    window.scrollTo({ top: 0, behavior: "instant" });
    onOpenBrowse();
  };

  return (
    <div className="flex flex-col gap-12 md:gap-20">
      <div className={container}>
        <MoodThreads signedIn={!!me} onOpen={openBrowse} />
      </div>

      <Later height="h-120">
        <InCinemas />
      </Later>

      <div className={`${container} flex flex-col gap-12 md:gap-20`}>
        <Later height="h-120">
          <BackThisWeek />
        </Later>
        {me && (
          <Later height="h-72">
            <PeopleToFind me={me} />
          </Later>
        )}
        <Later height="h-72">
          <Lists people={yourPeople} signedIn={!!me} />
        </Later>

        <section aria-labelledby="browse-h">
          <SectionHead id="browse-h" title="Browse everything">
            Every film and series on TMDB, by genre, language and decade.
          </SectionHead>
          <ul className="flex flex-wrap gap-2">
            {[
              { label: "All films", href: buildBrowseUrl({}) },
              { label: "All series", href: buildBrowseUrl({ type: "tv" }) },
              ...GENRES.map((g) => ({ label: g.name, href: buildBrowseUrl({ genre: String(g.id) }) })),
            ].map((x, i) => (
              <li key={x.label}>
                <Link href={x.href} onClick={openBrowse} className={`inline-flex min-h-11 items-center rounded-full border bg-raised px-4 text-sm text-ink-0 transition-colors hover:bg-hover ${i < 2 ? "border-ink-0 font-semibold" : "border-line-strong"}`}>
                  {x.label}
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <p className="text-xs text-ink-500">Data and images from TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
      </div>
    </div>
  );
}

/* ── In cinemas: a film band ─────────────────────────────────────────────── */

/** Opening within this many days gets a card of its own, not a place in the row. */
const SOON = 7;

function InCinemas() {
  const { getStatus } = useContext(UserPrefrenceContext);
  const { region, films } = useInCinemas();
  if (films && films.length === 0) return null;
  const where = inRegion(region);
  const saved = (f: CinemaFilm) => getStatus(String(f.id), "movie") === "watchlist";
  const opening = (films ?? []).filter((f) => { const d = cinemaWhen(f).opensIn; return d !== null && d <= SOON; }).slice(0, 2);
  const showing = (films ?? []).filter((f) => !opening.includes(f)).slice(0, 8);
  return (
    <section aria-labelledby="cinema-h" data-theme="dark" className="bg-page py-10 md:py-16">
      <div className={container}>
        <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 md:mb-7">
          <div>
            <p className="mb-1.5 font-mono text-xs uppercase tracking-wider text-ink-500">In {where} · this week</p>
            <h2 id="cinema-h" className="text-2xl leading-tight text-ink-0 md:text-4xl md:leading-tight">
              In cinemas now
            </h2>
          </div>
          <Link href="/app/tonight" className="btn-secondary min-h-11 px-4.5 text-sm">
            Going with someone? Decide together
          </Link>
        </div>
        {!films ? (
          <div className="h-64 rounded-card bg-raised" aria-hidden />
        ) : (
          <ul className={`${scroller} sm:grid-cols-4 sm:gap-y-5 lg:grid-cols-8`}>
            {showing.map((f) => {
              const lang = f.language && f.language !== "en" ? languageLabel(f.language) : null;
              return (
                <li key={f.id} className="w-30 min-w-0 shrink-0 snap-start sm:w-auto">
                  <Link href={titlePath("movie", f.id, f.title)} className="group flex flex-col gap-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={getPosterUrl(f.posterPath, "w342")} alt="" loading="lazy" className="aspect-2/3 w-full rounded-media bg-raised object-cover transition-opacity group-hover:opacity-90" />
                    <span className="flex flex-col gap-0.5">
                      <strong className="line-clamp-3 text-sm font-semibold leading-snug text-ink-0">{f.title}</strong>
                      <span className="font-mono text-xs uppercase leading-snug tracking-wide text-ink-500">{[saved(f) ? "On your Watch later" : cinemaWhen(f).line, lang].filter(Boolean).join(" · ")}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}

        {opening.length > 0 && (
          <div className="mt-7 md:mt-9">
            <h3 className="mb-3.5 font-mono text-xs font-normal uppercase tracking-wider text-ink-500">Opening this week</h3>
            <ul className="grid gap-4 md:grid-cols-2">
              {opening.map((f) => (
                <li key={f.id}>
                  <Link href={titlePath("movie", f.id, f.title)} className="group flex h-full gap-4.5 rounded-card border border-line-strong bg-raised p-4 transition-colors hover:bg-hover">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={getPosterUrl(f.posterPath, "w185")} alt="" loading="lazy" className="aspect-2/3 w-20 shrink-0 self-start rounded-media bg-hover object-cover md:w-24" />
                    <span className="flex min-w-0 flex-col gap-1.5">
                      <span className="font-mono text-xs uppercase tracking-wide text-accent">{f.releaseDate ? openingDay(f.releaseDate) : "This week"}</span>
                      <strong className="font-display text-2xl font-medium leading-tight text-ink-0">{f.title}</strong>
                      {f.overview && <span className="line-clamp-3 text-sm text-ink-400">{f.overview}</span>}
                      <span className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-accent">
                        {saved(f) ? "On your Watch later" : "See the film"}
                        <ArrowRight className="size-4" aria-hidden />
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
        <p className="mt-6 text-xs text-ink-500">What TMDB lists as showing in {where}.</p>
      </div>
    </section>
  );
}

/* ── Back this week ──────────────────────────────────────────────────────── */

/**
 * The series you follow with a new episode this week. Following none (or
 * signed out), it is the most-watched ones on the air instead, and says that.
 */
function BackThisWeek() {
  const { shows } = useBackThisWeek(6);
  const none = shows !== null && shows.length === 0;
  const onAir = useOnAir(none);
  const cards: (OnAirShow & { status?: string })[] = shows?.length ? shows : (onAir ?? []).filter((s) => s.backdropPath).slice(0, 6);
  if (!cards.length) return null;
  return (
    <section aria-labelledby="back-h">
      <SectionHead id="back-h" title={none ? "On the air this week" : "Back this week"}>
        {none ? "Series with a new episode in the next seven days." : "Series you follow with a new episode in the next seven days."} Dates are when it first airs.
      </SectionHead>
      <ul className={`${scroller} sm:grid-cols-2 sm:gap-x-5 sm:gap-y-6 lg:grid-cols-3`}>
        {cards.map((s) => (
          <BackCard key={s.id} show={s} />
        ))}
      </ul>
    </section>
  );
}

function BackCard({ show }: { show: OnAirShow & { status?: string } }) {
  const next = nextAirParts(useShowNext(show.id)?.next ?? null);
  return (
    <li className="w-70 shrink-0 snap-start sm:w-auto">
      <Link href={titlePath("tv", show.id, show.name)} className="group flex flex-col gap-3">
        <span data-theme="dark" className="relative block overflow-hidden rounded-card bg-page aspect-video">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={show.backdropPath ? stillUrl(show.backdropPath) : getPosterUrl(show.posterPath, "w500")} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-opacity group-hover:opacity-90" />
          <span aria-hidden className="absolute inset-0 bg-linear-to-t from-page/90 to-transparent to-55%" />
          <span className="absolute left-4 top-3.5 rounded-full bg-page/80 px-2.5 py-1.5 font-mono text-xs uppercase leading-none tracking-wide text-ink-0">{next?.when ?? "This week"}</span>
          <span className="absolute inset-x-4 bottom-3.5 flex flex-col gap-0.5">
            {next && <span className="font-mono text-xs uppercase tracking-wider text-ink-400">{next.episode}</span>}
            <strong className="line-clamp-2 text-xl font-semibold leading-snug text-ink-0">{show.name}</strong>
          </span>
        </span>
        {show.status && <span className="text-sm text-ink-400">{backReason(show.status)}</span>}
      </Link>
    </li>
  );
}

/* ── People to find ──────────────────────────────────────────────────────── */

/**
 * The nightly taste neighbours (`my_taste_neighbours`), introduced by the
 * films you've both seen — never by a score. Anyone you already follow or
 * have a room with is left out.
 */
function PeopleToFind({ me }: { me: string }) {
  const { data: list } = useSWR(["rooms", me], () => fetchRoomList(me), { revalidateOnFocus: false });
  const { data: matches } = useSWR(["taste-neighbours", me], () => fetchMyNeighbours(12), { revalidateOnFocus: false });
  const have = new Set([...(list?.following ?? []), ...(list?.rooms ?? []).map((r) => r.person.id), ...(list?.people ?? []).map((p) => p.person.id)]);
  const fresh = (matches ?? []).filter((m) => !have.has(m.userId) && m.sharedTitles.length > 0).slice(0, 4);
  const ids = fresh.map((m) => m.userId);
  const { data: visibility } = useSWR(ids.length ? ["visibility", ids.join(",")] : null, () => visibilityOf(ids), { revalidateOnFocus: false });
  if (!list || !matches) return null;
  return (
    <section aria-labelledby="ptf-h">
      <SectionHead
        id="ptf-h"
        title="People to find"
        action={
          <Link href="/app/people/find" className="inline-flex min-h-11 items-center text-sm font-medium text-accent hover:underline hover:underline-offset-4 md:min-h-0">
            Find friends you know
          </Link>
        }
      >
        Matched on films you&apos;ve both seen. No scores, only the films.
      </SectionHead>
      {fresh.length === 0 ? (
        <p className="rounded-card border border-dashed border-line-strong px-4 py-5 text-sm text-ink-400 md:px-6">No one new to suggest yet. As you log more, people who&apos;ve seen the same films turn up here.</p>
      ) : (
        <ul className={`${scroller} sm:grid-cols-2 lg:grid-cols-4`}>
          {fresh.map((m) => {
            const shared = m.sharedTitles.slice(0, 3);
            const names = shared.map((t) => t.name);
            const line = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
            return (
              <li key={m.userId} className="flex w-70 shrink-0 snap-start flex-col gap-3.5 rounded-card border border-line bg-raised p-5 sm:w-auto">
                <Link href={`/app/profile/${encodeURIComponent(m.username)}`} className="flex items-center gap-3 hover:underline hover:underline-offset-4">
                  <Avatar src={m.avatarUrl} name={m.username} size={48} />
                  <strong className="truncate font-semibold text-ink-0">{m.username}</strong>
                </Link>
                <p className="text-sm text-ink-300">
                  You&apos;ve both seen <strong className="font-semibold text-ink-0">{line}</strong>.
                </p>
                <FollowButton
                  targetUserId={m.userId}
                  currentUserId={me}
                  targetVisibility={visibility?.get(m.userId) ?? "private"}
                  emphasis="quiet"
                  className="mt-auto w-full"
                />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/* ── Lists ───────────────────────────────────────────────────────────────── */

/** Lists from your people, freshest first; without people who keep any, public ones. */
function Lists({ people, signedIn }: { people: RoomPerson[]; signedIn: boolean }) {
  const ids = people.map((p) => p.id);
  const { data: theirs } = useSWR(ids.length ? ["lists-by", ids.join(",")] : null, () => fetchListsBy(ids, 4), { revalidateOnFocus: false });
  const fromPeople = (theirs ?? []).filter((l) => l.count > 0);
  const settled = !ids.length || theirs !== undefined;
  const { data: open } = useSWR(settled && !fromPeople.length ? ["lists-popular", 4] : null, () => fetchPopularLists(4), { revalidateOnFocus: false });
  const shown = fromPeople.length ? fromPeople : (open ?? []);
  if (!shown.length) return null;
  return (
    <section aria-labelledby="lists-h">
      <SectionHead id="lists-h" title={fromPeople.length ? "Lists from your people" : "Lists on letsee"}>
        {fromPeople.length ? "Made by people you know, freshest first." : signedIn ? "Public lists. When your people make one, it takes this place." : "Kept by the people here."}
      </SectionHead>
      <ul className={`${scroller} sm:grid-cols-2 lg:grid-cols-4`}>
        {shown.map((l) => (
          <li key={l.id} className="w-70 shrink-0 snap-start sm:w-auto">
            <ListCardLink list={l} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function ListCardLink({ list: l }: { list: ListCard }) {
  return (
    <Link href={listPath(l.id, l.name)} className={`flex h-full flex-col gap-3.5 p-4 ${paper}`}>
      <span className="grid grid-cols-4 gap-1.5" aria-hidden>
        {Array.from({ length: 4 }, (_, i) =>
          l.posters[i] ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={i} src={getPosterUrl(l.posters[i], "w154")} alt="" loading="lazy" className="aspect-2/3 w-full rounded-media bg-hover object-cover" />
          ) : (
            <span key={i} className="aspect-2/3 w-full rounded-media bg-hover" />
          ),
        )}
      </span>
      <span className="flex flex-col gap-1">
        <strong className="font-display text-xl font-medium leading-snug text-ink-0">{l.name}</strong>
        <span className="flex items-center gap-2 text-sm text-ink-400">
          {l.owner && <Avatar src={l.owner.avatarUrl} name={l.owner.username} size={22} />}
          {l.owner?.username ?? "Someone"} · {l.count === 1 ? "1 title" : `${l.count} titles`}
        </span>
        {l.description && <span className="line-clamp-2 text-sm text-ink-500">{l.description}</span>}
      </span>
    </Link>
  );
}
