"use client";

import { useContext, useMemo } from "react";
import { usePathname } from "next/navigation";
import useSWR from "swr";
import { Check, Heart } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import Faces from "@components/ds/Faces";
import { QuickMarkButton } from "@components/ds/QuickMarks";
import PersonSet from "@components/sets/PersonSet";
import PersonWork from "@components/person/PersonWork";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import UserPrefrenceContext from "@/app/contextAPI/userPrefrence";
import { fetchRoomList } from "@/lib/db/rooms";
import { peopleOnTitles } from "@/lib/db/search";
import { useInView } from "@/hooks/useInView";
import { swrFetcher } from "@/utils/swrFetcher";
import { getPosterUrl } from "@/utils/imageUrl";
import { personPath, titlePath } from "@/utils/urls";
import { useToday } from "@/hooks/useToday";
import type { OftenWithPerson, OftenWithResponse } from "@/app/api/often-with/route";
import {
  byDecade,
  decadeNote,
  decadeSummary,
  filmKey,
  isSeenMark,
  knownFromLine,
  markOf,
  nextFromThem,
  numberWord,
  pronouns,
  roleOf,
  youAndThem,
  type Marks,
  type PersonFilm,
  type Pronouns,
} from "./youAndThem";

/**
 * Everything on a person page that's about you (Person and PersonPhone
 * boards): you and them, their career by decade with your marks, what to
 * watch of theirs next and why, who they keep working with, their work as a
 * set, and every credit at the end. The page's cached HTML carries their
 * credits once (`films`); your marks are already in the browser, so all of
 * this is worked out here, and only "Often with" asks for anything — one
 * edge-cached answer per person, when it nears the screen.
 */
export default function PersonBody({
  personId,
  name,
  profilePath,
  department,
  gender,
  birthYear,
  films,
  otherTitles,
  details,
}: {
  personId: number;
  name: string;
  profilePath: string | null;
  department: string | null;
  gender: number | null;
  birthYear: number | null;
  films: PersonFilm[];
  otherTitles: { id: number; mediaType: "movie" | "tv" }[];
  /** The facts and the biography, drawn on the server. */
  details: React.ReactNode;
}) {
  const { user, status } = useAuth();
  const { getStatus, hasFavorite } = useContext(UserPrefrenceContext);
  const marks: Marks = useMemo(() => ({ status: (type, id) => getStatus(id, type), favourite: (type, id) => hasFavorite(id, type) }), [getStatus, hasFavorite]);
  const p = pronouns(gender);
  const signedIn = !!user;
  // The page's HTML is cached for everyone: until the browser knows who's reading, say nothing personal.
  const knowing = status !== "anon" && !user;

  return (
    <div className="flex flex-col">
      <div className="mx-auto flex w-full max-w-app flex-col gap-16 px-4 py-12 sm:px-6 lg:px-8">
        <YouAndThem name={name} films={films} marks={marks} p={p} signedIn={signedIn} knowing={knowing} me={user?.id ?? null} />
      </div>
      <Career name={name} films={films} marks={marks} p={p} birthYear={birthYear} signedIn={signedIn} />
      <div className="mx-auto flex w-full max-w-app flex-col gap-16 px-4 py-12 sm:px-6 lg:px-8">
        <NextFromThem films={films} marks={marks} p={p} signedIn={signedIn} />
        <OftenWith personId={personId} films={films} marks={marks} p={p} />
        <section id="set" aria-labelledby="set-h" className="scroll-mt-24">
          <h2 id="set-h" className="mb-4 font-display text-3xl text-ink-0">
            Keep {p.his} films as a set
          </h2>
          <PersonSet personId={personId} name={name} profilePath={profilePath} department={department} he={p.he} his={p.his} />
        </section>
        <section id="details" aria-labelledby="details-h" className="scroll-mt-24">
          <h2 id="details-h" className="mb-4 font-display text-3xl text-ink-0">
            Details
          </h2>
          {/* An only child: the server-drawn block beside siblings set off React's dev key check. */}
          <div>{details}</div>
          <details id="all-work" className="group mt-8 scroll-mt-24 rounded-card border border-line bg-raised">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-base font-medium text-ink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
              Every credit, with search
              <span className="text-sm font-normal text-ink-500 group-open:hidden">{films.length} titles</span>
            </summary>
            <div className="border-t border-line p-4">
              <PersonWork credits={films} otherTitles={otherTitles} knownForDepartment={department} />
            </div>
          </details>
        </section>
        <p className="text-xs text-ink-500">Data and images from TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
      </div>
    </div>
  );
}

/* ── You and them ───────────────────────────────────────────────────────── */

function YouAndThem({ name, films, marks, p, signedIn, knowing, me }: { name: string; films: PersonFilm[]; marks: Marks; p: Pronouns; signedIn: boolean; knowing: boolean; me: string | null }) {
  const pathname = usePathname() ?? "/app";
  const { seen, later } = youAndThem(films, marks);
  const top = [...films].sort((a, b) => b.voteCount - a.voteCount).slice(0, 20);
  const keys = top.map(filmKey);
  const { data: list } = useSWR(me ? ["rooms", me] : null, () => fetchRoomList(me!), { revalidateOnFocus: false });
  const people = useMemo(() => (list?.people ?? []).slice(0, 24).map((r) => r.person), [list]);
  const { data: seenBy } = useSWR(people.length && keys.length ? ["seen-by", keys.join(","), people.length] : null, () => peopleOnTitles(people, keys), { revalidateOnFocus: false });
  const theirs = top
    .map((f) => ({ f, who: seenBy?.get(filmKey(f)) ?? [] }))
    .filter((x) => x.who.length > 0)
    .slice(0, 4);

  return (
    <section id="you" aria-labelledby="you-h" className="scroll-mt-24">
      <div className="mb-5 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 id="you-h" className="font-display text-3xl text-ink-0">
          You and {name}
        </h2>
        {signedIn && <span className="font-mono text-xs uppercase tracking-wider text-ink-500">From your diary and marks</span>}
      </div>
      {knowing ? (
        <div className="h-40 rounded-card bg-hover" aria-hidden />
      ) : !signedIn ? (
        <p className="text-base text-ink-400">
          <Link href={`/login?next=${encodeURIComponent(pathname)}`} className="font-medium text-ink-0 underline decoration-line-input underline-offset-4">
            Sign in
          </Link>{" "}
          to see which of {p.his} films you&apos;ve seen, and where you know {p.him} from.
        </p>
      ) : (
        <div className="flex flex-wrap items-start gap-x-10 gap-y-8">
          <div className="flex min-w-0 grow-999 basis-150 flex-col gap-4">
            <p className="max-w-read text-base text-ink-400">
              {seen.length ? knownFromLine(seen, p) : `You haven't logged any of ${p.his} films yet.${top[0] ? ` ${top[0].title} is the one most people know ${p.him} from.` : ""}`}
            </p>
            {seen.length > 0 && (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {seen.slice(0, 4).map((f) => (
                  <li key={filmKey(f)} className="min-w-0">
                    <Link href={titlePath(f.mediaType, f.id, f.title)} className="group block">
                      <span className="relative block">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={getPosterUrl(f.posterPath, "w342")} alt="" loading="lazy" className="aspect-2/3 w-full rounded-media bg-hover object-cover ring-2 ring-action transition-opacity group-hover:opacity-90" />
                        <span className={`absolute left-2 top-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${f.mark === "Favourite" ? "bg-action text-on-action" : "bg-page/90 text-ink-0"}`}>
                          {f.mark === "Favourite" ? <Heart className="size-3 fill-current" aria-hidden /> : <Check className="size-3" aria-hidden />}
                          {f.mark}
                        </span>
                      </span>
                      <span className="mt-2 block font-mono text-xs uppercase tracking-wide text-ink-500">
                        {[f.year, roleOf(f)].filter(Boolean).join(" · ")}
                      </span>
                      <strong className="block truncate font-display text-lg font-normal text-ink-0">{f.title}</strong>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {later.length > 0 && (
              <div className="flex flex-wrap items-center gap-3 rounded-card border border-line bg-raised p-3">
                <span className="flex gap-1.5" aria-hidden>
                  {later.slice(0, 4).map((f) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={filmKey(f)} src={getPosterUrl(f.posterPath, "w92")} alt="" loading="lazy" className="aspect-2/3 w-10 rounded-media bg-hover object-cover" />
                  ))}
                </span>
                <span className="text-sm text-ink-400">
                  {later.length === 1 ? (
                    <>
                      <strong className="font-medium text-ink-0">{later[0].title}</strong> is on your Watch later.
                    </>
                  ) : (
                    <>
                      {numberWord(later.length)[0].toUpperCase() + numberWord(later.length).slice(1)} of {p.his} films are on your Watch later.
                    </>
                  )}
                </span>
              </div>
            )}
          </div>
          {theirs.length > 0 && (
            <aside aria-labelledby="your-people-them" className="flex min-w-0 grow basis-72 flex-col gap-3 rounded-card border border-line bg-raised p-4">
              <h3 id="your-people-them" className="text-base font-semibold text-ink-0">
                Your people and {p.him}
              </h3>
              <ul className="grid gap-3">
                {theirs.map(({ f, who }) => (
                  <li key={filmKey(f)} className="flex items-center gap-3 text-sm text-ink-400">
                    <Faces people={who} size={28} />
                    <span className="min-w-0">
                      <strong className="font-medium text-ink-0">{who.length === 1 ? who[0].username : `${who[0].username} and ${who.length - 1} more`}</strong> {who.length === 1 ? "has" : "have"} seen{" "}
                      <Link href={titlePath(f.mediaType, f.id, f.title)} className="font-display text-base text-ink-0 hover:underline">
                        {f.title}
                      </Link>
                    </span>
                  </li>
                ))}
              </ul>
            </aside>
          )}
        </div>
      )}
    </section>
  );
}

/* ── Their career ───────────────────────────────────────────────────────── */

function Career({ name, films, marks, p, birthYear, signedIn }: { name: string; films: PersonFilm[]; marks: Marks; p: Pronouns; birthYear: number | null; signedIn: boolean }) {
  const decades = byDecade(films, marks, 8, birthYear);
  if (!decades.length) return null;
  return (
    <section id="career" aria-labelledby="career-h" data-theme="dark" className="scroll-mt-24 bg-page py-12 sm:py-16">
      <div className="mx-auto w-full max-w-app px-4 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div>
            <h2 id="career-h" className="font-display text-3xl text-ink-0">
              {p.his[0].toUpperCase() + p.his.slice(1)} career, decade by decade
            </h2>
            <p className="mt-1 text-sm text-ink-400">The titles people know {name.split(" ")[0]} for, with what {p.he} played.{signedIn ? " Yours are ringed." : ""}</p>
          </div>
          {signedIn && (
            <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-400">
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden className="size-3 rounded-sm ring-2 ring-action" /> You&apos;ve seen it
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden className="size-3 rounded-sm ring-2 ring-ink-0" /> On your Watch later
              </span>
            </p>
          )}
        </div>
        <ol className="flex flex-col gap-10">
          {decades.map((d) => (
            <li key={d.label} className="grid gap-4 lg:grid-cols-[12rem_minmax(0,1fr)] lg:gap-8">
              <div>
                <p className="font-display text-2xl text-ink-0">{d.label}</p>
                <p className="mt-1 text-sm text-ink-400">{decadeSummary(d)}</p>
                {signedIn && <p className="mt-2 font-mono text-xs uppercase tracking-wide text-accent">{decadeNote(d)}</p>}
              </div>
              <ul className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-4 sm:overflow-visible sm:px-0 lg:grid-cols-8">
                {d.films.map((f) => (
                  <li key={filmKey(f)} className="w-28 shrink-0 snap-start sm:w-auto sm:min-w-0">
                    <Link href={titlePath(f.mediaType, f.id, f.title)} className="group block">
                      <span className="relative block">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={getPosterUrl(f.posterPath, "w185")}
                          alt=""
                          loading="lazy"
                          className={`aspect-2/3 w-full rounded-media bg-raised object-cover transition-opacity group-hover:opacity-90 ${isSeenMark(f.mark) ? "ring-2 ring-action" : f.mark === "Watch later" ? "ring-2 ring-ink-0" : "ring-1 ring-inset ring-line-strong"}`}
                        />
                        {f.mark && <span className={`absolute left-1.5 top-1.5 rounded-full px-1.5 py-0.5 text-xs font-medium ${f.mark === "Favourite" ? "bg-action text-on-action" : "bg-overlay text-ink-0"}`}>{f.mark}</span>}
                      </span>
                      <strong className="mt-1.5 block truncate text-sm font-medium text-ink-0">{f.title}</strong>
                      <span className="block truncate text-xs text-ink-500">{[f.year, f.characters?.[0] ?? f.jobs?.[0]].filter(Boolean).join(" · ")}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
        <a href="#all-work" className="mt-8 inline-flex min-h-11 items-center text-sm font-medium text-ink-300 underline decoration-line-input underline-offset-4 hover:text-ink-0">
          Every credit, with search
        </a>
      </div>
    </section>
  );
}

/* ── Next from them ─────────────────────────────────────────────────────── */

function NextFromThem({ films, marks, p, signedIn }: { films: PersonFilm[]; marks: Marks; p: Pronouns; signedIn: boolean }) {
  // The reader's date, after mount: the cached page can be days old, and "out on" is about today.
  const today = useToday();
  const iso = today ? `${today.y}-${String(today.m).padStart(2, "0")}-${String(today.d).padStart(2, "0")}` : null;
  const picks = iso ? nextFromThem(films, marks, p, iso, 8) : [];
  if (iso && !picks.length) return null;
  return (
    <section id="next" aria-labelledby="next-h" className="scroll-mt-24">
      <h2 id="next-h" className="font-display text-3xl text-ink-0">
        Next from {p.him}, and why
      </h2>
      <p className="mb-5 mt-1 text-sm text-ink-500">{signedIn ? `${p.His} titles you haven't seen, each with one reason that's about you or about the film.` : `${p.His} titles worth starting with, each with one reason.`}</p>
      {!iso && <div className="h-40 rounded-card bg-hover" aria-hidden />}
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {picks.map(({ film: f, tag, why, later }) => (
          <li key={filmKey(f)} className="flex gap-3 rounded-card border border-line bg-raised p-3">
            <Link href={titlePath(f.mediaType, f.id, f.title)} aria-label={`Open ${f.title}`} className="shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={getPosterUrl(f.posterPath, "w154")} alt="" loading="lazy" className="aspect-2/3 w-20 rounded-media bg-hover object-cover" />
            </Link>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="font-mono text-xs uppercase tracking-wide text-accent">{tag}</span>
              <Link href={titlePath(f.mediaType, f.id, f.title)} className="font-display text-lg leading-snug text-ink-0 hover:underline">
                {f.title}
              </Link>
              <span className="text-xs text-ink-500">{[f.year, f.characters?.[0], f.mediaType === "tv" ? "Series" : null].filter(Boolean).join(" · ")}</span>
              <span className="text-sm text-ink-400">{why}</span>
              {signedIn && (
                <span className="mt-auto flex items-center gap-2 pt-1 text-xs text-ink-500">
                  {later ? (
                    <>
                      <Check className="size-3.5 text-accent" aria-hidden /> On your Watch later
                    </>
                  ) : (
                    <QuickMarkButton title={{ itemId: String(f.id), itemType: f.mediaType, itemName: f.title, imageUrl: f.posterPath }} />
                  )}
                </span>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ── Often with ─────────────────────────────────────────────────────────── */

const JOB: Record<string, string> = {
  Director: "Directed",
  "Original Music Composer": "Scored",
  "Director of Photography": "Shot",
  Screenplay: "Wrote",
  Writer: "Wrote",
  Story: "Wrote",
  Producer: "Produced",
  Editor: "Edited",
  "Production Design": "Designed",
};

function OftenWith({ personId, films, marks, p }: { personId: number; films: PersonFilm[]; marks: Marks; p: Pronouns }) {
  const { ref, inView } = useInView<HTMLElement>();
  const { data, error } = useSWR<OftenWithResponse>(inView ? `/api/often-with?id=${personId}` : null, swrFetcher, { revalidateOnFocus: false });
  const byKey = new Map(films.map((f) => [filmKey(f), f]));
  const seen = (t: OftenWithPerson["titles"][number]) => {
    const f = byKey.get(`${t.type}:${t.id}`);
    return f ? isSeenMark(markOf(f, marks)) : marks.favourite(t.type, t.id) || marks.status(t.type, t.id) === "watched";
  };
  const people = data ? [...data.onScreen.slice(0, 4), ...data.behind.slice(0, 2)] : [];
  if (error || (data && !people.length)) return null;

  return (
    <section ref={ref} id="often" aria-labelledby="often-h" className="scroll-mt-24">
      <h2 id="often-h" className="font-display text-3xl text-ink-0">
        Often with
      </h2>
      <p className="mb-5 mt-1 text-sm text-ink-500">The people whose names keep turning up in {p.his} best-known work.</p>
      {!data ? (
        <div className="h-40 rounded-card bg-hover" aria-hidden />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {people.map((o) => {
            const mine = o.titles.filter(seen);
            const verb = o.job && o.job !== "cast" ? JOB[o.job] ?? "Worked on" : null;
            return (
              <li key={`${o.job}:${o.id}`}>
                <Link href={personPath(o.id, o.name)} className="flex h-full gap-4 rounded-card border border-line bg-raised p-4 transition-colors hover:bg-hover">
                  {o.profilePath ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={getPosterUrl(o.profilePath, "w185")} alt="" loading="lazy" className="aspect-2/3 w-16 shrink-0 rounded-media bg-hover object-cover" />
                  ) : (
                    <Avatar name={o.name} size={56} />
                  )}
                  <span className="flex min-w-0 flex-col gap-1">
                    <strong className="font-display text-xl font-normal text-ink-0">{o.name}</strong>
                    <span className="font-mono text-xs uppercase tracking-wide text-ink-500">{verb ? `${verb} ${o.count} of them` : `In ${o.count} of them`}</span>
                    <span className="text-sm text-ink-400">{o.titles.slice(0, 3).map((t) => t.title).join(", ")}</span>
                    <span className={`text-sm ${mine.length ? "text-accent" : "text-ink-500"}`}>
                      {mine.length === 0 ? "None seen yet" : mine.length === 1 ? `You've seen ${mine[0].title}` : `You've seen ${numberWord(mine.length)} of them`}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
