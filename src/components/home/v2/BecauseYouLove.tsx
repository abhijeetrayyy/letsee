"use client";

import { useContext, useMemo, useState } from "react";
import useSWR from "swr";
import { Shuffle } from "lucide-react";
import TitleCard from "@components/ds/TitleCard";
import UserPrefrenceContext from "@/app/contextAPI/userPrefrence";
import { useToday } from "@/hooks/useToday";
import { fetchFavourites } from "@/lib/db/favourites";
import { swrFetcher } from "@/utils/swrFetcher";
import { getPosterUrl } from "@/utils/imageUrl";
import type { BecauseItem } from "@/utils/title/because";

import Rail from "@components/ds/Rail";
/**
 * "Because you love Serendipity" (Home board, Something new to watch): what TMDB recommends from one of
 * your favourites, minus anything already in your library.
 *
 * Favourites are the strongest thing anyone tells letsee about their taste
 * (the owner: "you know about any person by their favourites"), and nothing
 * used them to find the next film. One favourite a day, chosen by the date so
 * Home doesn't reshuffle on every visit; "Another" moves to the next. The
 * favourites read is the profile's own cache entry, and the recommendations
 * come from /api/because, cached at the edge per title.
 */
const MIN = 4;

export default function BecauseYouLove({ me }: { me: string }) {
  const { data: favourites } = useSWR(["favourites", me, me], () => fetchFavourites(me), { revalidateOnFocus: false });
  const { getStatus } = useContext(UserPrefrenceContext);
  const today = useToday();
  const [step, setStep] = useState(0);

  const seeds = useMemo(() => (favourites ?? []).filter((f) => f.imageUrl && f.itemName), [favourites]);
  // The reader's date, after mount: the same favourite all day, a new one tomorrow.
  const day = today ? Math.floor(Date.UTC(today.y, today.m - 1, today.d) / 86_400_000) : null;
  const seed = day != null && seeds.length ? seeds[(day + step) % seeds.length] : null;

  const { data } = useSWR<{ items: BecauseItem[] }>(seed ? `/api/because?type=${seed.itemType}&id=${seed.itemId}` : null, swrFetcher, {
    revalidateOnFocus: false,
  });
  const items = (data?.items ?? []).filter((i) => !getStatus(String(i.id), i.type)).slice(0, 12);

  if (!seed || !data || items.length < MIN) return null;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="text-lg font-semibold text-ink-0">
          Because you love <em className="font-display text-xl italic">{seed.itemName}</em>
        </h3>
        {seeds.length > 1 && (
          <button
            type="button"
            onClick={() => setStep((n) => n + 1)}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 text-sm text-ink-400 underline decoration-line-input underline-offset-4 hover:text-ink-0"
          >
            <Shuffle className="size-3.5" aria-hidden />
            Another
          </button>
        )}
      </div>
      <p className="-mt-1 mb-3 text-sm text-ink-500">It&apos;s one of your favourites. These are what TMDB recommends after it, minus what you&apos;ve already marked.</p>
      <Rail>
        <ul className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-4 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-6 lg:overflow-visible lg:px-0">
          {items.slice(0, 6).map((i) => (
            <li key={`${i.type}:${i.id}`} className="w-32 shrink-0 snap-start sm:w-40 lg:w-auto lg:min-w-0">
              <TitleCard id={String(i.id)} title={i.title} mediaType={i.type} imageUrl={getPosterUrl(i.posterPath, "w342")} year={i.year} />
            </li>
          ))}
        </ul>
      </Rail>
    </div>
  );
}
