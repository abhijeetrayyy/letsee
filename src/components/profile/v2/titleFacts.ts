import useSWR from "swr";
import { formatRuntime } from "@/utils/title/logo";
import { supabase } from "@/utils/supabase/client";

/**
 * A title's year and length, for the lines under a poster ("Film · 2018",
 * "Film · 1h 46m"). Read in the browser from `title_metadata`, which the app
 * already keeps for every title and anyone may read — no route, no TMDB. A
 * title it hasn't reached yet simply has no line.
 */
export type Facts = { year: number | null; runtime: number | null };
export type TitleRef = { type: "movie" | "tv"; id: string };

export const refKey = (r: TitleRef) => `${r.type}:${r.id}`;

/** Ids per `in (…)` filter, so the address stays short. */
const CHUNK = 150;

async function fetchFacts(ids: string[]): Promise<Map<string, Facts>> {
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += CHUNK) chunks.push(ids.slice(i, i + CHUNK));
  const results = await Promise.all(chunks.map((c) => supabase.from("title_metadata").select("item_id, item_type, release_year, runtime_minutes").in("item_id", c)));
  const out = new Map<string, Facts>();
  for (const { data } of results) {
    for (const r of data ?? []) out.set(`${r.item_type}:${r.item_id}`, { year: (r.release_year as number | null) ?? null, runtime: (r.runtime_minutes as number | null) || null });
  }
  return out;
}

export function useTitleFacts(refs: TitleRef[]): Map<string, Facts> | undefined {
  const ids = [...new Set(refs.map((r) => String(r.id)))].sort();
  const { data } = useSWR(ids.length ? ["title-facts", ids.join(",")] : null, () => fetchFacts(ids), { revalidateOnFocus: false, keepPreviousData: true });
  return data;
}

/** "Film · 2018", "Series · 2019"; just the kind until the year is known. */
export function yearLine(r: TitleRef, facts: Map<string, Facts> | undefined): string {
  const year = facts?.get(refKey(r))?.year;
  return [r.type === "tv" ? "Series" : "Film", year].filter(Boolean).join(" · ");
}

/** "Film · 1h 46m". A series has no one length, so it says its year. */
export function lengthLine(r: TitleRef, facts: Map<string, Facts> | undefined): string {
  if (r.type === "tv") return yearLine(r, facts);
  return ["Film", formatRuntime(facts?.get(refKey(r))?.runtime)].filter(Boolean).join(" · ");
}
