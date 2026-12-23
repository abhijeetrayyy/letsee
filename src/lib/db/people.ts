/**
 * The reads behind People → Everyone: who you follow and what they've been
 * watching, and who else is here and what you share with them.
 *
 * All in the browser under the viewer's own RLS, a handful of queries for the
 * whole page and never one per person: a person's line, four, favourites and
 * latest film come back inside one read of `users`, each capped per person by
 * the database, so someone who marked five hundred films in a day can't crowd
 * out everybody else.
 *
 * What you share is worked out here, from favourites, as the page opens. The
 * nightly neighbours (`my_taste_neighbours`) only add to it: a page about
 * people can't be empty because a job didn't run.
 */
import { supabase } from "@/utils/supabase/client";
import { getBlockedUserIds } from "@/utils/blocks";
import { getPosterUrl } from "@/utils/imageUrl";
import { fetchMyNeighbours } from "@/lib/db/taste";
import { byMeeting, noSignals, type SharedFilm, type Signals } from "@/lib/people/meet";

export type Film = SharedFilm;

export type Latest = { verb: "Watched" | "Watching" | "Rated" | "Wrote about"; film: Film; at: string };

export type PersonFacts = {
  id: string;
  username: string;
  avatarUrl: string | null;
  /** Their own line, when they've written one. */
  tagline: string | null;
  visibility: string;
  joinedAt: string | null;
  /** The four on their profile, their favourites, and the last things they marked. */
  four: Film[];
  loves: Film[];
  recent: Film[];
  latest: Latest | null;
};

const VERB: Record<string, Latest["verb"]> = { watched: "Watched", started_watching: "Watching", rated: "Rated", reviewed: "Wrote about" };

type FilmRow = { item_id: unknown; item_type: unknown; item_name: unknown; image_url: unknown };

function film(r: FilmRow): Film {
  return {
    itemId: String(r.item_id),
    itemType: r.item_type === "tv" ? "tv" : "movie",
    name: String(r.item_name ?? ""),
    // Older rows hold a TMDB path rather than an address.
    image: r.image_url ? getPosterUrl(String(r.image_url), "w185") : null,
  };
}

const FACTS =
  "id, username, avatar_url, tagline, visibility, created_at, " +
  "user_favorite_display(position, item_id, item_type, item_name, image_url), " +
  "favorite_items(item_id, item_type, item_name, image_url, created_at), " +
  "user_activity(activity_type, item_id, item_type, item_name, image_url, created_at)";

type FactsRow = {
  id: string;
  username: string | null;
  avatar_url: string | null;
  tagline: string | null;
  visibility: string | null;
  created_at: string | null;
  user_favorite_display: FilmRow[] | null;
  favorite_items: FilmRow[] | null;
  user_activity: (FilmRow & { activity_type: string; created_at: string })[] | null;
};

/** Everything a card says about someone, for everyone on screen, in one read. */
export async function fetchFacts(ids: string[]): Promise<Map<string, PersonFacts>> {
  const out = new Map<string, PersonFacts>();
  if (!ids.length) return out;
  const { data, error } = await supabase
    .from("users")
    .select(FACTS)
    .in("id", ids.slice(0, 100))
    .is("deleted_at", null)
    .order("position", { referencedTable: "user_favorite_display", ascending: true })
    .order("created_at", { referencedTable: "favorite_items", ascending: false })
    .limit(6, { referencedTable: "favorite_items" })
    .order("created_at", { referencedTable: "user_activity", ascending: false })
    .limit(6, { referencedTable: "user_activity" });
  if (error) throw error;
  for (const u of (data ?? []) as unknown as FactsRow[]) {
    if (!u.username) continue;
    const acts = u.user_activity ?? [];
    const newest = acts.find((a) => VERB[a.activity_type] && a.item_name);
    out.set(u.id, {
      id: u.id,
      username: u.username,
      avatarUrl: u.avatar_url ?? null,
      tagline: u.tagline?.trim() || null,
      visibility: String(u.visibility ?? "public").toLowerCase(),
      joinedAt: u.created_at,
      four: (u.user_favorite_display ?? []).map(film),
      loves: (u.favorite_items ?? []).map(film),
      recent: acts.map(film),
      latest: newest ? { verb: VERB[newest.activity_type], film: film(newest), at: newest.created_at } : null,
    });
  }
  return out;
}

export type Meet = { id: string; username: string; avatarUrl: string | null; signals: Signals };

/** How many people the page knows about at once; past this, "New on letsee" pages through everyone. */
const EVERYONE = 200;
/** Below this many shared favourites, look at what you've both seen as well. */
const ENOUGH = 6;

/**
 * Everyone you don't follow yet, the ones you share most with first, each with
 * why (lib/people/meet). Nobody you've blocked, or who blocked you.
 */
export async function fetchMeet(me: string, following: string[]): Promise<Meet[]> {
  const mine = new Set(following);
  const [{ data: newest }, { data: favourites }, { data: lately }, { data: theirFollows }, neighbours, blocked] = await Promise.all([
    supabase
      .from("users")
      .select("id, username, avatar_url, created_at")
      .not("username", "is", null)
      .is("deleted_at", null)
      .neq("id", me)
      .order("created_at", { ascending: false })
      .limit(EVERYONE),
    supabase.from("favorite_items").select("item_id, item_type, item_name, image_url").eq("user_id", me).order("created_at", { ascending: false }).limit(200),
    supabase.from("user_activity").select("user_id, created_at").neq("user_id", me).order("created_at", { ascending: false }).limit(300),
    following.length
      ? supabase.from("user_connections").select("follower_id, followed_id").in("follower_id", following.slice(0, 200)).limit(2000)
      : Promise.resolve({ data: [] as { follower_id: string; followed_id: string }[] }),
    fetchMyNeighbours(40).catch(() => []),
    getBlockedUserIds(supabase, me),
  ]);

  const signals = new Map<string, Signals>();
  const of = (id: string) => {
    let s = signals.get(id);
    if (!s) signals.set(id, (s = noSignals()));
    return s;
  };
  const wanted = (id: string) => id !== me && !mine.has(id) && !blocked.has(id);

  const myLoves = new Map((favourites ?? []).map((f) => [`${f.item_type}:${f.item_id}`, film(f)]));
  if (myLoves.size) {
    const { data: theirs } = await supabase
      .from("favorite_items")
      .select("user_id, item_id, item_type")
      .in("item_id", [...new Set([...myLoves.values()].map((f) => f.itemId))])
      .neq("user_id", me)
      .limit(1000);
    const by = new Map<string, Set<string>>();
    for (const r of theirs ?? []) by.set(r.user_id, (by.get(r.user_id) ?? new Set()).add(`${r.item_type}:${r.item_id}`));
    // In the order of yours, so the one named first is the one you added last.
    for (const [id, keys] of by) if (wanted(id)) of(id).loves = [...myLoves].filter(([k, f]) => keys.has(k) && f.name).map(([, f]) => f);
  }

  if ([...signals.values()].filter((s) => s.loves.length).length < ENOUGH) await addSeen(me, wanted, of);
  for (const n of neighbours) {
    if (!wanted(n.userId)) continue;
    const s = of(n.userId);
    for (const t of n.sharedTitles) if (!s.seen.includes(t.name)) s.seen.push(t.name);
  }
  for (const a of lately ?? []) {
    if (!wanted(a.user_id)) continue;
    of(a.user_id).lastAt ??= a.created_at;
  }

  const via = new Map<string, string[]>();
  for (const c of theirFollows ?? []) if (wanted(c.followed_id)) via.set(c.followed_id, [...(via.get(c.followed_id) ?? []), c.follower_id]);

  // Names for whoever isn't among the newest, and for the people who introduce them.
  const known = new Map((newest ?? []).map((u) => [u.id as string, u]));
  const missing = [...new Set([...signals.keys(), ...via.keys(), ...[...via.values()].flat()])].filter((id) => !known.has(id)).slice(0, 200);
  if (missing.length) {
    const { data: more } = await supabase.from("users").select("id, username, avatar_url, created_at").in("id", missing).is("deleted_at", null);
    for (const u of more ?? []) known.set(u.id, u);
  }
  for (const [id, by] of via) of(id).via = by.flatMap((f) => (known.get(f)?.username ? [known.get(f)!.username as string] : []));

  const people: Meet[] = [];
  for (const u of known.values()) {
    if (!u.username || !wanted(u.id)) continue;
    people.push({ id: u.id, username: u.username, avatarUrl: u.avatar_url ?? null, signals: { ...of(u.id), joinedAt: u.created_at } });
  }
  return byMeeting(people);
}

/** What you've both seen, from the last things you marked: only asked for when favourites didn't find enough people. */
async function addSeen(me: string, wanted: (id: string) => boolean, of: (id: string) => Signals): Promise<void> {
  const { data: mine } = await supabase.from("user_media_status").select("item_id, item_type, item_name").eq("user_id", me).eq("status", "watched").order("updated_at", { ascending: false }).limit(150);
  if (!mine?.length) return;
  const names = new Map(mine.map((m) => [`${m.item_type}:${m.item_id}`, String(m.item_name ?? "")]));
  const { data: theirs } = await supabase
    .from("user_media_status")
    .select("user_id, item_id, item_type")
    .in("item_id", [...new Set(mine.map((m) => String(m.item_id)))])
    .eq("status", "watched")
    .neq("user_id", me)
    .limit(1000);
  for (const r of theirs ?? []) {
    const name = names.get(`${r.item_type}:${r.item_id}`);
    if (!name || !wanted(r.user_id)) continue;
    const s = of(r.user_id);
    if (!s.seen.includes(name)) s.seen.push(name);
  }
}
