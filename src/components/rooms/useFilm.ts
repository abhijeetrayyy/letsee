"use client";

import useSWR from "swr";
import type { TitleBrief } from "@/app/api/title-brief/route";
import { runtimeLabel } from "@/lib/rooms/events";
import { getPosterUrl } from "@/utils/imageUrl";

/** A title as a picture and one line: what rooms, Decide and takes lead with. */
export type TitleStill = {
  still: string | null;
  poster: string | null;
  year: string | null;
  /** Minutes: a film's length, or a series' usual episode. */
  runtime: number | null;
  /** The director, or whoever created the series. */
  by: string | null;
};

const read = async (url: string): Promise<TitleStill | null> => {
  const res = await fetch(url);
  if (!res.ok) return null;
  const t = (await res.json()) as TitleBrief;
  return { still: t.backdrop, poster: t.poster, year: t.year, runtime: t.runtime, by: t.by[0]?.name ?? null };
};

/**
 * A title's still and the line under its name (`/api/title-brief`, cached at
 * the CDN for everyone; no region asked, so it is one entry per title). Asked once per title per visit, and only while `on`:
 * a card asks as it nears the screen.
 */
export function useFilm(title: { itemType: string; itemId: string } | null, on = true): TitleStill | null {
  const known = title && /^\d+$/.test(title.itemId);
  const { data } = useSWR(on && known ? `/api/title-brief?type=${title.itemType === "tv" ? "tv" : "movie"}&id=${title.itemId}` : null, read, {
    revalidateOnFocus: false,
    revalidateIfStale: false,
    revalidateOnReconnect: false,
    shouldRetryOnError: false,
  });
  return data ?? null;
}

/** A still's address: 780 wide in a card, 1280 for one hero. */
export function stillUrl(path: string, size: "w780" | "w1280" = "w780"): string {
  return getPosterUrl(path).replace("/w185/", `/${size}/`);
}

/** "2023 · 1h 46m · Celine Song": whatever of it is known. */
export function filmLine(film: TitleStill | null, by = true): string {
  return [film?.year, runtimeLabel(film?.runtime ?? null), by ? film?.by : null].filter(Boolean).join(" · ");
}
