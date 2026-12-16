"use client";

import Link from "@components/ui/AppLink";
import { personPath } from "@/utils/urls";
import { seenIn, type Marks, type SeenCredit } from "@/utils/title/forYou";
import type { PersonWorkResponse } from "@/app/api/person-work/route";

export type FaceCast = { id: number; name: string; character?: string | null; profile_path?: string | null; episodeCount?: number };

/**
 * Faces you know (Main, FilmPhone, Series boards): the top-billed cast,
 * reordered by where you've seen them — favourites first — each with the
 * film or series you know them from.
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
          ? `You've seen every one of the top ${top.length === 12 ? "twelve" : top.length} before. Here's where.`
          : `You've seen ${k === 1 ? "one" : k} of them before. Here's where.`;

  return (
    <section id="faces" aria-labelledby="faces-h" className="scroll-mt-24">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="faces-h" className="font-display text-2xl text-ink-0 sm:text-3xl">
            {signedIn ? heading : "Cast"}
          </h2>
          {note && <p className="mt-1 text-sm text-ink-500">{note}</p>}
          {hideCounts && current.type === "tv" && <p className="mt-1 text-sm text-ink-500">Episode counts stay hidden, since they give away who lasts.</p>}
        </div>
        {onOpenCast && (
          <button type="button" onClick={onOpenCast} className="btn-secondary">
            Full cast and crew
          </button>
        )}
      </div>
      <ul className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 lg:grid-cols-4 xl:grid-cols-6">
        {ordered.map((c) => {
          const seen = known.get(c.id);
          const first = seen?.[0];
          const role = c.character?.trim();
          const count = !hideCounts && c.episodeCount ? `${c.episodeCount} episode${c.episodeCount === 1 ? "" : "s"}` : null;
          return (
            <li key={c.id} className="w-40 shrink-0 snap-start sm:w-auto">
              <Link href={personPath(c.id, c.name)} className="group flex h-full flex-col rounded-card bg-raised ring-1 ring-inset ring-line transition-colors hover:bg-hover">
                <div className="aspect-4/5 w-full overflow-hidden rounded-t-card bg-raised-2">
                  {c.profile_path ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={`https://image.tmdb.org/t/p/w185${c.profile_path}`} alt="" loading="lazy" className="h-full w-full object-cover" />
                  ) : (
                    <span aria-hidden className="flex h-full w-full items-center justify-center font-display text-3xl text-ink-500">
                      {c.name.charAt(0)}
                    </span>
                  )}
                </div>
                <div className="flex flex-1 flex-col gap-0.5 p-3">
                  <strong className="text-sm font-medium leading-snug text-ink-0">{c.name}</strong>
                  {(role || count) && <span className="text-xs leading-snug text-ink-400">{[role, count].filter(Boolean).join(" · ")}</span>}
                  {first ? (
                    <span className="mt-2 flex items-center gap-2 border-t border-line pt-2 text-xs leading-snug text-ink-300">
                      {first.posterPath && (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img src={`https://image.tmdb.org/t/p/w92${first.posterPath}`} alt="" loading="lazy" className="h-9 w-6 shrink-0 rounded-sm object-cover" />
                      )}
                      <span className="min-w-0">
                        {seen!.length > 2 ? `${seen![0].title}, ${seen![1].title} and ${seen!.length - 2 === 1 ? "one" : seen!.length - 2} more` : seen!.length === 2 ? `${seen![0].title} and ${seen![1].title}` : first.title}
                        {first.favourite && <span className="text-accent"> · favourite</span>}
                      </span>
                    </span>
                  ) : signedIn && loaded ? (
                    <span className="mt-2 border-t border-line pt-2 text-xs text-ink-500">New to you</span>
                  ) : null}
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
