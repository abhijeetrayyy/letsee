"use client";

import Link from "@components/ui/AppLink";
import { personPath } from "@/utils/urls";
import { numberWord, seenIn, type Marks, type SeenCredit } from "@/utils/title/forYou";
import type { PersonWorkResponse } from "@/app/api/person-work/route";

export type FaceCast = { id: number; name: string; character?: string | null; profile_path?: string | null; episodeCount?: number };

/**
 * Faces you know (Main, FilmPhone, Series boards): the top-billed cast,
 * reordered by where you've seen them — favourites first — as big portraits,
 * each with the film or series you know them from under a hairline. No box
 * round a face: the picture is the card.
 *
 * The lookups are the page's (usePeopleWork, at most twelve, after first
 * paint, only when signed in); until they land, or signed out, this is the
 * cast in billing order, so it never waits on anything to paint. Episode
 * counts on a series are a spoiler ("who lasts"), so the shield hides them.
 */
export default function FacesYouKnow({
  cast,
  current,
  work,
  loaded,
  marks,
  signedIn,
  hideCounts = false,
  heading = "Faces you know",
  onOpenCast,
}: {
  cast: FaceCast[];
  current: { id: number; type: "movie" | "tv" };
  work: Map<number, PersonWorkResponse>;
  loaded: boolean;
  marks: Marks;
  signedIn: boolean;
  hideCounts?: boolean;
  heading?: string;
  onOpenCast?: () => void;
}) {
  const top = cast.slice(0, 12);
  if (top.length === 0) return null;

  const known = new Map<number, SeenCredit[]>();
  if (signedIn && loaded) {
    for (const c of top) {
      const w = work.get(c.id);
      if (!w) continue;
      const seen = seenIn(w, marks, current, ["acted", "created", "directed"]);
      if (seen.length) known.set(c.id, seen);
    }
  }
  const score = (c: FaceCast) => {
    const s = known.get(c.id);
    return s ? s.filter((x) => x.favourite).length * 3 + s.length : 0;
  };
  // Stable: billing order breaks ties, so the leads stay ahead of a bit part with the same score.
  const ordered = signedIn && loaded ? top.map((c, i) => ({ c, i })).sort((a, b) => score(b.c) - score(a.c) || a.i - b.i).map((x) => x.c) : top;

  const k = known.size;
  const note = !signedIn
    ? null
    : !loaded
      ? "The top-billed cast."
      : k === 0
        ? "None of the top-billed are in your diary yet."
        : k === top.length
          ? `You've seen every one of the top ${numberWord(top.length)} before. Here's where.`
          : `You've seen ${numberWord(k)} of them before. Here's where.`;

  const spoilerNote = hideCounts && current.type === "tv" ? "Episode counts stay hidden, since they give away who lasts." : null;

  return (
    <section id="faces" aria-labelledby="faces-h" className="scroll-mt-24">
      <div className="mb-3.5 flex items-baseline justify-between gap-4 sm:mb-5">
        <div className="min-w-0">
          <h2 id="faces-h" className="font-display text-2xl text-ink-0 sm:text-3xl">
            {signedIn ? heading : "Cast"}
          </h2>
          {(note || spoilerNote) && <p className="mt-1 text-sm text-ink-400 sm:text-base">{[note, spoilerNote].filter(Boolean).join(" ")}</p>}
        </div>
        {onOpenCast && (
          <button type="button" onClick={onOpenCast} className="-my-2 inline-flex min-h-11 shrink-0 items-center text-sm font-medium text-accent underline-offset-4 hover:underline">
            <span className="sm:hidden">All cast</span>
            <span className="hidden sm:inline">Full cast and crew</span>
          </button>
        )}
      </div>
      {/* No scroll-snap: the row reorders when your diary answers, and a snapped
          row would follow the face it was on and hide the new first ones. */}
      <ul className="no-scrollbar -mx-gutter flex gap-3 overflow-x-auto px-gutter pb-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-x-5 sm:gap-y-6 sm:overflow-visible sm:px-0 lg:grid-cols-4 xl:grid-cols-6">
        {ordered.map((c) => {
          const seen = known.get(c.id);
          const first = seen?.[0];
          const role = c.character?.trim();
          const count = !hideCounts && c.episodeCount ? `${c.episodeCount} episode${c.episodeCount === 1 ? "" : "s"}` : null;
          const from = seen ? workLine(seen) : null;
          return (
            <li key={c.id} className="w-32 shrink-0 sm:w-auto">
              <Link href={personPath(c.id, c.name)} className="group flex flex-col gap-1.5 rounded-control sm:gap-2.5">
                <span className="block aspect-4/5 w-full overflow-hidden rounded-control bg-hover">
                  {c.profile_path ? (
                    <picture>
                      <source media="(min-width: 40rem)" srcSet={`https://image.tmdb.org/t/p/w342${c.profile_path}`} />
                      <img
                        src={`https://image.tmdb.org/t/p/w185${c.profile_path}`}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className="size-full object-cover object-[50%_20%] transition-opacity group-hover:opacity-90"
                      />
                    </picture>
                  ) : (
                    <span aria-hidden className="flex size-full items-center justify-center font-display text-3xl text-ink-500">
                      {c.name.charAt(0)}
                    </span>
                  )}
                </span>
                <span className="block">
                  <strong className="block text-sm font-semibold leading-tight text-ink-0 group-hover:underline group-hover:decoration-line-input group-hover:underline-offset-4 sm:text-base sm:leading-snug">{c.name}</strong>
                  {/* On a phone the role and where you know them from share a line. */}
                  <span className="mt-0.5 block text-xs leading-snug text-ink-500 sm:text-sm">
                    {[role, count].filter(Boolean).join(" · ")}
                    {first && <span className="sm:hidden">{role || count ? " · " : ""}from {first.title}</span>}
                  </span>
                </span>
                {first ? (
                  <span className="hidden items-center gap-2 border-t border-line pt-2 text-sm leading-tight text-ink-300 sm:flex">
                    {first.posterPath && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img src={`https://image.tmdb.org/t/p/w92${first.posterPath}`} alt="" loading="lazy" decoding="async" className="h-9.75 w-6.5 shrink-0 rounded-sm object-cover" />
                    )}
                    <span className="line-clamp-2 min-w-0">
                      {from}
                      {first.favourite && <span className="font-medium text-accent"> · favourite</span>}
                    </span>
                  </span>
                ) : signedIn && loaded ? (
                  <span className="hidden border-t border-line pt-2 text-sm text-ink-500 sm:block">New to you</span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** "Good Will Hunting", "Interstellar and Dune", "Interstellar, Dune and one more". A favourite stands alone, since the line says so. */
export function workLine(seen: SeenCredit[]): string {
  if (seen.length === 0) return "";
  if (seen.length === 1 || seen[0].favourite) return seen[0].title;
  if (seen.length === 2) return `${seen[0].title} and ${seen[1].title}`;
  return `${seen[0].title}, ${seen[1].title} and ${numberWord(seen.length - 2)} more`;
}
