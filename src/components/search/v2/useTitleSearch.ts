"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import { useSearchIndex } from "@components/header/useSearchIndex";
import { peopleOnTitles } from "@/lib/db/search";
import type { RoomPerson } from "@/lib/db/rooms";
import { buildVocabulary, correctQuery, editDistance } from "@/lib/search/correct";
import { searchMeta, type SearchMeta } from "@/lib/search/meta";
import { rankByName } from "@/lib/search/rank";
import { normalizeQuery, queryIndex } from "@/utils/searchIndex";

export type Title = { itemId: string; itemType: "movie" | "tv"; itemName: string; imageUrl: string | null; year: number | null; meta?: SearchMeta; backdrop?: string | null };
export type TmdbHit = {
  id: number;
  media_type?: string;
  title?: string;
  name?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  profile_path?: string | null;
  known_for_department?: string;
  release_date?: string;
  first_air_date?: string;
  genre_ids?: number[];
  original_language?: string | null;
  vote_average?: number | null;
  vote_count?: number | null;
  overview?: string | null;
  known_for?: { id?: number; media_type?: string; title?: string; name?: string }[];
};
export type TmdbPage = { hits: TmdbHit[]; total: number };

export const titleKey = (t: { itemType: string; itemId: string }) => `${t.itemType}:${t.itemId}`;

const tmdbFetcher = async (url: string): Promise<TmdbPage> => {
  const res = await fetch(url);
  if (!res.ok) return { hits: [], total: 0 };
  const data = await res.json();
  const hits = Array.isArray(data?.results) ? (data.results as TmdbHit[]) : [];
  return { hits, total: Number(data?.total_results) || hits.length };
};

/** TMDB's answer to a query: one request and one cache entry, however many places on the page ask. */
export function useTmdbSearch(q: string | null, type?: "person") {
  return useSWR<TmdbPage>(q && q.length >= 2 ? `/api/search?query=${encodeURIComponent(q)}${type ? `&media_type=${type}` : ""}` : null, tmdbFetcher, { revalidateOnFocus: false });
}

/**
 * Titles for a query — and, when the query is misspelt, for what it was meant
 * to be. `correctQuery` replaces unknown words with the nearest words of real
 * titles in the index; when what was typed finds fewer than three titles and a
 * correction exists, the correction's results are shown ("Showing Past Lives.
 * Search instead for pasts lives"), and when what was typed does fine but
 * isn't a title's own name, the correction is only offered ("Did you mean…?").
 */
export function useTitleSearch({
  q,
  dq,
  yourPeople,
  limit = 20,
  kind,
}: {
  q: string;
  dq: string;
  yourPeople: RoomPerson[];
  limit?: number;
  /** Only films, or only series (Find's scopes). The same request; the rest are set aside. */
  kind?: "movie" | "tv";
}) {
  const index = useSearchIndex(true);
  const vocab = useMemo(() => buildVocabulary((index?.rows ?? []).map((r) => r.n)), [index]);
  const corrected = useMemo(() => (dq.length >= 3 ? correctQuery(dq, vocab) : null), [dq, vocab]);
  /** The query someone asked to see literally, after "Search instead for…". */
  const [literal, setLiteral] = useState<string | null>(null);
  const { data: page, isLoading } = useTmdbSearch(dq);
  const { data: fixedPage } = useTmdbSearch(corrected && literal !== dq ? corrected : null);
  const hits = page?.hits;
  const fixedHits = fixedPage?.hits;
  const isKind = (t: string | undefined) => (kind ? t === kind : t === "movie" || t === "tv");
  const count = (h: TmdbHit[] | undefined) => (h ?? []).filter((x) => isKind(x.media_type)).length;
  const showFixed = !!corrected && literal !== dq && !!hits && count(hits) < 3 && count(fixedHits) > count(hits);
  const shownQuery = showFixed ? corrected! : q;

  const local = useMemo<Title[]>(
    () =>
      queryIndex(index, shownQuery, 30)
        .filter((r) => (kind ? r.t === kind : r.t === "movie" || r.t === "tv"))
        .slice(0, 10)
        .map((r) => ({ itemId: r.k.split(":")[1], itemType: r.t as "movie" | "tv", itemName: r.n, imageUrl: r.p ?? null, year: r.y })),
    [index, shownQuery, kind],
  );

  const titles = useMemo(() => {
    const all: Title[] = ((showFixed ? fixedHits : hits) ?? [])
      .filter((h) => (kind ? h.media_type === kind : h.media_type === "movie" || h.media_type === "tv"))
      .map((h) => ({
        itemId: String(h.id),
        itemType: h.media_type as "movie" | "tv",
        itemName: h.title ?? h.name ?? "",
        imageUrl: h.poster_path ?? null,
        year: Number((h.release_date ?? h.first_air_date ?? "").slice(0, 4)) || null,
        meta: searchMeta(h),
        backdrop: h.backdrop_path ?? null,
      }))
      .filter((t) => t.itemName);
    const byKey = new Map(all.map((t) => [titleKey(t), t]));
    // Your library has no years; TMDB's row for the same title does, so "Dune"
    // from your library isn't left undated beside "Dune · 1984".
    const mine = local.map((t) => {
      const twin = byKey.get(titleKey(t));
      return twin ? { ...t, year: t.year ?? twin.year, imageUrl: t.imageUrl ?? twin.imageUrl, meta: twin.meta, backdrop: twin.backdrop } : t;
    });
    const seen = new Set(mine.map(titleKey));
    return rankByName([...mine, ...all.filter((t) => !seen.has(titleKey(t)))], shownQuery).slice(0, limit);
  }, [local, hits, fixedHits, showFixed, shownQuery, limit, kind]);

  const keys = titles.map(titleKey);
  const { data: seenBy } = useSWR(yourPeople.length && keys.length ? ["seen-by", keys.join(","), yourPeople.length] : null, () => peopleOnTitles(yourPeople, keys), {
    revalidateOnFocus: false,
  });

  // The first title is that name, or a slip of the finger from it: nothing to suggest.
  const exact = titles.length > 0 && editDistance(normalizeQuery(titles[0].itemName), normalizeQuery(q), 2) <= 2;
  return {
    titles,
    seenBy,
    /** Set when the results are for a corrected spelling. */
    shownFor: showFixed ? corrected : null,
    /** Set when a correction is worth offering beside results that stand. */
    suggestion: !showFixed && corrected && literal !== dq && hits && !exact ? corrected : null,
    searchLiterally: () => setLiteral(dq),
    loading: isLoading || dq !== q,
  };
}

export type TitleSearch = ReturnType<typeof useTitleSearch>;
