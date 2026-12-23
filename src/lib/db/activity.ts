/**
 * Everything happening on letsee, as one feed (People → Activity).
 *
 * Four small reads in the browser under RLS, each newest-first and cut off at
 * the same moment, merged here:
 *
 * - `user_activity` — watched, started watching, rated, reviewed (written by
 *   triggers as people mark and log; one row per title for "watched").
 * - `favorite_items` — loved.
 * - `user_lists` — a new public list.
 * - `users` — someone new arrived (only in "Everyone").
 *
 * Yours aren't in it: this is where you see what other people are doing, and
 * your own days are in your diary. Asking for one kind asks the database for
 * that kind, so "Lists" finds the last list however long ago it was made,
 * instead of looking for one among the last forty marks.
 *
 * RLS already hides private profiles from those who may not see them and
 * deleted accounts from everyone; blocked people are dropped here. "People you
 * follow" narrows every read to them. Paging is by time: the next page asks
 * for everything before the oldest thing shown, so nothing repeats.
 */
import { supabase } from "@/utils/supabase/client";
import { getBlockedUserIds } from "@/utils/blocks";
import { getPosterUrl } from "@/utils/imageUrl";

export type ActivityKind = "watched" | "watching" | "rated" | "reviewed" | "loved" | "list" | "joined";

export type ActivityEvent = {
  id: string;
  kind: ActivityKind;
  at: string;
  person: { id: string; username: string; avatarUrl: string | null; visibility: string };
  title?: { itemId: string; itemType: "movie" | "tv"; name: string; imageUrl: string | null };
  /** 1–10. */
  score?: number | null;
  words?: string | null;
  list?: { id: number; name: string };
};

export type ActivityScope = "everyone" | "people";

const PAGE = 60;
const LISTS = 12;
const JOINED = 12;

/** The kinds `user_activity` holds, by its own names. */
const STORED: Partial<Record<ActivityKind, string>> = { watched: "watched", watching: "started_watching", rated: "rated", reviewed: "reviewed" };
const ALL: ActivityKind[] = ["watched", "watching", "rated", "reviewed", "loved", "list", "joined"];

type UserRow = { id: string; username: string | null; avatar_url: string | null; visibility: string | null; profile_show_ratings?: boolean | null; profile_show_public_reviews?: boolean | null; created_at?: string };

export async function fetchActivity({
  me,
  scope,
  before,
  kinds = ALL,
}: {
  me: string | null;
  scope: ActivityScope;
  before?: string | null;
  kinds?: ActivityKind[];
}): Promise<{ events: ActivityEvent[]; next: string | null }> {
  let only: string[] | null = null;
  if (scope === "people") {
    if (!me) return { events: [], next: null };
    const { data } = await supabase.from("user_connections").select("followed_id").eq("follower_id", me);
    only = (data ?? []).map((r) => r.followed_id as string);
    if (!only.length) return { events: [], next: null };
  }
  type Narrow<Q> = { in: (c: string, v: string[]) => Q; lt: (c: string, v: string) => Q; neq: (c: string, v: string) => Q };
  const scoped = <Q extends Narrow<Q>>(q: Q, col = "user_id") => {
    let out = q;
    if (only) out = out.in(col, only);
    else if (me) out = out.neq(col, me);
    if (before) out = out.lt("created_at", before);
    return out;
  };
  const stored = kinds.flatMap((k) => STORED[k] ?? []);
  const none = Promise.resolve({ data: [] as never[] });

  const [acts, loves, lists, joined, blocked] = await Promise.all([
    stored.length
      ? scoped(
          supabase
            .from("user_activity")
            .select("id, user_id, activity_type, item_id, item_type, item_name, image_url, score, review_text, created_at")
            .in("activity_type", stored)
            .order("created_at", { ascending: false })
            .limit(PAGE),
        )
      : none,
    kinds.includes("loved")
      ? scoped(supabase.from("favorite_items").select("id, user_id, item_id, item_type, item_name, image_url, created_at").order("created_at", { ascending: false }).limit(PAGE))
      : none,
    kinds.includes("list")
      ? scoped(supabase.from("user_lists").select("id, user_id, name, created_at").eq("visibility", "public").order("created_at", { ascending: false }).limit(LISTS))
      : none,
    kinds.includes("joined") && scope === "everyone"
      ? scoped(
          supabase
            .from("users")
            .select("id, username, avatar_url, visibility, created_at")
            .not("username", "is", null)
            .is("deleted_at", null)
            .order("created_at", { ascending: false })
            .limit(JOINED),
          "id",
        )
      : none,
    getBlockedUserIds(supabase, me),
  ]);

  const ids = new Set<string>();
  for (const r of [...(acts.data ?? []), ...(loves.data ?? []), ...(lists.data ?? [])]) ids.add(r.user_id as string);
  const { data: people } = ids.size
    ? await supabase.from("users").select("id, username, avatar_url, visibility, profile_show_ratings, profile_show_public_reviews").in("id", [...ids]).is("deleted_at", null)
    : { data: [] as UserRow[] };
  const who = new Map<string, ActivityEvent["person"]>();
  // What someone keeps off their profile is kept off this page too.
  const noRatings = new Set(((people ?? []) as UserRow[]).filter((u) => u.profile_show_ratings === false).map((u) => u.id));
  const noTakes = new Set(((people ?? []) as UserRow[]).filter((u) => u.profile_show_public_reviews === false).map((u) => u.id));
  for (const u of [...((people ?? []) as UserRow[]), ...((joined.data ?? []) as UserRow[])]) {
    if (u.username && !blocked.has(u.id)) who.set(u.id, { id: u.id, username: u.username, avatarUrl: u.avatar_url ?? null, visibility: String(u.visibility ?? "public").toLowerCase() });
  }

  const title = (r: { item_id: unknown; item_type: unknown; item_name: unknown; image_url: unknown }) => ({
    itemId: String(r.item_id),
    itemType: (r.item_type === "tv" ? "tv" : "movie") as "movie" | "tv",
    name: String(r.item_name ?? ""),
    imageUrl: r.image_url ? getPosterUrl(String(r.image_url), "w185") : null,
  });

  const events: ActivityEvent[] = [];
  for (const r of acts.data ?? []) {
    const person = who.get(r.user_id as string);
    if (!person) continue;
    const kind: ActivityKind | null =
      r.activity_type === "watched" ? "watched" : r.activity_type === "started_watching" ? "watching" : r.activity_type === "rated" ? "rated" : r.activity_type === "reviewed" ? "reviewed" : null;
    if (!kind || (kind === "rated" && noRatings.has(person.id)) || (kind === "reviewed" && noTakes.has(person.id))) continue;
    events.push({
      id: `a${r.id}`,
      kind,
      at: r.created_at as string,
      person,
      title: title(r),
      score: noRatings.has(person.id) ? null : ((r.score as number | null) ?? null),
      words: noTakes.has(person.id) ? null : ((r.review_text as string | null) ?? null),
    });
  }
  for (const r of loves.data ?? []) {
    const person = who.get(r.user_id as string);
    if (person) events.push({ id: `f${r.id}`, kind: "loved", at: r.created_at as string, person, title: title(r) });
  }
  for (const r of lists.data ?? []) {
    const person = who.get(r.user_id as string);
    if (person) events.push({ id: `l${r.id}`, kind: "list", at: r.created_at as string, person, list: { id: Number(r.id), name: String(r.name ?? "A list") } });
  }
  for (const u of joined.data ?? []) {
    const person = who.get(u.id);
    if (person) events.push({ id: `j${u.id}`, kind: "joined", at: u.created_at as string, person });
  }

  events.sort((a, b) => b.at.localeCompare(a.at));
  // The page ends where the thinnest full source ended, so the next page
  // starts there and nothing between is skipped: every source that came back
  // full may have more, the short ones (lists, arrivals) included.
  const ends = (
    [
      [acts.data, PAGE],
      [loves.data, PAGE],
      [lists.data, LISTS],
      [joined.data, JOINED],
    ] as [{ created_at: unknown }[] | null, number][]
  )
    .filter(([d, limit]) => (d?.length ?? 0) >= limit)
    .map(([d]) => String(d!.at(-1)!.created_at));
  const cut = ends.length ? ends.sort().at(-1)! : null;
  return { events: cut ? events.filter((e) => e.at >= cut) : events, next: cut };
}
