"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import Link from "@components/ui/AppLink";
import { useMounted } from "@/hooks/useMounted";
import { useMediaInteraction } from "@/app/contextAPI/MediaInteractionProvider";
import { numberWord } from "@/utils/title/forYou";
import { titlePath } from "@/utils/urls";
import type { CollectionPart } from "@/app/api/collection/route";
import { afterThis } from "./titleWords";

const POSTER = "https://image.tmdb.org/t/p";

const isoToday = () => new Date().toLocaleDateString("en-CA");
const shortDay = (iso: string) => {
  const d = new Date(`${iso}T00:00:00`);
  const far = iso.slice(0, 4) !== String(new Date().getFullYear());
  return d.toLocaleDateString(undefined, far ? { day: "numeric", month: "short", year: "numeric" } : { weekday: "short", day: "numeric", month: "short" });
};

/** Around this one, how many parts show before "Show all": two rows of three. */
const SHOWN = 6;

/**
 * Watch order (Main and FilmPhone boards): a saga's films in the order they
 * came out, each a wide card with its poster, its part, and where you are with
 * it; the one you're on is outlined in black. On a phone they're posters side
 * by side, green around the ones you've seen.
 *
 * A card is a link, never a switch: marking happens on that film's own page.
 * Measured live, 40% of popular films belong to a collection. Median three
 * films, but James Bond has 27 — past six, the ones around this film show and
 * the rest are a tap away. The page doesn't render this for a set of one.
 */
export default function FranchiseStrip({ parts, currentId }: { parts: CollectionPart[]; currentId: number }) {
  const { getStatus, isAuthenticated, loading } = useMediaInteraction();
  const mounted = useMounted();
  const [all, setAll] = useState(false);
  const today = mounted ? isoToday() : null;

  const at = Math.max(0, parts.findIndex((p) => p.id === currentId));
  const from = all || parts.length <= SHOWN ? 0 : Math.min(Math.max(0, at - 2), parts.length - SHOWN);
  const shown = all ? parts : parts.slice(from, from + SHOWN);
  const known = mounted && isAuthenticated && !loading;
  const statusOf = (id: number) => (known ? getStatus(String(id), "movie") : null);
  const nextUp = known ? parts.find((p) => statusOf(p.id) !== "watched") : null;
  const line = today ? afterThis(parts, currentId, today, shortDay) : null;

  return (
    <>
      <ol className={`grid grid-cols-3 gap-x-2.5 gap-y-5 md:gap-4 ${shown.length === 2 ? "md:grid-cols-2" : ""}`}>
        {shown.map((p, n) => {
          const here = p.id === currentId;
          const seen = statusOf(p.id) === "watched";
          const ahead = !!today && (!p.releaseDate || p.releaseDate > today);
          const year = p.releaseDate?.slice(0, 4);
          return (
            <li key={p.id}>
              <Link
                href={titlePath("movie", p.id, p.title)}
                aria-current={here ? "page" : undefined}
                className={`flex h-full flex-col gap-2 md:flex-row md:items-center md:gap-3.5 md:rounded-card md:bg-raised md:p-3.5 md:hover:bg-hover ${
                  here ? "md:ring-2 md:ring-inset md:ring-ink-0" : "md:ring-1 md:ring-inset md:ring-line"
                }`}
              >
                <span
                  className={`block aspect-2/3 w-full shrink-0 overflow-hidden rounded-media bg-hover max-md:outline-2 max-md:outline-offset-2 md:w-16 ${
                    here ? "max-md:outline-ink-0" : seen ? "max-md:outline-action" : "max-md:outline-transparent"
                  }`}
                >
                  {p.posterPath && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={`${POSTER}/w154${p.posterPath}`}
                      srcSet={`${POSTER}/w154${p.posterPath} 154w, ${POSTER}/w342${p.posterPath} 342w`}
                      sizes="(min-width: 48rem) 64px, 30vw"
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover"
                    />
                  )}
                </span>
                <span className="min-w-0 max-md:pt-0.5">
                  <span className="hidden font-mono text-xs uppercase tracking-wide text-ink-500 md:block">
                    Part {numberWord(from + n + 1)}
                    {year ? ` · ${year}` : ""}
                  </span>
                  <strong className="line-clamp-2 text-sm font-semibold leading-snug text-ink-0 md:mt-1 md:text-base md:leading-snug">{p.title}</strong>
                  <span className={`mt-0.5 flex items-center gap-1.5 text-sm md:mt-1 ${seen && !here ? "font-medium text-accent" : here ? "font-medium text-ink-0" : "text-ink-400"}`}>
                    {seen && !here && <Check className="hidden size-3.5 shrink-0 md:block" strokeWidth={2.6} aria-hidden />}
                    {here ? (
                      <>
                        You are here
                        {nextUp?.id === p.id && at > 0 && <span className="hidden md:inline"> · next up</span>}
                      </>
                    ) : seen ? (
                      "Watched"
                    ) : ahead ? (
                      p.releaseDate ? `Out ${shortDay(p.releaseDate)}` : "No date yet"
                    ) : statusOf(p.id) === "watchlist" ? (
                      "On Watch later"
                    ) : nextUp?.id === p.id ? (
                      "Start here"
                    ) : (
                      <span className="md:hidden">{year}</span>
                    )}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
      {!all && parts.length > SHOWN && (
        <button type="button" onClick={() => setAll(true)} className="btn-secondary mt-4 min-h-11">
          Show all {parts.length}
        </button>
      )}
      {line && <p className="mt-4 hidden text-sm text-ink-400 md:block">{line}</p>}
    </>
  );
}
