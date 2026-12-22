"use client";

import { useContext, useMemo } from "react";
import useSWR from "swr";
import UserPrefrenceContext from "@/app/contextAPI/userPrefrence";
import { useCountry } from "@/app/contextAPI/countryContext";
import { swrFetcher } from "@/utils/swrFetcher";
import type { InCinemasResponse } from "@/app/api/in-cinemas/route";
import type { OnAirResponse, OnAirShow } from "@/app/api/on-air/route";
import type { ShowNext } from "@/app/api/show-next/route";
import type { TitleBrief } from "@/app/api/title-brief/route";

/**
 * What Find's browse and Home's "Something new to watch" share: what's in
 * cinemas in your country, and which of the series you follow are back this
 * week. Both come from routes cached at the edge for everyone (one entry per
 * region; one for the whole world), crossed in the browser with your own
 * marks — so the same answer serves every page that shows it.
 */

/** "India", from "IN" — the reader's own words for their country. */
export function regionName(region: string): string {
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(region) ?? region;
  } catch {
    return region;
  }
}

/** Where it reads as a place in a sentence: "in India", "in the United States". */
export function inRegion(region: string): string {
  const name = regionName(region);
  return /^(United|Netherlands|Philippines|Bahamas|Maldives|Dominican Republic|Czech Republic)/.test(name) ? `the ${name}` : name;
}

/** The country Where to Watch uses: your choice, else your account's, else US. */
export function useRegion(): string {
  const { country } = useCountry();
  const r = (country || "US").toUpperCase();
  return /^[A-Z]{2}$/.test(r) ? r : "US";
}

/**
 * A title's landscape still, its length and the service it's on where you
 * are (`/api/title-brief`): one CDN entry per title and country, kept by the
 * browser for half a day. `undefined` while it loads, `null` when it can't be
 * had. With a `season`, that season's episode names and lengths too.
 */
export function useTitleBrief(title: { itemType: "movie" | "tv"; itemId: string | number } | null, season?: number | null): TitleBrief | null | undefined {
  const region = useRegion();
  const { data, error } = useSWR<TitleBrief>(
    title ? `/api/title-brief?type=${title.itemType}&id=${title.itemId}&region=${region}${season ? `&season=${season}` : ""}` : null,
    swrFetcher,
    { revalidateOnFocus: false, revalidateIfStale: false },
  );
  return data ?? (error ? null : undefined);
}

/** A TMDB backdrop at the size a card (780) or a full band (1280) needs. */
export function stillUrl(path: string, size: "w300" | "w780" | "w1280" = "w780"): string {
  return `https://image.tmdb.org/t/p/${size}${path}`;
}

/** What's showing where you are: the country Where to Watch uses (your choice, else your account's, else US). */
export function useInCinemas() {
  const r = useRegion();
  const { data, error } = useSWR<InCinemasResponse>(`/api/in-cinemas?region=${r}`, swrFetcher, { revalidateOnFocus: false });
  return { region: r, films: data?.films ?? null, failed: !!error };
}

export type BackShow = OnAirShow & { status: string };

const FOLLOWING = new Set(["watching", "watched", "on_hold", "watchlist"]);

/** Series on the air this week that you follow: watching, seen, on hold or saved. Dropped ones stay dropped. */
export function useBackThisWeek(max = 6): { shows: BackShow[] | null } {
  const { userPrefrence } = useContext(UserPrefrenceContext);
  const followed = useMemo(() => {
    const m = new Map<string, string>();
    for (const [k, status] of Object.entries(userPrefrence.statuses)) {
      if (k.startsWith("tv:") && FOLLOWING.has(status)) m.set(k.slice(3), status);
    }
    return m;
  }, [userPrefrence.statuses]);
  const { data } = useSWR<OnAirResponse>(followed.size ? "/api/on-air" : null, swrFetcher, { revalidateOnFocus: false });
  if (!followed.size) return { shows: [] };
  if (!data) return { shows: null };
  // Watching first, then on hold, then seen, then saved: the nearer it is to you, the higher.
  const order = ["watching", "on_hold", "watched", "watchlist"];
  const shows = data.shows
    .filter((s) => followed.has(String(s.id)))
    .map((s) => ({ ...s, status: followed.get(String(s.id))! }))
    .sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status))
    .slice(0, max);
  return { shows };
}

/** Why a returning series is yours, in words that are true of you. */
export function backReason(status: string): string {
  if (status === "watching") return "You're watching it.";
  if (status === "on_hold") return "You put it on hold. A new episode is a good time to pick it back up.";
  if (status === "watched") return "You've seen it, and there's more now.";
  return "It's on your Watch later.";
}

/** One show's next episode and when — `/api/show-next`, edge-cached per show. */
export function useShowNext(id: number | string) {
  const { data } = useSWR<ShowNext>(`/api/show-next?id=${id}`, swrFetcher, { revalidateOnFocus: false });
  return data ?? null;
}

/** "Season 2 · episode 4 · Thu 17 Dec", or "Season 2 starts Thu 17 Dec". */
export function nextAirLabel(next: ShowNext["next"]): string | null {
  if (!next) return null;
  const [y, m, d] = next.airDate.split("-").map(Number);
  const when = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });
  return next.e === 1 ? `Season ${next.s} starts ${when}` : `Season ${next.s} · episode ${next.e} · ${when}`;
}

/** The most-watched series with an episode this week, for a reader who follows none of them yet. */
export function useOnAir(on: boolean): OnAirShow[] | null {
  const { data } = useSWR<OnAirResponse>(on ? "/api/on-air" : null, swrFetcher, { revalidateOnFocus: false });
  return data?.shows ?? null;
}
