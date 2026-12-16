import useSWR from "swr";
import { supabase } from "@/utils/supabase/client";

/**
 * Finished rounds: one row per person, game and day in `game_results`
 * (migration 130), written and read from the browser under RLS — you write
 * only your own rows, and read your own and those of people you share a room
 * with (`is_my_person`). No route in between.
 *
 * ── Until 130 is applied ───────────────────────────────────────────────────
 * The table doesn't exist in production yet. A read or write that finds it
 * missing marks it so for the rest of the session and every caller carries
 * on without it: you can still play, your score just isn't kept or shown to
 * anyone, and no screen says anything is wrong. Any other failure is treated
 * the same way for that one call.
 */

export type Game = "frame" | "chain" | "who";
export type PlayPerson = { id: string; username: string; avatarUrl: string | null };
export type DayResult = { userId: string; game: Game; score: number };
export type DayResults = {
  /** False when results can't be read (130 not applied, signed out, offline). */
  available: boolean;
  rows: DayResult[];
  people: Map<string, PlayPerson>;
};

const NONE: DayResults = { available: false, rows: [], people: new Map() };
let tableMissing = false;

function isMissingTable(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "42P01" || error.code === "PGRST205" || /game_results.*(does not exist|schema cache)/i.test(error.message ?? "");
}

export async function fetchDayResults(day: string): Promise<DayResults> {
  if (tableMissing) return NONE;
  const { data, error } = await supabase.from("game_results").select("user_id, game, puzzle_date, score").eq("puzzle_date", day).limit(500);
  if (error) {
    if (isMissingTable(error)) tableMissing = true;
    return NONE;
  }
  const rows: DayResult[] = (data ?? []).map((r) => ({ userId: r.user_id as string, game: r.game as Game, score: Number(r.score) }));
  const ids = [...new Set(rows.map((r) => r.userId))];
  const people = new Map<string, PlayPerson>();
  if (ids.length) {
    // A closed account's row is hidden from everyone but its owner (082), so it drops out here.
    const { data: users } = await supabase.from("users").select("id, username, avatar_url").in("id", ids);
    for (const u of users ?? []) if (u.username) people.set(u.id, { id: u.id, username: u.username, avatarUrl: u.avatar_url ?? null });
  }
  return { available: true, rows: rows.filter((r) => people.has(r.userId)), people };
}

/** Keep a finished round. The first result of the day stands; a second device's is ignored. */
export async function saveResult(userId: string, game: Game, day: string, score: number): Promise<boolean> {
  if (tableMissing) return false;
  const { error } = await supabase
    .from("game_results")
    .upsert({ user_id: userId, game, puzzle_date: day, score }, { onConflict: "user_id,game,puzzle_date", ignoreDuplicates: true });
  if (error) {
    if (isMissingTable(error)) tableMissing = true;
    return false;
  }
  return true;
}

/** Today's results for everyone you can see, you included. Signed out, there are none. */
export function useDayResults(day: string | null, me: string | null, enabled = true) {
  const { data, mutate } = useSWR(day && me && enabled ? ["play-results", day, me] : null, ([, d]: [string, string, string]) => fetchDayResults(d), {
    revalidateOnFocus: false,
  });
  const results = data ?? NONE;
  const forGame = (game: Game) => {
    const mine = results.rows.find((r) => r.game === game && r.userId === me) ?? null;
    const theirs = results.rows
      .filter((r) => r.game === game && r.userId !== me)
      .map((r) => ({ person: results.people.get(r.userId)!, score: r.score }))
      .sort((a, b) => a.person.username.localeCompare(b.person.username));
    return { mine, theirs };
  };
  return { available: results.available, loaded: !!data, forGame, refresh: mutate };
}
