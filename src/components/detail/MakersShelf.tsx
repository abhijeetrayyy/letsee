"use client";

import Link from "@components/ui/AppLink";
import { Check } from "lucide-react";
import KeepSet from "@components/sets/KeepSet";
import Avatar from "@components/ui/Avatar";
import { personPath, titlePath } from "@/utils/urls";
import { isSeen, numberWord, type Marks } from "@/utils/title/forYou";
import type { PersonWorkResponse } from "@/app/api/person-work/route";
import type { KeyCrewMember } from "@components/detail/CrewBlock";

/**
 * Who made it (Main, Series boards): the director's films — or the creator's
 * series — in order, with your seen marks and "This one", and Keep as a set;
 * then the rest of the key crew as a short list of people. The shelf comes
 * from the same edge-cached `/api/person-work` read as Why this for you, so it
 * costs nothing more.
 */
/** Below this many TMDB votes a credit is a short or early work, not one of their films. */
const MIN_VOTES = 100;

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
  const others = crew.filter((c) => c.id !== person?.id);
  if (!person && others.length === 0) return null;

  // Their films, not every credit: shorts and early student work (a handful
  // of votes on TMDB) would bury the shelf. Anything you've seen, anything
  // not out yet and this title always stay.
  const list = work
    ? [...(role === "director" ? work.directed : work.created)]
        .filter((w) => (w.votes ?? MIN_VOTES) >= MIN_VOTES || w.upcoming || (w.id === current.id && w.type === current.type) || (signedIn && isSeen(marks, w.type, w.id)))
        .sort((a, b) => (a.year ?? "9999").localeCompare(b.year ?? "9999"))
    : [];
  const seenCount = signedIn ? list.filter((w) => !(w.id === current.id && w.type === current.type) && isSeen(marks, w.type, w.id)).length : 0;
  const what = role === "director" ? "films" : "series";
  const line = `${credit}.${signedIn && seenCount > 0 ? ` You've seen ${numberWord(seenCount)} of their ${what}.` : ""}`;

  return (
    <section id="makers" aria-labelledby="makers-h" className="scroll-mt-24">
      <h2 id="makers-h" className="mb-4 font-display text-2xl text-ink-0 sm:text-3xl">
        Who made it
      </h2>
      {person && (
        <article className="rounded-card bg-raised p-4 ring-1 ring-inset ring-line sm:p-5">
          <div className="flex flex-wrap items-center gap-4">
            {/* Hidden from the reader: the name is written right beside it. */}
            <span aria-hidden className="flex shrink-0">
              <Avatar src={person.profile_path ? `https://image.tmdb.org/t/p/w185${person.profile_path}` : null} name={person.name} size={64} />
            </span>
            <div className="min-w-0 flex-1">
              <Link href={personPath(person.id, person.name)} className="text-lg font-medium text-ink-0 hover:underline">
                {person.name}
              </Link>
              <p className="text-sm text-ink-400">{line}</p>
            </div>
            {list.length >= 2 && (
              <KeepSet setRef={{ kind: "person", refId: String(person.id), role }} name={person.name} imageUrl={person.profile_path ?? null} label={`Keep their ${what} as a set`} />
            )}
          </div>
          {list.length > 1 && (
            <ol className="no-scrollbar -mx-4 mt-4 flex gap-3 overflow-x-auto px-4 pb-1 sm:-mx-5 sm:px-5">
              {list.map((w) => {
                const here = w.id === current.id && w.type === current.type;
                const seen = !here && signedIn && isSeen(marks, w.type, w.id);
                return (
                  <li key={`${w.type}:${w.id}`} className="w-24 shrink-0">
                    <Link href={titlePath(w.type, w.id, w.title)} aria-current={here ? "page" : undefined} className="group block">
                      <div className={`relative aspect-2/3 overflow-hidden rounded-media bg-raised-2 ${here ? "ring-2 ring-ink-0" : ""}`}>
                        {w.posterPath && (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img src={`https://image.tmdb.org/t/p/w154${w.posterPath}`} alt="" loading="lazy" className="h-full w-full object-cover" />
                        )}
                        {seen && (
                          <span aria-hidden className="absolute right-1 top-1 flex size-5 items-center justify-center rounded-full bg-ink-0 text-page">
                            <Check className="size-3" />
                          </span>
                        )}
                      </div>
                      <span className="mt-1.5 block truncate text-xs text-ink-0 group-hover:underline">{w.title}</span>
                      <span className="block font-mono text-xs text-ink-500">{here ? "This one" : seen ? "Seen" : w.upcoming ? "Coming" : (w.year ?? "")}</span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          )}
        </article>
      )}
      {others.length > 0 && (
        <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {others.map((c) => (
            <li key={c.id}>
              <Link href={personPath(c.id, c.name)} className="flex min-h-14 items-center gap-3 rounded-card px-2 py-2 transition-colors hover:bg-hover">
                <span aria-hidden className="flex shrink-0">
                  <Avatar src={c.profile_path ? `https://image.tmdb.org/t/p/w92${c.profile_path}` : null} name={c.name} size={44} />
                </span>
                <span className="min-w-0">
                  <strong className="block truncate text-sm font-medium text-ink-0">{c.name}</strong>
                  <span className="block truncate text-xs text-ink-500">{c.job}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
