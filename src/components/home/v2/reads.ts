/**
 * Home's own small reads, all in the browser under the viewer's own RLS.
 *
 * Two belong to the top of the page, each one request at most and only at
 * its hour.
 *
 * Evening: which of your saves are on the Watch later of someone close
 * (`user_media_status_select_profile_visible` returns rows only for profiles
 * you may see, so a private friend contributes nothing). Morning: a Tonight
 * session decided last night (`watch_sessions_participant_read` returns only
 * sessions you were in), with who else was in it.
 */
import { supabase } from "@/utils/supabase/client";
import type { RoomPerson } from "@/lib/db/rooms";
import type { DecidedSession, OverlapRow } from "./picks";

export async function fetchTonightOverlap(people: string[], items: string[]): Promise<OverlapRow[]> {
  if (!people.length || !items.length) return [];
  const [{ data, error }, { data: withMe, error: withError }] = await Promise.all([
    supabase
      .from("user_media_status")
      .select("user_id, item_id, item_type")
      .eq("status", "watchlist")
      .in("user_id", people)
      .in("item_id", items)
      .limit(300),
    // Who a save is with is its owner's to know, and yours when it's you (133).
    supabase.rpc("saves_with_me", { p_people: people, p_items: items }),
  ]);
  if (error || withError) throw error ?? withError;
  type Row = { user_id: string; item_id: string; item_type: string };
  const key = (r: Row) => `${r.user_id}:${r.item_type}:${r.item_id}`;
  const mine = new Set(((withMe ?? []) as Row[]).map(key));
  return ((data ?? []) as Row[]).map((r) => ({ ...r, with_you: mine.has(key(r)) }));
}

type SessionRow = {
  decided_item_id: string | null;
  decided_item_type: string | null;
  watch_session_participants: { user_id: string; users: { id: string; username: string | null; avatar_url: string | null } | { id: string; username: string | null; avatar_url: string | null }[] | null }[] | null;
};

export async function fetchDecidedLastNight(me: string, window: { start: Date; end: Date }): Promise<DecidedSession | null> {
  const { data, error } = await supabase
    .from("watch_sessions")
    .select("decided_item_id, decided_item_type, watch_session_participants(user_id, users(id, username, avatar_url))")
    .not("decided_at", "is", null)
    .gte("decided_at", window.start.toISOString())
    .lt("decided_at", window.end.toISOString())
    .order("decided_at", { ascending: false })
    .limit(1);
  if (error) throw error;
  const row = (data?.[0] ?? null) as SessionRow | null;
  if (!row?.decided_item_id) return null;
  const people: RoomPerson[] = [];
  for (const p of row.watch_session_participants ?? []) {
    const u = Array.isArray(p.users) ? p.users[0] : p.users;
    if (p.user_id !== me && u?.username) people.push({ id: u.id, username: u.username, avatarUrl: u.avatar_url });
  }
  return { itemId: row.decided_item_id, itemType: row.decided_item_type === "tv" ? "tv" : "movie", people };
}

/* ── What a title is, in two numbers ─────────────────────────────────────── */

export type TitleFacts = { year: number | null; runtime: number | null };

/**
 * Year and length for a set of titles, keyed `type:id`, from the cache the
 * app already keeps for every title anyone has marked (`title_metadata`,
 * readable by everyone). One read for the whole Watch later shelf and for
 * "Something shorter?"; a title it hasn't reached yet simply has none.
 */
export async function fetchTitleFacts(ids: string[]): Promise<Map<string, TitleFacts>> {
  const out = new Map<string, TitleFacts>();
  if (!ids.length) return out;
  const { data, error } = await supabase.from("title_metadata").select("item_id, item_type, release_year, runtime_minutes").in("item_id", ids).limit(1000);
  if (error) throw error;
  for (const r of data ?? []) out.set(`${r.item_type}:${r.item_id}`, { year: r.release_year ?? null, runtime: r.runtime_minutes || null });
  return out;
}

/* ── Your people and one title ───────────────────────────────────────────── */

export type OnTitle = { userId: string; favourite: boolean; score: number | null };

/**
 * Which of your people have seen the film on Home's hero, and what they made
 * of it: a favourite, their stars (left out for anyone who doesn't show
 * their ratings), or just that they've seen it.
 */
export async function fetchPeopleOnTitle(people: string[], itemType: "movie" | "tv", itemId: string): Promise<OnTitle[]> {
  if (!people.length) return [];
  const [seen, loved, rated] = await Promise.all([
    supabase.from("user_media_status").select("user_id").eq("item_id", itemId).eq("item_type", itemType).eq("status", "watched").in("user_id", people).limit(60),
    supabase.from("favorite_items").select("user_id").eq("item_id", itemId).eq("item_type", itemType).in("user_id", people).limit(60),
    supabase
      .from("takes")
      .select("user_id, score, users!inner(profile_show_ratings)")
      .eq("item_id", itemId)
      .eq("item_type", itemType)
      .eq("scope", "title")
      .eq("is_public", true)
      .not("score", "is", null)
      .in("user_id", people)
      .limit(60),
  ]);
  const favourites = new Set((loved.data ?? []).map((r) => r.user_id as string));
  const scores = new Map<string, number>();
  for (const r of (rated.data ?? []) as unknown as RatedRow[]) if (showsRatings(r.users) && r.score) scores.set(r.user_id, r.score);
  const ids = new Set([...(seen.data ?? []).map((r) => r.user_id as string), ...favourites, ...scores.keys()]);
  // Closest first, the order they came in; the ones with something to say before the rest.
  return people
    .filter((id) => ids.has(id))
    .map((id) => ({ userId: id, favourite: favourites.has(id), score: scores.get(id) ?? null }))
    .sort((a, b) => Number(!!b.score || b.favourite) - Number(!!a.score || a.favourite));
}

type Shows = { profile_show_ratings: boolean | null } | { profile_show_ratings: boolean | null }[] | null;
type RatedRow = { user_id: string; score: number | null; users: Shows };

function showsRatings(users: Shows): boolean {
  const u = Array.isArray(users) ? users[0] : users;
  return !!u && u.profile_show_ratings !== false;
}

/* ── The week's stubs ────────────────────────────────────────────────────── */

export type WeekDetail = { place: "home" | "cinema" | "other" | null; words: string | null; score: number | null };

/**
 * What the week's stubs say beyond the title: where it was watched and what
 * they wrote about it where others can read it. Keyed `user:type:id`. Two
 * reads, for the few stubs on screen.
 */
export async function fetchWeekDetails(stubs: { userId: string; itemType: string; itemId: string }[]): Promise<Map<string, WeekDetail>> {
  const out = new Map<string, WeekDetail>();
  if (!stubs.length) return out;
  const wanted = new Set(stubs.map((s) => `${s.userId}:${s.itemType}:${s.itemId}`));
  const users = [...new Set(stubs.map((s) => s.userId))];
  const items = [...new Set(stubs.map((s) => s.itemId))];
  const [{ data: viewings }, { data: takes }] = await Promise.all([
    supabase.from("viewings").select("user_id, item_id, item_type, place, watched_on").in("user_id", users).in("item_id", items).order("watched_on", { ascending: false }).limit(200),
    supabase
      .from("takes")
      .select("user_id, item_id, item_type, body, score, users!inner(profile_show_ratings)")
      .in("user_id", users)
      .in("item_id", items)
      .eq("scope", "title")
      .eq("is_public", true)
      .limit(200),
  ]);
  const at = (key: string) => {
    const d = out.get(key) ?? { place: null, words: null, score: null };
    out.set(key, d);
    return d;
  };
  for (const v of viewings ?? []) {
    const key = `${v.user_id}:${v.item_type}:${v.item_id}`;
    // Newest first: the viewing the stub is about.
    if (wanted.has(key) && !out.has(key)) at(key).place = v.place === "cinema" || v.place === "home" || v.place === "other" ? v.place : null;
  }
  for (const t of (takes ?? []) as unknown as (RatedRow & { item_id: string; item_type: string; body: string | null })[]) {
    const key = `${t.user_id}:${t.item_type}:${t.item_id}`;
    if (!wanted.has(key)) continue;
    const d = at(key);
    d.words = t.body?.replace(/\s+/g, " ").trim() || null;
    d.score = showsRatings(t.users) ? t.score : null;
  }
  return out;
}
