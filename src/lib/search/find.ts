/**
 * Find's reads in the browser, under the viewer's own RLS: lists that have a
 * person's films on them. `user_list_items_select` already decides which
 * lists a viewer may see (theirs, public, or followers-only from someone they
 * follow), so a private list never surfaces here. Two small queries.
 */
import { supabase } from "@/utils/supabase/client";

export type ListWith = {
  id: number;
  name: string;
  owner: string | null;
  /** Up to three posters, in list order. */
  posters: (string | null)[];
  /** Which of the given titles it has, by name, most known first. */
  has: string[];
};

export async function listsWithTitles(titles: { id: number; type: "movie" | "tv"; title: string }[], limit = 3): Promise<ListWith[]> {
  if (!titles.length) return [];
  const wanted = new Map(titles.map((t, i) => [`${t.type}:${t.id}`, { title: t.title, rank: i }]));
  const { data: hits } = await supabase
    .from("user_list_items")
    .select("list_id, item_id, item_type")
    .in("item_id", [...new Set(titles.map((t) => String(t.id)))])
    .limit(400);
  const byList = new Map<number, { title: string; rank: number }[]>();
  for (const h of hits ?? []) {
    const w = wanted.get(`${h.item_type === "tv" ? "tv" : "movie"}:${h.item_id}`);
    if (!w) continue;
    const list = byList.get(h.list_id) ?? [];
    if (!list.some((x) => x.title === w.title)) list.push(w);
    byList.set(h.list_id, list);
  }
  // The lists with the most of their films first; then the films people know best.
  const ids = [...byList.entries()]
    .sort((a, b) => b[1].length - a[1].length || Math.min(...a[1].map((x) => x.rank)) - Math.min(...b[1].map((x) => x.rank)))
    .slice(0, limit * 3)
    .map(([id]) => id);
  if (!ids.length) return [];

  const [{ data: lists }, { data: items }] = await Promise.all([
    supabase.from("user_lists").select("id, name, user_id, users!user_lists_user_id_fkey(username)").in("id", ids),
    supabase.from("user_list_items").select("list_id, image_url, position").in("list_id", ids).order("position", { ascending: true }).limit(ids.length * 12),
  ]);
  const posters = new Map<number, (string | null)[]>();
  for (const it of items ?? []) {
    const p = posters.get(it.list_id) ?? [];
    if (p.length < 3) p.push(it.image_url);
    posters.set(it.list_id, p);
  }
  type Row = { id: number; name: string; users: { username: string | null } | { username: string | null }[] | null };
  const shown = new Map(((lists ?? []) as Row[]).map((l) => [l.id, l]));
  return ids
    .map((id) => shown.get(id))
    .filter((l): l is Row => !!l)
    .slice(0, limit)
    .map((l) => {
      const owner = Array.isArray(l.users) ? l.users[0]?.username : l.users?.username;
      return {
        id: l.id,
        name: l.name,
        owner: owner ?? null,
        posters: posters.get(l.id) ?? [],
        has: (byList.get(l.id) ?? []).sort((a, b) => a.rank - b.rank).map((x) => x.title),
      };
    });
}
