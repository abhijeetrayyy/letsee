import { useMemo } from "react";
import useSWR from "swr";
import { episodesLine } from "@components/profile/v2/profileLogic";
import { refKey, useTitleFacts } from "@components/profile/v2/titleFacts";
import { formatRuntime } from "@/utils/title/logo";
import { supabase } from "@/utils/supabase/client";
import type { DiaryEntry } from "@/utils/viewings";

type Tick = { showId: string; season: number; episode: number; day: string };

/** PostgREST's page; past it the oldest day may be cut short, so that day is left out. */
const MAX = 1000;

function shift(day: string, by: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + by)).toISOString().slice(0, 10);
}

/** The reader's own calendar day for a timestamp, as a stub's day is written. */
function localDay(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

async function fetchTicks(userId: string, shows: string[], from: string, to: string): Promise<Tick[]> {
  const { data } = await supabase
    .from("watched_episodes")
    .select("show_id, season_number, episode_number, watched_at")
    .eq("user_id", userId)
    .in("show_id", shows)
    .gte("watched_at", shift(from, -1))
    .lt("watched_at", shift(to, 2))
    .order("watched_at", { ascending: false })
    .limit(MAX);
  const ticks = (data ?? []).map((r) => ({ showId: String(r.show_id), season: Number(r.season_number), episode: Number(r.episode_number), day: localDay(r.watched_at as string) }));
  if (ticks.length < MAX) return ticks;
  const cut = ticks[ticks.length - 1].day;
  return ticks.filter((t) => t.day > cut);
}

/**
 * The line under a stub's title: a film's length, or the episodes ticked on
 * that day. Both are read in the browser under the viewer's own RLS, once for
 * the stubs on screen; a stub neither read knows anything about has no line.
 */
export function useStubDetails(userId: string, entries: DiaryEntry[] | undefined): (e: DiaryEntry) => string | null {
  const list = useMemo(() => entries ?? [], [entries]);
  const facts = useTitleFacts(list.filter((e) => e.itemType === "movie").map((e) => ({ type: "movie" as const, id: e.itemId })));
  const series = list.filter((e) => e.itemType === "tv");
  const shows = [...new Set(series.map((e) => e.itemId))].sort();
  const days = series.map((e) => e.watchedOn).sort();
  const from = days[0];
  const to = days[days.length - 1];
  const { data: ticks } = useSWR(shows.length ? ["stub-episodes", userId, shows.join(","), from, to] : null, () => fetchTicks(userId, shows, from, to), { revalidateOnFocus: false });
  return (e) =>
    e.itemType === "movie"
      ? formatRuntime(facts?.get(refKey({ type: "movie", id: e.itemId }))?.runtime)
      : episodesLine((ticks ?? []).filter((t) => t.showId === e.itemId && t.day === e.watchedOn));
}
