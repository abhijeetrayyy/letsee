"use client";

import { opensLabel } from "@/utils/cinema";
import { useContext } from "react";
import useSWR from "swr";
import { ArrowRight, Clock } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import { FollowerBtnClient } from "@components/profile/profileBtn";
import UserPrefrenceContext from "@/app/contextAPI/userPrefrence";
import { fetchRoomList, type RoomPerson } from "@/lib/db/rooms";
import { fetchMyNeighbours } from "@/lib/db/taste";
import { visibilityOf } from "@/lib/db/search";
import { fetchListsBy } from "@/lib/db/lists";
import { buildBrowseUrl } from "@/utils/browseUrl";
import { getPosterUrl } from "@/utils/imageUrl";
import { listPath, titlePath } from "@/utils/urls";
import { languageLabel } from "@/staticData/browseFilters";
import MoodThreads from "./MoodThreads";
import { backReason, nextAirLabel, regionName, useBackThisWeek, useInCinemas, useShowNext, type BackShow } from "./browseData";

const TMDB = "https://image.tmdb.org/t/p";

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

/** Browse opens in place: the History API, so the static Find page isn't fetched again. */
export function openBrowse(e: React.MouseEvent<HTMLAnchorElement>) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
  e.preventDefault();
  window.history.pushState(null, "", e.currentTarget.getAttribute("href"));
  window.scrollTo({ top: 0, behavior: "instant" });
}

/**
 * Find before you type (Find board): browsing by mood, what's in cinemas
 * where you are, the series you follow that are back this week, people to
 * find, and lists from your people. Everything shared by everyone is cached
 * at the edge (threads, cinemas, on the air); everything about you is read in
 * the browser under your own RLS or taken from your marks, already loaded.
 */
export default function FindBrowse({
  me,
  recent,
  pick,
  clear,
  yourPeople,
}: {
  me: string | null;
  recent: string[];
  pick: (t: string) => void;
  clear: () => void;
  yourPeople: RoomPerson[];
}) {
  const container = "mx-auto w-full max-w-app px-4 sm:px-6 lg:px-8";
  return (
    <div className="flex flex-col gap-16">
      <div className={`${container} flex flex-col gap-16`}>
        {recent.length > 0 && (
          <section aria-labelledby="recent-h">
            <div className="mb-3 flex items-baseline justify-between">
              <h2 id="recent-h" className="text-lg font-semibold text-ink-0">
                Recent searches
              </h2>
              <button type="button" onClick={clear} className="inline-flex min-h-11 items-center text-sm text-ink-500 hover:text-ink-0">
                Clear
              </button>
            </div>
            <ul className="flex flex-wrap gap-2">
              {recent.map((t) => (
                <li key={t}>
                  <button type="button" onClick={() => pick(t)} className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-raised px-4 text-sm text-ink-200 ring-1 ring-inset ring-line-strong hover:bg-hover hover:text-ink-0">
                    <Clock className="size-3.5 text-ink-500" aria-hidden />
                    {t}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
        <MoodThreads onOpen={openBrowse} />
      </div>

      <InCinemas />

      <div className={`${container} flex flex-col gap-16`}>
        {me && <BackThisWeek />}
        {me && <PeopleToFind me={me} />}
        {me && yourPeople.length > 0 && <ListsFromPeople people={yourPeople} />}

        <section aria-labelledby="browse-h">
          <h2 id="browse-h" className="font-display text-3xl text-ink-0">
            Browse everything
          </h2>
          <p className="mb-4 mt-1 text-sm text-ink-500">Every film and series on TMDB, by genre, language and decade.</p>
          <ul className="flex flex-wrap gap-2">
            <li>
              <Link href={buildBrowseUrl({})} onClick={openBrowse} className="inline-flex min-h-11 items-center rounded-full px-4 text-sm font-medium text-ink-0 ring-1 ring-inset ring-line-input hover:bg-hover">
                All films
              </Link>
            </li>
            <li>
              <Link href={buildBrowseUrl({ type: "tv" })} onClick={openBrowse} className="inline-flex min-h-11 items-center rounded-full px-4 text-sm font-medium text-ink-0 ring-1 ring-inset ring-line-input hover:bg-hover">
                All series
              </Link>
            </li>
            {GENRES.map((g) => (
              <li key={g.id}>
                <Link href={buildBrowseUrl({ genre: String(g.id) })} onClick={openBrowse} className="inline-flex min-h-11 items-center rounded-full px-4 text-sm text-ink-300 ring-1 ring-inset ring-line-strong hover:bg-hover hover:text-ink-0">
                  {g.name}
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

function InCinemas() {
  const { getStatus } = useContext(UserPrefrenceContext);
  const { region: r, films } = useInCinemas();
  if (films && films.length === 0) return null;
  return (
    <section aria-labelledby="cinema-h" data-theme="dark" className="bg-page py-12 sm:py-16">
      <div className="mx-auto w-full max-w-app px-4 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <div>
            <p className="font-mono text-xs uppercase tracking-wider text-accent">In {regionName(r)} · this week</p>
            <h2 id="cinema-h" className="mt-1 font-display text-3xl text-ink-0">
              In cinemas
            </h2>
          </div>
          <Link href="/app/tonight" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-ink-300 hover:text-ink-0">
            Going with someone? Decide together
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
        {!films ? (
          <div className="h-64 rounded-card bg-hover" aria-hidden />
        ) : (
          <ul className="grid grid-cols-3 gap-x-3 gap-y-6 sm:grid-cols-4 lg:grid-cols-8">
            {films.slice(0, 8).map((f) => {
              const saved = getStatus(String(f.id), "movie") === "watchlist";
              const lang = f.language && f.language !== "en" ? languageLabel(f.language) : null;
              return (
                <li key={f.id} className="min-w-0">
                  <Link href={titlePath("movie", f.id, f.title)} className="group block">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={getPosterUrl(f.posterPath, "w342")} alt="" loading="lazy" className="aspect-2/3 w-full rounded-media bg-raised object-cover ring-1 ring-inset ring-line-strong transition-opacity group-hover:opacity-90" />
                    <strong className="mt-2 block truncate text-sm font-medium text-ink-0">{f.title}</strong>
                    {(saved || lang || opensLabel(f.releaseDate)) && <span className="block truncate font-mono text-xs uppercase tracking-wide text-ink-500">{saved ? "On your Watch later" : opensLabel(f.releaseDate) ?? lang}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-6 text-xs text-ink-500">What TMDB lists as showing in {regionName(r)}.</p>
      </div>
    </section>
  );
}

/* ── Back this week ──────────────────────────────────────────────────────── */

function BackThisWeek() {
  const { shows } = useBackThisWeek(6);
  if (!shows || shows.length === 0) return null;
  return (
    <section aria-labelledby="back-h">
      <h2 id="back-h" className="font-display text-3xl text-ink-0">
        Back this week
      </h2>
      <p className="mb-5 mt-1 text-sm text-ink-500">Series you follow with a new episode in the next seven days. Dates are when it first airs, usually in the US.</p>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {shows.map((s) => (
          <BackCard key={s.id} show={s} />
        ))}
      </ul>
    </section>
  );
}

function BackCard({ show }: { show: BackShow }) {
  const next = useShowNext(show.id);
  const image = show.backdropPath ? `${TMDB}/w780${show.backdropPath}` : getPosterUrl(show.posterPath, "w342");
  return (
    <li>
      <Link href={titlePath("tv", show.id, show.name)} className="flex h-full flex-col overflow-hidden rounded-card border border-line bg-raised transition-colors hover:bg-hover">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={image} alt="" loading="lazy" className="aspect-video w-full bg-hover object-cover" />
        <span className="flex flex-col gap-1 p-4">
          <span className="font-mono text-xs uppercase tracking-wide text-ink-500">{nextAirLabel(next?.next ?? null) ?? "On the air this week"}</span>
          <strong className="font-display text-xl font-normal text-ink-0">{show.name}</strong>
          <span className="text-sm text-ink-400">{backReason(show.status)}</span>
        </span>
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
      <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
        <div>
          <h2 id="ptf-h" className="font-display text-3xl text-ink-0">
            People to find
          </h2>
          <p className="mt-1 text-sm text-ink-500">Matched on films you&apos;ve both seen. No scores, only the films.</p>
        </div>
        <Link href="/app/people/find" className="inline-flex min-h-11 items-center text-sm font-medium text-ink-400 hover:text-ink-0">
          Find friends you know
        </Link>
      </div>
      {fresh.length === 0 ? (
        <p className="rounded-card border border-line bg-raised px-4 py-4 text-sm text-ink-400">No one new to suggest yet. As you log more, people who&apos;ve seen the same films turn up here.</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {fresh.map((m) => {
            const shared = m.sharedTitles.slice(0, 3).map((t) => t.name);
            const line = shared.length === 1 ? shared[0] : `${shared.slice(0, -1).join(", ")} and ${shared[shared.length - 1]}`;
            return (
              <li key={m.userId} className="flex flex-col gap-3 rounded-card border border-line bg-raised p-4">
                <Link href={`/app/profile/${encodeURIComponent(m.username)}`} className="flex items-center gap-3">
                  <Avatar src={m.avatarUrl} name={m.username} size={44} />
                  <strong className="truncate text-base font-semibold text-ink-0">{m.username}</strong>
                </Link>
                <p className="text-sm text-ink-400">
                  You&apos;ve both seen <span className="font-display text-base text-ink-0">{line}</span>.
                </p>
                <div className="mt-auto">
                  <FollowerBtnClient profileId={m.userId} currentUserId={me} initialStatus="follow" profileVisibility={visibility?.get(m.userId) ?? "private"} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/* ── Lists from your people ──────────────────────────────────────────────── */

function ListsFromPeople({ people }: { people: RoomPerson[] }) {
  const ids = people.map((p) => p.id);
  const { data: lists } = useSWR(["lists-by", ids.join(",")], () => fetchListsBy(ids, 4), { revalidateOnFocus: false });
  const shown = (lists ?? []).filter((l) => l.count > 0);
  if (!shown.length) return null;
  return (
    <section aria-labelledby="lists-h">
      <h2 id="lists-h" className="font-display text-3xl text-ink-0">
        Lists from your people
      </h2>
      <p className="mb-5 mt-1 text-sm text-ink-500">Made by people you know, freshest first.</p>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {shown.map((l) => (
          <li key={l.id}>
            <Link href={listPath(l.id, l.name)} className="flex h-full flex-col gap-3 rounded-card border border-line bg-raised p-4 transition-colors hover:bg-hover">
              <span className="grid grid-cols-4 gap-1" aria-hidden>
                {Array.from({ length: 4 }, (_, i) => l.posters[i] ?? null).map((p, i) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={i} src={getPosterUrl(p, "w154")} alt="" loading="lazy" className="aspect-2/3 w-full rounded-media bg-hover object-cover" />
                ))}
              </span>
              <strong className="font-display text-xl font-normal leading-snug text-ink-0">{l.name}</strong>
              <span className="flex items-center gap-2 text-sm text-ink-400">
                {l.owner && <Avatar src={l.owner.avatarUrl} name={l.owner.username} size={20} />}
                {l.owner?.username ?? "Someone"} · {l.count === 1 ? "1 title" : `${l.count} titles`}
              </span>
              {l.description && <span className="line-clamp-2 text-sm text-ink-500">{l.description}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
