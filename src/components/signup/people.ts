/**
 * "People who love what you love" (board FindPeople): people who hearted one
 * of your four — or, before you've chosen four, one of your favourites. Read
 * in the browser under RLS (`favorite_items` shows only the profiles you may
 * see), three or four small queries, never one per person. The reason is a
 * title, never a percentage.
 */
import { supabase } from "@/utils/supabase/client";
import { getBlockedUserIds } from "@/utils/blocks";
import { sharedTitles, whyLine, type Title } from "./mates";

export type Mate = { id: string; username: string; avatarUrl: string | null; why: string; /** The title they share with you: its poster. */ poster: string | null; tagline: string | null; following: boolean };

export async function fetchFourMates(me: string, limit = 6): Promise<Mate[]> {
  const { data: four } = await supabase.from("user_favorite_display").select("item_id, item_type, item_name, image_url").eq("user_id", me).order("position", { ascending: true });
  let titles = (four ?? []) as Title[];
  if (!titles.length) {
    const { data: favs } = await supabase.from("favorite_items").select("item_id, item_type, item_name, image_url").eq("user_id", me).order("created_at", { ascending: false }).limit(12);
    titles = (favs ?? []) as Title[];
  }
  if (!titles.length) return [];
  const { data: rows } = await supabase
    .from("favorite_items")
    .select("user_id, item_id, item_type")
    .in(
      "item_id",
      titles.map((t) => String(t.item_id)),
    )
    .neq("user_id", me)
    .limit(300);
  const shared = sharedTitles(titles, (rows ?? []) as { user_id: string; item_id: string; item_type: string }[], me);
  const ids = [...shared.keys()].slice(0, limit * 2);
  if (!ids.length) return [];
  const [{ data: users }, blocked, { data: follows }] = await Promise.all([
    supabase.from("users").select("id, username, avatar_url, tagline").in("id", ids).is("deleted_at", null),
    getBlockedUserIds(supabase, me),
    supabase.from("user_connections").select("followed_id").eq("follower_id", me).in("followed_id", ids),
  ]);
  const following = new Set((follows ?? []).map((f) => f.followed_id as string));
  const byId = new Map((users ?? []).filter((u) => u.username && !blocked.has(u.id)).map((u) => [u.id as string, u]));
  return ids
    .flatMap((id) => {
      const u = byId.get(id);
      if (!u) return [];
      return [{ id, username: u.username as string, avatarUrl: (u.avatar_url as string | null) ?? null, why: whyLine(shared.get(id)!), poster: shared.get(id)!.image_url ?? null, tagline: ((u.tagline as string | null) ?? "").trim() || null, following: following.has(id) }];
    })
    .slice(0, limit);
}
