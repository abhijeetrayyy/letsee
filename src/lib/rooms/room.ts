/**
 * What a room reads besides `fetchRoom` and the thread, in the browser under
 * the viewer's own RLS: what this one person is asking of you (so it can be
 * answered in the room), and — only when Between you is opened — the films
 * you both made favourites.
 *
 * The requests are two small indexed reads in the same round as the rest of
 * the room. The favourites are read on demand, never on open.
 */
import { supabase } from "@/utils/supabase/client";
import { titleMetaFor } from "@/utils/viewings";
import type { Request, RoomPerson } from "@/lib/db/rooms";

type WasThereRow = {
  viewing_id: number;
  created_at: string;
  viewings: { user_id: string; item_id: string; item_type: string; watched_on: string } | { user_id: string; item_id: string; item_type: string; watched_on: string }[] | null;
};

/** Their follow request, and the viewings they named you on that you haven't answered (last 30 days, as People shows). */
export async function fetchRoomRequests(me: string, person: RoomPerson): Promise<Request[]> {
  const [wasThereRows, followRow] = await Promise.all([
    supabase
      .from("viewing_companions")
      .select("viewing_id, created_at, viewings!viewing_id(user_id, item_id, item_type, watched_on)")
      .eq("companion_user_id", me)
      .is("linked_viewing_id", null)
      .gte("created_at", new Date(Date.now() - 30 * 864e5).toISOString())
      .order("created_at", { ascending: false })
      .limit(10)
      .then(({ data }) => (data ?? []) as WasThereRow[]),
    supabase
      .from("user_follow_requests")
      .select("id, created_at")
      .eq("sender_id", person.id)
      .eq("receiver_id", me)
      .eq("status", "pending")
      .limit(1)
      .then(({ data }) => data?.[0] ?? null),
  ]);

  const theirs = wasThereRows
    .map((r) => ({ ...r, v: Array.isArray(r.viewings) ? r.viewings[0] : r.viewings }))
    .filter((r) => r.v?.user_id === person.id);
  const names = theirs.length ? await titleMetaFor(supabase, person.id, theirs.map((r) => r.v!.item_id)) : new Map<string, { name: string; image: string | null }>();

  const out: Request[] = [];
  if (followRow) out.push({ kind: "follow", id: Number(followRow.id), person, at: followRow.created_at as string });
  for (const r of theirs) {
    const v = r.v!;
    const type = v.item_type === "tv" ? "tv" : "movie";
    out.push({
      kind: "was-there",
      viewingId: r.viewing_id,
      person,
      itemId: v.item_id,
      itemType: type,
      itemName: names.get(`${type}:${v.item_id}`)?.name ?? "",
      watchedOn: v.watched_on,
      at: r.created_at,
    });
  }
  return out;
}

export type FavouriteBoth = { itemId: string; itemType: "movie" | "tv"; itemName: string; imageUrl: string | null };

/** Titles you both made favourites — theirs read under their profile's visibility, so a private profile gives none. */
export async function fetchFavouritesBoth(me: string, other: string): Promise<FavouriteBoth[]> {
  const favs = (id: string) =>
    supabase
      .from("favorite_items")
      .select("item_id, item_type, item_name, image_url, created_at")
      .eq("user_id", id)
      .order("created_at", { ascending: false })
      .limit(400)
      .then(({ data }) => (data ?? []) as { item_id: string; item_type: string; item_name: string | null; image_url: string | null }[]);
  const [mine, theirs] = await Promise.all([favs(me), favs(other)]);
  const theirKeys = new Set(theirs.map((r) => `${r.item_type}:${r.item_id}`));
  return mine
    .filter((r) => r.item_name && theirKeys.has(`${r.item_type}:${r.item_id}`))
    .slice(0, 12)
    .map((r) => ({ itemId: String(r.item_id), itemType: r.item_type === "tv" ? "tv" : "movie", itemName: r.item_name!, imageUrl: r.image_url }));
}

/**
 * Unsend a pass they haven't watched (board RoomNeha): the recorded pass goes
 * with the card, so it leaves their Up next too. The message itself is taken
 * back by the thread (`useThread().unsend`).
 */
export async function unrecordPass(me: string, passId: number): Promise<boolean> {
  if (passId <= 0) return true;
  const { error } = await supabase.from("title_recommendations").delete().eq("id", passId).eq("from_user_id", me).is("watched_at", null);
  return !error;
}
