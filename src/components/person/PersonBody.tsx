"use client";

import { useContext, useMemo, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import useSWR from "swr";
import toast from "react-hot-toast";
import { Check, ChevronRight, Heart, LoaderCircle, Plus } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import { markToast } from "@components/ds/markToast";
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
  seenLine,
  youAndThem,
  type Decade,
  type FilmMark,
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

  const { later } = youAndThem(films, marks);
  /** The one to watch next: the best known of theirs on your Watch later. Ringed wherever it turns up. */
  const upNext = signedIn ? later[0] ?? null : null;

  return (
    <div className="flex flex-col">
      <div className="mx-auto flex w-full max-w-app flex-col px-gutter py-6 sm:pb-20 sm:pt-14">
        <YouAndThem name={name} films={films} marks={marks} p={p} signedIn={signedIn} knowing={knowing} me={user?.id ?? null} upNext={upNext} />
      </div>
      <Career name={name} acts={!department || department === "Acting"} films={films} marks={marks} p={p} birthYear={birthYear} signedIn={signedIn} upNext={upNext} />
      <div className="mx-auto flex w-full max-w-app flex-col gap-10 px-gutter pb-16 pt-9 sm:gap-20 sm:pb-20 sm:pt-18">
        <NextFromThem films={films} marks={marks} p={p} signedIn={signedIn} />
        <OftenWith personId={personId} films={films} marks={marks} p={p} />
        <section id="set" aria-labelledby="set-h" className="scroll-mt-24">
          <PersonSet personId={personId} name={name} profilePath={profilePath} department={department} he={p.he} his={p.his} upNext={upNext} />
        </section>
        <section id="details" aria-labelledby="details-h" className="flex scroll-mt-24 flex-col gap-4 sm:gap-5">
          <h2 id="details-h" className="text-2xl leading-tight text-ink-0 sm:text-3xl">
            Details
          </h2>
          {/* An only child: the server-drawn block beside siblings set off React's dev key check. */}
          <div>{details}</div>
          <details id="all-work" className="group mt-3 scroll-mt-24 rounded-card border border-line bg-raised">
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

const H2 = "text-2xl leading-tight text-ink-0 sm:text-4xl";
const RING = "outline-2 outline-offset-2 outline-action";

/* ── You and them ───────────────────────────────────────────────────────── */

function YouAndThem({
  name,
  films,
  marks,
  p,
  signedIn,
  knowing,
  me,
  upNext,
}: {
  name: string;
  films: PersonFilm[];
  marks: Marks;
  p: Pronouns;
  signedIn: boolean;
  knowing: boolean;
  me: string | null;
  upNext: PersonFilm | null;
}) {
  const pathname = usePathname() ?? "/app";
  const { seen, later } = youAndThem(films, marks);
  const top = [...films].sort((a, b) => b.voteCount - a.voteCount).slice(0, 20);
  const keys = top.map(filmKey);
  const { data: list } = useSWR(me ? ["rooms", me] : null, () => fetchRoomList(me!), { revalidateOnFocus: false });
  const people = useMemo(() => (list?.people ?? []).slice(0, 24).map((r) => r.person), [list]);
  const { data: seenBy } = useSWR(people.length && keys.length ? ["seen-by", keys.join(","), people.length] : null, () => peopleOnTitles(people, keys), { revalidateOnFocus: false });
  // One line each: the best known of theirs they've seen, and how many more.
  const theirs = people
    .map((who) => ({ who, saw: top.filter((f) => seenBy?.get(filmKey(f))?.some((x) => x.id === who.id)) }))
    .filter((x) => x.saw.length > 0)
    .slice(0, 4);

  if (knowing) return <div id="you" className="h-40 rounded-card bg-hover" aria-hidden />;

  return (
    <section id="you" aria-labelledby="you-h" className="flex scroll-mt-24 flex-col gap-3.5 sm:gap-6 max-sm:rounded-card max-sm:border max-sm:border-line max-sm:bg-raised max-sm:p-4">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5">
        <h2 id="you-h" className={H2}>
          You and <span className="max-sm:hidden">{name}</span>
          <span className="sm:hidden">{p.him}</span>
        </h2>
        {signedIn && <span className="font-mono text-xs uppercase tracking-wider text-ink-500 max-sm:hidden">From your diary and marks</span>}
        {signedIn && seen.length > 0 && <p className="basis-full text-sm text-ink-400 sm:hidden">{seenLine(seen)}</p>}
      </div>
      {!signedIn ? (
        <p className="text-sm leading-relaxed text-ink-400 sm:text-base">
          <Link href={`/login?next=${encodeURIComponent(pathname)}`} className="font-medium text-ink-0 underline decoration-line-input underline-offset-4">
            Sign in
          </Link>{" "}
          to see which of {p.his} films you&apos;ve seen, and where you know {p.him} from.
        </p>
      ) : (
        <div className="flex flex-wrap items-start gap-x-8 gap-y-6">
          <div className="flex min-w-0 grow-999 basis-140 flex-col gap-3.5">
            <p className={`text-base text-ink-300 sm:text-lg ${seen.length ? "max-sm:hidden" : ""}`}>
              {seen.length ? knownFromLine(seen, p) : `You haven't logged any of ${p.his} films yet.${top[0] ? ` ${top[0].title} is the one most people know ${p.him} from.` : ""}`}
            </p>

            {/* A phone: three of them, ringed, by who they played (board PersonPhone). */}
            {seen.length > 0 && (
              <ul className="grid grid-cols-3 gap-3 sm:hidden">
                {seen.slice(0, 3).map((f) => (
                  <li key={filmKey(f)} className="min-w-0">
                    <Link href={titlePath(f.mediaType, f.id, f.title)} className="flex flex-col gap-2 text-xs leading-snug">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={getPosterUrl(f.posterPath, "w185")} alt="" loading="lazy" className={`aspect-2/3 w-full rounded-lg bg-hover object-cover ${RING}`} />
                      <span className="min-w-0">
                        <strong className="line-clamp-2 font-semibold text-ink-0">{f.characters?.[0] ?? f.title}</strong>
                        <span className="block font-medium text-accent">{f.mark}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {later.length > 0 && (
              <a href="#next" className={`flex min-h-11 items-center gap-3 text-sm text-ink-0 sm:hidden ${seen.length ? "border-t border-line pt-3" : ""}`}>
                <span aria-hidden className="flex">
                  {later.slice(0, 4).map((f, i) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={filmKey(f)} src={getPosterUrl(f.posterPath, "w92")} alt="" loading="lazy" className={`aspect-2/3 w-7 rounded-sm bg-hover object-cover ring-2 ring-raised ${i ? "-ml-2.5" : ""}`} />
                  ))}
                </span>
                <span className="min-w-0 flex-1">{later.length === 1 ? `${later[0].title} is on your Watch later` : `${cap(numberWord(later.length))}${seen.length ? " more" : ""} are on your Watch later`}</span>
                <ChevronRight className="size-4 shrink-0 text-ink-500" aria-hidden />
              </a>
            )}

            {/* A wide screen: large cards, two across, and the next one in a dashed frame (board Person). */}
            {(seen.length > 0 || upNext) && (
              <ul className="grid grid-cols-2 gap-4 max-sm:hidden">
                {seen.slice(0, upNext ? 3 : 4).map((f) => (
                  <li key={filmKey(f)} className="min-w-0">
                    <KnownCard film={f} className="border border-line bg-raised" ringed>
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent">
                        {f.mark === "Favourite" ? <Heart className="size-3.5 fill-current" aria-hidden /> : <Check className="size-3.5" aria-hidden />}
                        {f.mark}
                      </span>
                    </KnownCard>
                  </li>
                ))}
                {upNext && (
                  <li className="min-w-0">
                    <KnownCard film={upNext} className="border-2 border-dashed border-line-input">
                      <span className="text-sm font-semibold text-ink-0">Up next for you</span>
                      <span className="text-sm text-ink-400">It&apos;s on your Watch later.</span>
                    </KnownCard>
                  </li>
                )}
              </ul>
            )}
          </div>

          {(theirs.length > 0 || later.length > 0) && (
            <aside aria-label={`Your people and ${p.him}`} className={`flex min-w-0 grow basis-80 flex-col gap-3.5 sm:rounded-card sm:border sm:border-line sm:bg-raised sm:p-5 ${theirs.length ? "" : "max-sm:hidden"}`}>
              {theirs.length > 0 && (
                <>
                  <h3 className="text-base font-semibold text-ink-0">Your people and {p.him}</h3>
                  <ul className="grid gap-3.5">
                    {theirs.map(({ who, saw }) => (
                      <li key={who.id} className="flex items-center gap-3 text-sm text-ink-400">
                        <Avatar src={who.avatarUrl} name={who.username} size={36} />
                        <span className="min-w-0">
                          <strong className="font-semibold text-ink-0">{who.username}</strong> has seen{" "}
                          <Link href={titlePath(saw[0].mediaType, saw[0].id, saw[0].title)} className="text-ink-0 hover:underline">
                            {saw[0].title}
                          </Link>
                          {saw.length > 1 && ` and ${numberWord(saw.length - 1)} more of ${p.his}`}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {later.length > 0 && (
                <div className={`flex flex-col gap-2.5 max-sm:hidden ${theirs.length ? "border-t border-line pt-3.5" : ""}`}>
                  <span className="text-sm text-ink-300">
                    {later.length === 1 ? `${later[0].title} is on your Watch later.` : `${cap(numberWord(later.length))} of ${p.his} films are already on your Watch later.`}
                  </span>
                  <span className="flex gap-2">
                    {later.slice(0, 5).map((f) => (
                      <Link key={filmKey(f)} href={titlePath(f.mediaType, f.id, f.title)}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={getPosterUrl(f.posterPath, "w92")} alt={f.title} loading="lazy" className="aspect-2/3 w-13 rounded-sm bg-hover object-cover" />
                      </Link>
                    ))}
                  </span>
                </div>
              )}
            </aside>
          )}
        </div>
      )}
    </section>
  );
}

const cap = (s: string) => `${s[0].toUpperCase()}${s.slice(1)}`;

/** One film you know them from: the poster, the year and the part, the title, and where you stand with it. */
function KnownCard({ film: f, ringed = false, className, children }: { film: PersonFilm; ringed?: boolean; className: string; children: React.ReactNode }) {
  return (
    <Link href={titlePath(f.mediaType, f.id, f.title)} className={`flex h-full gap-4 rounded-card p-4 transition-colors hover:bg-hover ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={getPosterUrl(f.posterPath, "w185")} alt="" loading="lazy" className={`aspect-2/3 w-24 shrink-0 self-start rounded-lg bg-hover object-cover ${ringed ? RING : ""}`} />
      <span className="flex min-w-0 flex-col gap-1">
        <span className="font-mono text-xs uppercase tracking-wide text-ink-500">{[f.year, roleOf(f)].filter(Boolean).join(" · ")}</span>
        <strong className="text-lg font-semibold leading-snug text-ink-0">{f.title}</strong>
        {children}
      </span>
    </Link>
  );
}

/* ── Their career ───────────────────────────────────────────────────────── */

/** True on a phone, once the browser knows; false in the page's cached HTML. */
function usePhone(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const q = window.matchMedia("(max-width: 639px)");
      q.addEventListener("change", onChange);
      return () => q.removeEventListener("change", onChange);
    },
    () => window.matchMedia("(max-width: 639px)").matches,
    () => false,
  );
}

type DecadeFilm = Decade["films"][number];

/** The one word on a poster: your mark first, then "Out 18 Dec" for what's still to come, then that it's a series. */
function tagOf(f: DecadeFilm, next: boolean, today: string | null): { label: string; look: string } | null {
  if (f.mark === "Favourite") return { label: "Favourite", look: "bg-action text-on-action" };
  if (next) return { label: "Up next", look: "bg-inverse text-ink-900" };
  if (isSeenMark(f.mark)) return { label: f.mark as NonNullable<FilmMark>, look: "bg-inverse text-ink-900" };
  const quiet = "bg-page/85 text-ink-0";
  if (f.mark) return { label: f.mark, look: quiet };
  if (today && f.date && f.date > today) return { label: `Out ${dayMonth(f.date)}`, look: quiet };
  return f.mediaType === "tv" ? { label: "Series", look: quiet } : null;
}

function dayMonth(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1)).toLocaleDateString("en-GB", { timeZone: "UTC", day: "numeric", month: "short" });
}

function CareerFilm({ film: f, next, today, dark }: { film: DecadeFilm; next: boolean; today: string | null; dark: boolean }) {
  const tag = tagOf(f, next, today);
  const ring = isSeenMark(f.mark) ? `outline-2 outline-offset-2 ${dark ? "outline-accent" : "outline-action"}` : next ? "outline-2 outline-offset-2 outline-ink-0" : "";
  return (
    <Link href={titlePath(f.mediaType, f.id, f.title)} className="group flex flex-col gap-2">
      <span className="relative block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={getPosterUrl(f.posterPath, "w185")} alt="" loading="lazy" className={`aspect-2/3 w-full rounded-lg bg-raised object-cover transition-opacity group-hover:opacity-90 ${ring}`} />
        {tag && (
          // On film whatever the page's palette, so the quiet ones read on any poster.
          <span data-theme={dark ? undefined : "dark"} className={`absolute bottom-1.5 left-1.5 inline-flex h-5.5 items-center rounded-full px-2 text-xs font-semibold ${tag.look}`}>
            {tag.label}
          </span>
        )}
      </span>
      <span className="flex min-w-0 flex-col">
        <strong className="line-clamp-3 text-sm font-semibold leading-snug text-ink-0">{f.title}</strong>
        <span className="line-clamp-2 text-xs leading-snug text-ink-500">{[f.year, f.characters?.[0] ?? f.jobs?.[0]].filter(Boolean).join(" · ")}</span>
      </span>
    </Link>
  );
}

function Career({ name, acts, films, marks, p, birthYear, signedIn, upNext }: { name: string; /** They're known for acting, so a credit says who they played. */ acts: boolean; films: PersonFilm[]; marks: Marks; p: Pronouns; birthYear: number | null; signedIn: boolean; upNext: PersonFilm | null }) {
  const phone = usePhone();
  const now = useToday();
  const today = now ? `${now.y}-${String(now.m).padStart(2, "0")}-${String(now.d).padStart(2, "0")}` : null;
  const decades = byDecade(films, marks, 8, birthYear);
  if (!decades.length) return null;
  const isNext = (f: PersonFilm) => !!upNext && filmKey(f) === filmKey(upNext);
  if (phone) return <CareerPhone decades={decades} p={p} signedIn={signedIn} isNext={isNext} today={today} total={films.length} />;
  return (
    <section id="career" aria-labelledby="career-h" data-theme="dark" className="scroll-mt-14 bg-page py-9 sm:py-16">
      <div className="mx-auto w-full max-w-app px-gutter">
        <div className="mb-9 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="flex flex-col gap-1.5">
            <h2 id="career-h" className={H2}>
              {p.His} career, decade by decade
            </h2>
            <p className="text-sm text-ink-400 sm:text-base">
              The titles people know {name.split(" ")[0]} for, with {acts ? `who ${p.he} played` : `what ${p.he} did`}.{signedIn ? " Yours are ringed." : ""}
            </p>
          </div>
          <p className="flex flex-wrap items-center gap-x-4.5 gap-y-1 text-sm text-ink-400">
            {signedIn && (
              <span className="inline-flex items-center gap-2.5">
                <span aria-hidden className="size-3.5 rounded-sm outline-2 outline-offset-1 outline-accent" /> You&apos;ve seen it
              </span>
            )}
            {upNext && (
              <span className="inline-flex items-center gap-2.5">
                <span aria-hidden className="size-3.5 rounded-sm outline-2 outline-offset-1 outline-ink-0" /> Up next
              </span>
            )}
            <a href="#all-work" className="inline-flex min-h-11 items-center font-medium text-accent underline-offset-4 hover:underline">
              See all {films.length} titles
            </a>
          </p>
        </div>
        <ol className="flex flex-col gap-9">
          {decades.map((d) => (
            <li key={d.label} className="grid gap-x-8 gap-y-4 border-t border-line-strong pt-7 lg:grid-cols-[12.5rem_minmax(0,1fr)]">
              <div className="flex flex-col gap-2">
                <h3 className="font-display text-5xl font-medium leading-none tracking-tight text-ink-0">{d.label}</h3>
                <p className="text-sm leading-relaxed text-ink-400">{decadeSummary(d)}</p>
                {signedIn && <p className="font-mono text-xs uppercase tracking-wide text-ink-500">{decadeNote(d)}</p>}
              </div>
              <ul className="grid grid-cols-3 gap-x-3.5 gap-y-5 md:grid-cols-6 lg:grid-cols-8">
                {d.films.map((f) => (
                  <li key={filmKey(f)} className="min-w-0">
                    <CareerFilm film={f} next={isNext(f)} today={today} dark />
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/** A phone holds one decade at a time, on paper, behind a row of them (board PersonPhone). */
function CareerPhone({ decades, p, signedIn, isNext, today, total }: { decades: Decade[]; p: Pronouns; signedIn: boolean; isNext: (f: PersonFilm) => boolean; today: string | null; total: number }) {
  // Where to start: the decade you've seen most of; failing that, the one with their best-known title.
  const best = [...decades].sort((a, b) => b.seen - a.seen || Math.max(...b.films.map((f) => f.voteCount)) - Math.max(...a.films.map((f) => f.voteCount)))[0];
  const [picked, setPicked] = useState<string | null>(null);
  const d = decades.find((x) => x.label === picked) ?? best;
  return (
    <section id="career" aria-labelledby="career-h" className="flex scroll-mt-14 flex-col gap-3.5 px-gutter pt-3">
      <h2 id="career-h" className={H2}>
        {p.His} career
      </h2>
      <div role="group" aria-label="Decade" className="no-scrollbar flex gap-1.5 overflow-x-auto rounded-full bg-hover p-1">
        {decades.map((x) => (
          <button
            key={x.label}
            type="button"
            aria-pressed={x.label === d.label}
            onClick={() => setPicked(x.label)}
            className={`h-11 min-w-18 flex-1 rounded-full text-sm font-semibold transition-colors ${x.label === d.label ? "bg-raised text-ink-0 shadow-sm" : "text-ink-400"}`}
          >
            {x.label}
          </button>
        ))}
      </div>
      <p className="text-sm text-ink-400">
        {decadeSummary(d)} {signedIn && <span className="font-mono text-xs uppercase tracking-wide text-ink-500">{decadeNote(d)}</span>}
      </p>
      <ul className="grid grid-cols-3 gap-x-3 gap-y-4">
        {d.films.map((f) => (
          <li key={filmKey(f)} className="min-w-0">
            <CareerFilm film={f} next={isNext(f)} today={today} dark={false} />
          </li>
        ))}
      </ul>
      <a href="#all-work" className="inline-flex min-h-11 items-center self-start text-sm font-medium text-accent">
        See all {total} titles
      </a>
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
    <section id="next" aria-labelledby="next-h" className="flex scroll-mt-24 flex-col gap-3 sm:gap-6">
      <div className="flex flex-col gap-1.5">
        <h2 id="next-h" className={H2}>
          Next from {p.him}, and why
        </h2>
        <p className="text-sm text-ink-400 sm:text-base">
          {signedIn ? `${p.His} titles you haven't seen, each with one reason that's about you or about the film.` : `${p.His} titles worth starting with, each with one reason.`}
        </p>
      </div>
      {!iso && <div className="h-80 rounded-card bg-hover" aria-hidden />}
      {/* Four on a phone, which has every one of them above; eight, four across, on a wide screen. */}
      <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4 max-sm:[&>li:nth-child(n+5)]:hidden">
        {picks.map(({ film: f, tag, why, later }, i) => (
          <li key={filmKey(f)} className={`group relative flex min-w-0 gap-3.5 rounded-card bg-raised p-3 sm:gap-4 sm:p-4 ${signedIn && i === 0 ? "ring-2 ring-inset ring-ink-0" : "ring-1 ring-inset ring-line"}`}>
            <Link href={titlePath(f.mediaType, f.id, f.title)} aria-label={`Open ${f.title}`} className="relative shrink-0 self-start">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={getPosterUrl(f.posterPath, "w185")} alt="" loading="lazy" className="aspect-2/3 w-16 rounded-media bg-hover object-cover sm:w-21" />
            </Link>
            {/* Seen it already, or something else to say: the whole mark sheet, as you point at the poster. */}
            <QuickMarkButton
              title={{ itemId: String(f.id), itemType: f.mediaType, itemName: f.title, imageUrl: f.posterPath }}
              className="absolute left-5 top-5 hidden opacity-0 focus-visible:opacity-100 group-hover:opacity-100 pointer-fine:flex"
            />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="font-mono text-xs uppercase leading-snug tracking-wider text-accent">{tag}</span>
              <Link href={titlePath(f.mediaType, f.id, f.title)} className="text-base font-semibold leading-snug text-ink-0 hover:underline">
                {f.title}
              </Link>
              <span className="text-xs text-ink-500">{[f.year, f.characters?.[0], f.mediaType === "tv" ? "Series" : null].filter(Boolean).join(" · ")}</span>
              <span className="pt-0.5 text-sm leading-snug text-ink-300">{why}</span>
              {/* On it already: the line over the title has said so. */}
              {signedIn && !later && <SaveLater film={f} />}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** "Watch later", in words, on the card itself: saves at once, with Undo. */
function SaveLater({ film: f }: { film: PersonFilm }) {
  const { togglePreference } = useContext(UserPrefrenceContext);
  const [busy, setBusy] = useState(false);
  const set = (on: boolean) =>
    togglePreference({ funcType: "watchlater", itemId: f.id, name: f.title, mediaType: f.mediaType, imgUrl: f.posterPath ?? undefined, adult: false, genres: [], currentState: !on }).catch(() => ({ ok: false }));
  const save = async () => {
    setBusy(true);
    const { ok } = await set(true);
    setBusy(false);
    if (!ok) {
      toast.error("That didn't save. Check your connection and try again.");
      return;
    }
    markToast({ text: `${f.title} is on your Watch later`, undo: () => void set(false) });
  };
  return (
    <button
      type="button"
      onClick={() => void save()}
      disabled={busy}
      aria-label={`Save ${f.title} to Watch later`}
      className="mt-1 inline-flex h-11 items-center gap-1.5 self-start rounded-full bg-raised px-3 text-sm font-medium text-ink-0 ring-1 ring-inset ring-line-strong transition-colors hover:bg-hover disabled:opacity-60 sm:h-9"
    >
      {busy ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden /> : <Plus className="size-3.5" aria-hidden />}
      Watch later
    </button>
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
    <section ref={ref} id="often" aria-labelledby="often-h" className="flex scroll-mt-24 flex-col gap-3.5 sm:gap-6">
      <div className="flex flex-col gap-1.5">
        <h2 id="often-h" className={H2}>
          Often with
        </h2>
        <p className="text-sm text-ink-400 sm:text-base">The people whose names keep turning up in {p.his} best-known work.</p>
      </div>
      {/* A row of faces to swipe on a phone; cards, six across, on a wide screen. */}
      <ul className="no-scrollbar grid gap-4 max-sm:-mx-gutter max-sm:flex max-sm:snap-x max-sm:scroll-px-gutter max-sm:gap-4 max-sm:overflow-x-auto max-sm:px-gutter sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
        {!data &&
          [0, 1, 2, 3, 4, 5].map((i) => (
            <li key={i} aria-hidden className="flex flex-col gap-2.5 max-sm:w-28 max-sm:shrink-0 sm:h-64 sm:rounded-card sm:border sm:border-line sm:bg-raised sm:p-4">
              <span className="size-18 rounded-full bg-hover" />
              <span className="h-4 w-20 rounded-sm bg-hover" />
            </li>
          ))}
        {people.map((o) => {
          const mine = o.titles.filter(seen);
          const verb = o.job && o.job !== "cast" ? JOB[o.job] ?? "Worked on" : null;
          return (
            <li key={`${o.job}:${o.id}`} className="min-w-0 max-sm:w-28 max-sm:shrink-0 max-sm:snap-start">
              <Link href={personPath(o.id, o.name)} className="flex h-full flex-col gap-1.5 transition-colors sm:gap-2.5 sm:rounded-card sm:border sm:border-line sm:bg-raised sm:p-4 sm:hover:bg-hover">
                {o.profilePath ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={getPosterUrl(o.profilePath, "w185")} alt="" loading="lazy" className="size-18 shrink-0 rounded-full bg-hover object-cover object-[50%_20%]" />
                ) : (
                  <Avatar name={o.name} size={72} />
                )}
                <span className="flex flex-col gap-0.5">
                  <strong className="text-sm font-semibold leading-snug text-ink-0 sm:text-base">{o.name}</strong>
                  <span className="text-xs leading-snug text-ink-500 sm:font-mono sm:uppercase sm:tracking-wide">{verb ? `${verb} ${o.count} of them` : `${o.count} films`}</span>
                </span>
                <span className="text-sm leading-snug text-ink-300 max-sm:hidden">{o.titles.slice(0, 3).map((t) => t.title).join(", ")}</span>
                <span className={`mt-auto border-t border-line pt-2 text-sm font-medium max-sm:hidden ${mine.length ? "text-accent" : "text-ink-400"}`}>
                  {mine.length === 0 ? "None seen yet" : mine.length === 1 ? `You've seen ${mine[0].title}` : `You've seen ${numberWord(mine.length)} of them`}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
