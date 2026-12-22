"use client";

import { useContext, useMemo, useState } from "react";
import useSWR from "swr";
import { Shuffle } from "lucide-react";
import Link from "@components/ui/AppLink";
import UserPrefrenceContext from "@/app/contextAPI/userPrefrence";
import { useTitleBrief } from "@components/search/v2/browseData";
import { useToday } from "@/hooks/useToday";
import { fetchFavourites } from "@/lib/db/favourites";
import { swrFetcher } from "@/utils/swrFetcher";
import { getPosterUrl } from "@/utils/imageUrl";
import { titlePath } from "@/utils/urls";
import type { BecauseItem } from "@/utils/title/because";
import type { PersonWorkResponse, WorkItem } from "@/app/api/person-work/route";
import { PosterTile } from "./parts";

/**
 * "Because you love A Separation" (Home board): what to watch next from one
 * of your favourites, each with why — the same director, someone in it, or a
 * film TMDB puts beside it — minus anything already in your library.
 *
 * Favourites are the strongest thing anyone tells letsee about their taste
 * (the owner: "you know about any person by their favourites"). One a day,
 * chosen by the date so Home doesn't reshuffle on every visit; "Another
 * favourite" moves to the next. The favourites read is the profile's own
 * cache entry; the film, its director's work and its lead's come from
 * edge-cached routes that hold nothing about you, and what you've already
 * seen of theirs is worked out here from your own marks.
 */
const MIN = 4;
const SHOWN = 6;
/** Below this many TMDB votes it's a short or an early work, not the next thing to watch. */
const KNOWN = 50;

type Idea = { id: number; type: "movie" | "tv"; title: string; posterPath: string | null; year: string | null; reason: string };

export default function BecauseYouLove({ me }: { me: string }) {
  const { data: favourites } = useSWR(["favourites", me, me], () => fetchFavourites(me), { revalidateOnFocus: false });
  const { getStatus, hasFavorite } = useContext(UserPrefrenceContext);
  const today = useToday();
  const [step, setStep] = useState(0);

  const seeds = useMemo(() => (favourites ?? []).filter((f) => f.imageUrl && f.itemName), [favourites]);
  // The reader's date, after mount: the same favourite all day, a new one tomorrow.
  const day = today ? Math.floor(Date.UTC(today.y, today.m - 1, today.d) / 86_400_000) : null;
  const seed = day != null && seeds.length ? seeds[(day + step) % seeds.length] : null;

  const { data } = useSWR<{ items: BecauseItem[] }>(seed ? `/api/because?type=${seed.itemType}&id=${seed.itemId}` : null, swrFetcher, { revalidateOnFocus: false });
  const brief = useTitleBrief(seed);
  const maker = brief?.by[0] ?? null;
  const star = brief?.cast[0] ?? null;
  const { data: made, error: madeError } = useSWR<PersonWorkResponse>(maker ? `/api/person-work?id=${maker.id}` : null, swrFetcher, { revalidateOnFocus: false });
  const other = star && star.id !== maker?.id ? star : null;
  const { data: starred, error: starredError } = useSWR<PersonWorkResponse>(other ? `/api/person-work?id=${other.id}` : null, swrFetcher, { revalidateOnFocus: false });

  // The whole row at once: drawn from half of it, the posters would change under the reader.
  if (!seed || !data || brief === undefined || (maker && !made && !madeError) || (other && !starred && !starredError)) return null;

  const theirs = made ? (seed.itemType === "tv" ? made.created : made.directed) : [];
  const notIt = (w: WorkItem) => !(String(w.id) === seed.itemId && w.type === seed.itemType);
  const fresh = (w: { id: number; type: "movie" | "tv" }) => !getStatus(String(w.id), w.type) && !hasFavorite(String(w.id), w.type);
  const best = (list: WorkItem[], n: number) =>
    list
      .filter((w) => notIt(w) && fresh(w) && w.posterPath && !w.upcoming && (w.votes ?? 0) >= KNOWN)
      .sort((a, b) => (b.votes ?? 0) - (a.votes ?? 0))
      .slice(0, n);

  const same = seed.itemType === "tv" ? "Same creator" : "Same director";
  const ideas: Idea[] = [];
  const add = (w: { id: number; type: "movie" | "tv"; title: string; posterPath: string | null; year: string | null }, reason: string) => {
    if (!ideas.some((x) => x.id === w.id && x.type === w.type)) ideas.push({ id: w.id, type: w.type, title: w.title, posterPath: w.posterPath, year: w.year, reason });
  };
  for (const w of best(theirs, 2)) add(w, same);
  if (other) for (const w of best(starred?.acted ?? [], 1)) add(w, other.name);
  for (const i of data.items) {
    if (!fresh(i)) continue;
    add(i, theirs.some((w) => w.id === i.id && w.type === i.type) ? same : other && starred?.acted.some((w) => w.id === i.id && w.type === i.type) ? other.name : "Goes with it");
  }
  if (ideas.length < MIN) return null;

  // What you already have of the same maker's: true sentences, from your own marks.
  const seen = theirs.find((w) => notIt(w) && getStatus(String(w.id), w.type) === "watched");
  const later = theirs.find((w) => notIt(w) && getStatus(String(w.id), w.type) === "watchlist");

  return (
    <div className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-start md:gap-x-8 md:gap-y-6">
      <div className="flex min-w-0 flex-col gap-3 md:grow md:basis-57">
        <Link href={titlePath(seed.itemType, seed.itemId, seed.itemName)} aria-hidden tabIndex={-1} className="max-md:hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={getPosterUrl(seed.imageUrl, "w154")} alt="" loading="lazy" className="aspect-2/3 w-19 rounded-media bg-hover object-cover" />
        </Link>
        <h3 className="font-semibold leading-snug text-ink-0 md:text-xl md:leading-snug">Because you love {seed.itemName}</h3>
        <p className="text-sm text-ink-400 max-md:hidden">
          It&apos;s one of your favourites{seen ? `, and you've seen ${seen.title} too` : ""}.{later && maker ? ` ${later.title}, also by ${maker.name}, is already on your Watch later.` : ""}
        </p>
        {seeds.length > 1 && (
          <button
            type="button"
            onClick={() => setStep((n) => n + 1)}
            className="inline-flex min-h-11 items-center gap-1.5 self-start text-sm text-ink-400 underline-offset-4 hover:text-ink-0 hover:underline max-md:hidden"
          >
            <Shuffle className="size-3.5" aria-hidden />
            Another favourite
          </button>
        )}
      </div>
      <ul className="no-scrollbar -mx-gutter flex snap-x scroll-px-gutter gap-3 overflow-x-auto px-gutter md:mx-0 md:grid md:min-w-0 md:grow-999 md:basis-150 md:grid-cols-3 md:gap-4 md:overflow-visible md:px-0 lg:grid-cols-6">
        {ideas.slice(0, SHOWN).map((i) => (
          <li key={`${i.type}:${i.id}`} className="w-30 shrink-0 snap-start md:w-auto md:min-w-0">
            <PosterTile title={{ itemId: String(i.id), itemType: i.type, itemName: i.title, posterPath: i.posterPath }} year={i.year} reason={i.reason} />
          </li>
        ))}
      </ul>
      {seeds.length > 1 && (
        <button type="button" onClick={() => setStep((n) => n + 1)} className="inline-flex min-h-11 items-center gap-1.5 self-start text-sm text-ink-400 md:hidden">
          <Shuffle className="size-3.5" aria-hidden />
          Another favourite
        </button>
      )}
    </div>
  );
}
