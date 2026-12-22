"use client";

import { useEffect, useRef } from "react";
import Link from "@components/ui/AppLink";
import KeepSet from "@components/sets/KeepSet";
import Avatar from "@components/ui/Avatar";
import Rail from "@components/ds/Rail";
import { useInView } from "@/hooks/useInView";
import { personPath, titlePath } from "@/utils/urls";
import { isSeen, listOf, numberWord, type Marks } from "@/utils/title/forYou";
import type { PersonWorkResponse, WorkItem } from "@/app/api/person-work/route";
import { jobLabel, type KeyCrewMember } from "@components/detail/CrewBlock";
import { usePeopleWork } from "@components/detail/usePeopleWork";

/**
 * Who made it (Main, FilmPhone, Series boards): the director — or the
 * creator — in a wide card with their films in a row, yours ringed green and
 * this one ringed black, and Keep as a set; beside it the composer, or the
 * other person who directed it, with a few of theirs; then the rest of the key
 * crew as small cards in one row. On a phone the wide card's box falls away.
 *
 * The films come from the same edge-cached `/api/person-work` read as Why this
 * for you and More like this, one per person and shared by every reader. For
 * the two people in the big cards it's asked for here, when the section comes
 * near, so the shelf is there signed out as well.
 */
/** Below this many TMDB votes a credit is a short or early work, not one of their films. */
const MIN_VOTES = 100;

/** `scored` arrives once `/api/person-work` sends it; until then a composer keeps a small card. */
type Work = PersonWorkResponse & { scored?: WorkItem[] };
type Second = { who: KeyCrewMember; kind: "scored" | "directed" | "created" };

/** The small cards fill their row: as many columns as there are people, two even rows past six. */
const COLUMNS: Record<number, string> = { 5: "xl:grid-cols-5", 6: "xl:grid-cols-6" };

export default function MakersShelf({
  person,
  role,
  credit,
  current,
  work,
  marks,
  signedIn,
  crew,
}: {
  person: { id: number; name: string; profile_path?: string | null } | null;
  role: "director" | "creator";
  /** "Directed it", "Directed and co-wrote it", "Created it". */
  credit: string;
  current: { id: number; type: "movie" | "tv" };
  work: PersonWorkResponse | undefined;
  marks: Marks;
  signedIn: boolean;
  crew: KeyCrewMember[];
}) {
  const { ref, inView } = useInView<HTMLElement>();
  const rest = crew.filter((c) => c.id !== person?.id);

  const partner = person ? rest.find((c) => c.job === (role === "director" ? "Director" : "Creator")) : undefined;
  const composer = person ? rest.find((c) => c.job === "Original Music Composer") : undefined;
  const beside: Second | null = partner ? { who: partner, kind: role === "director" ? "directed" : "created" } : composer ? { who: composer, kind: "scored" } : null;
  const { work: near } = usePeopleWork([person?.id, beside?.who.id].filter((x): x is number => typeof x === "number"), inView);

  const isCurrent = (w: WorkItem) => w.id === current.id && w.type === current.type;
  const seenHere = (w: WorkItem) => signedIn && !isCurrent(w) && isSeen(marks, w.type, w.id);

  const theirs = person ? (work ?? near.get(person.id)) : undefined;
  // Their films, not every credit: shorts and early student work (a handful
  // of votes on TMDB) would bury the shelf. Anything you've seen, anything
  // coming that has a poster by now, and this title always stay.
  const list = theirs
    ? [...(role === "director" ? theirs.directed : theirs.created)]
        .filter((w) => (w.votes ?? MIN_VOTES) >= MIN_VOTES || (w.upcoming && w.posterPath) || isCurrent(w) || seenHere(w))
        .sort((a, b) => (a.year ?? "9999").localeCompare(b.year ?? "9999"))
    : [];

  const besideWork = beside ? (near.get(beside.who.id) as Work | undefined) : undefined;
  const besideList = ((beside && besideWork?.[beside.kind]) || []).filter((w) => !isCurrent(w) && !w.upcoming && w.posterPath);
  const second = beside && besideList.length > 0 ? beside : null;
  const others = second ? rest.filter((c) => c.id !== second.who.id) : rest;

  // A long shelf opens on this title, not on their first film.
  const shelf = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const el = shelf.current;
    const at = el?.querySelector("[aria-current]");
    if (!el || !at) return;
    const box = at.getBoundingClientRect();
    el.scrollLeft += box.left - el.getBoundingClientRect().left - (el.clientWidth - box.width) / 2;
  }, [list.length]);

  if (!person && rest.length === 0) return null;

  const seenCount = list.filter(seenHere).length;
  const what = role === "director" ? "films" : "series";
  const line = `${credit}.${seenCount > 0 ? ` You've seen ${numberWord(seenCount)} of their ${seenCount === 1 && role === "creator" ? "other series" : what}.` : ""}`;

  return (
    <section ref={ref} id="makers" aria-labelledby="makers-h" className="scroll-mt-24">
      <h2 id="makers-h" className="mb-3.5 font-display text-2xl text-ink-0 sm:mb-5 sm:text-3xl">
        Who made it
      </h2>
      {person && (
        <div className={`grid gap-3.5 sm:gap-5 ${second ? "lg:grid-cols-[minmax(0,1fr)_auto]" : ""}`}>
          <article className="flex min-w-0 flex-wrap content-start items-center gap-x-4 gap-y-3.5 sm:gap-y-4.5 sm:rounded-card sm:bg-raised sm:p-6 sm:ring-1 sm:ring-inset sm:ring-line">
            {/* Hidden from the reader: the name is written right beside it. */}
            <span aria-hidden className="flex shrink-0">
              <Avatar src={person.profile_path ? `https://image.tmdb.org/t/p/w185${person.profile_path}` : null} name={person.name} size={60} />
            </span>
            <div className="min-w-0 flex-1">
              <Link href={personPath(person.id, person.name)} className="text-lg font-semibold leading-snug text-ink-0 hover:underline hover:decoration-line-input hover:underline-offset-4">
                {person.name}
              </Link>
              <p className="text-sm text-ink-400">{line}</p>
            </div>
            {list.length >= 2 && (
              <KeepSet
                setRef={{ kind: "person", refId: String(person.id), role }}
                name={person.name}
                imageUrl={person.profile_path ?? null}
                label={`Keep their ${what} as a set`}
                className="order-3 h-11 sm:order-none"
              />
            )}
            {list.length > 1 && (
              <div className="w-full min-w-0">
                <Rail>
                  {/* Room round every poster for its ring, which the scroller would clip. */}
                  <ol ref={shelf} className="no-scrollbar -mx-gutter flex gap-3 overflow-x-auto px-gutter py-1 sm:-mx-6 sm:px-6">
                    {list.map((w) => {
                      const here = isCurrent(w);
                      const seen = seenHere(w);
                      return (
                        <li key={`${w.type}:${w.id}`} className="w-19 min-w-19 max-w-28 flex-1 basis-19 sm:min-w-21 sm:basis-21">
                          <Link href={titlePath(w.type, w.id, w.title)} aria-current={here ? "page" : undefined} className="group block">
                            <span
                              className={`block aspect-2/3 overflow-hidden rounded-media bg-hover ${
                                here ? "ring-2 ring-ink-0 ring-offset-2 ring-offset-raised" : seen ? "ring-2 ring-action ring-offset-2 ring-offset-raised" : ""
                              }`}
                            >
                              {w.posterPath && (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img src={`https://image.tmdb.org/t/p/w154${w.posterPath}`} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
                              )}
                            </span>
                            <span className="mt-2 line-clamp-2 text-xs leading-tight text-ink-0 group-hover:underline group-hover:decoration-line-input">{w.title}</span>
                            <span className={`mt-0.5 block text-xs ${here ? "font-semibold text-ink-0" : seen ? "font-medium text-accent" : "text-ink-500"}`}>
                              {here ? "This one" : seen ? "Seen" : w.upcoming ? (w.year ? `Coming ${w.year}` : "Coming") : (w.year ?? "")}
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                  </ol>
                </Rail>
              </div>
            )}
          </article>
          {second && <SecondCard second={second} list={besideList} seen={besideList.filter(seenHere)} />}
        </div>
      )}
      {others.length > 0 && (
        <ul
          className={`no-scrollbar -mx-gutter flex gap-3 overflow-x-auto px-gutter pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4 ${COLUMNS[others.length] ?? ""} ${
            person ? "mt-3.5 sm:mt-5" : ""
          }`}
        >
          {others.map((c) => (
            <li key={c.id} className="min-w-56 shrink-0 sm:min-w-0">
              <Link href={personPath(c.id, c.name)} className="flex h-full items-center gap-3 rounded-card bg-raised p-2.5 ring-1 ring-inset ring-line transition-colors hover:bg-hover">
                <span aria-hidden className="flex shrink-0">
                  <Avatar src={c.profile_path ? `https://image.tmdb.org/t/p/w185${c.profile_path}` : null} name={c.name} size={44} />
                </span>
                <span className="min-w-0">
                  <strong className="block truncate text-sm font-semibold text-ink-0">{c.name}</strong>
                  <span className="block truncate text-sm text-ink-500">{jobLabel(c.job)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** The composer, or the other director, beside the shelf: three of theirs, the ones you've seen first. */
function SecondCard({ second, list, seen }: { second: Second; list: WorkItem[]; seen: WorkItem[] }) {
  const { who, kind } = second;
  const noun = kind === "scored" ? "scores" : kind === "directed" ? "films" : "series";
  const byVotes = [...list].sort((a, b) => (b.votes ?? 0) - (a.votes ?? 0));
  const three = [...seen, ...byVotes.filter((w) => !seen.includes(w))].slice(0, 3);
  const line =
    seen.length === 0
      ? `Also ${kind === "scored" ? "scored" : kind === "directed" ? "directed" : "created"} ${listOf(three.map((w) => w.title))}.`
      : `You've ${kind === "scored" ? "heard" : "seen"} ${numberWord(seen.length)} of their ${noun}${seen.length > 3 ? ", including these three" : ""}.`;
  return (
    <article className="flex min-w-0 items-center gap-3 rounded-card bg-raised p-3 ring-1 ring-inset ring-line sm:flex-col sm:items-stretch sm:gap-4 sm:p-6 lg:w-85">
      <div className="flex shrink-0 items-center gap-3.5">
        <span aria-hidden className="flex shrink-0">
          <Avatar src={who.profile_path ? `https://image.tmdb.org/t/p/w185${who.profile_path}` : null} name={who.name} size={52} />
        </span>
        <div className="hidden min-w-0 sm:block">
          <strong className="block truncate text-base font-semibold text-ink-0">{who.name}</strong>
          <span className="block text-sm text-ink-400">{jobLabel(who.job)}</span>
        </div>
      </div>
      <div className="min-w-0 sm:hidden">
        <Link href={personPath(who.id, who.name)} className="block truncate text-sm font-semibold text-ink-0">
          {who.name} · {jobLabel(who.job).toLowerCase()}
        </Link>
        <p className="line-clamp-2 text-sm leading-snug text-ink-400">{line}</p>
      </div>
      <p className="hidden text-sm text-ink-300 sm:block">{line}</p>
      <ul className="hidden gap-2.5 sm:flex">
        {three.map((w) => (
          <li key={`${w.type}:${w.id}`}>
            <Link href={titlePath(w.type, w.id, w.title)} aria-label={w.title} title={w.title} className="block aspect-2/3 w-16 overflow-hidden rounded-media bg-hover">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`https://image.tmdb.org/t/p/w154${w.posterPath}`} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
            </Link>
          </li>
        ))}
      </ul>
      <Link href={personPath(who.id, who.name)} className="mt-auto hidden text-sm font-medium text-accent underline-offset-4 hover:underline sm:inline-block">
        Everything they {kind === "scored" ? "scored" : kind === "directed" ? "directed" : "made"}
      </Link>
    </article>
  );
}
