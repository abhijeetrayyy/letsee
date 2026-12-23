/**
 * What your people watched lately, for Home (docs/design/RETHINK.md §3d) and a
 * group's room: their logs and marks this week, and what they are part-way
 * through.
 *
 * Both ways of saying "seen it" count. A dated log is a row in `viewings`; a
 * tap on Watched makes no viewing, only a "watched" row in `user_activity`,
 * and most people only ever tap. Reading viewings alone left them out of Home
 * for good (lib/people/home.mergeWeek puts the two together).
 *
 * Only things people logged themselves — no "online", no "last seen". Read in
 * the browser; the policies on all three tables return rows only for profiles
 * the viewer may see and diaries that are open, so a private friend simply
 * contributes nothing.
 */
import { mergeWeek } from "@/lib/people/home";
import { supabase } from "@/utils/supabase/client";

export type PersonViewing = {
  userId: string;
  itemId: string;
  itemType: "movie" | "tv";
  itemName: string;
  imageUrl: string | null;
  watchedOn: string;
  at: string;
};

export type PersonWatching = {
  userId: string;
  itemId: string;
  itemType: "movie" | "tv";
  itemName: string;
  imageUrl: string | null;
  at: string;
};

function isoDay(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** How many of the last things they watched to keep for a week with nothing in it. */
const EARLIER = 30;

export async function fetchPeopleActivity(ids: string[], days = 7): Promise<{ viewings: PersonViewing[]; /** The last things they watched, however long ago. */ earlier: PersonViewing[]; watching: PersonWatching[] }> {
  if (!ids.length) return { viewings: [], earlier: [], watching: [] };
  const since = new Date();
  since.setDate(since.getDate() - days);

  const [viewingRows, markRows, watchingRows] = await Promise.all([
    supabase
      .from("viewings")
      .select("user_id, item_id, item_type, watched_on, created_at")
      .in("user_id", ids)
      .gte("watched_on", isoDay(since))
      .order("watched_on", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(200)
      .then(({ data }) => data ?? []),
    supabase
      .from("user_activity")
      .select("user_id, item_id, item_type, item_name, image_url, created_at")
      .in("user_id", ids)
      .eq("activity_type", "watched")
      .order("created_at", { ascending: false })
      .limit(200)
      .then(({ data }) => data ?? []),
    supabase
      .from("user_media_status")
      .select("user_id, item_id, item_type, item_name, image_url, updated_at")
      .in("user_id", ids)
      .eq("status", "watching")
      .gte("updated_at", new Date(Date.now() - 14 * 864e5).toISOString())
      .order("updated_at", { ascending: false })
      .limit(60)
      .then(({ data }) => data ?? []),
  ]);

  // Names and posters live on each person's library row for the title.
  const itemIds = [...new Set(viewingRows.map((v) => v.item_id))];
  const meta = new Map<string, { name: string; image: string | null }>();
  if (itemIds.length) {
    const { data } = await supabase
      .from("user_media_status")
      .select("user_id, item_id, item_type, item_name, image_url")
      .in("user_id", ids)
      .in("item_id", itemIds)
      .limit(1000);
    for (const m of data ?? []) {
      if (m.item_name) meta.set(`${m.user_id}:${m.item_type}:${m.item_id}`, { name: m.item_name, image: m.image_url });
    }
  }

  const logged: PersonViewing[] = viewingRows
    .map((v) => {
      const type: "movie" | "tv" = v.item_type === "tv" ? "tv" : "movie";
      const m = meta.get(`${v.user_id}:${type}:${v.item_id}`);
      return m
        ? { userId: v.user_id, itemId: v.item_id, itemType: type, itemName: m.name, imageUrl: m.image, watchedOn: v.watched_on, at: v.created_at }
        : null;
    })
    .filter((v): v is PersonViewing => !!v);

  const marked: PersonViewing[] = markRows
    .filter((m) => m.item_name)
    .map((m) => ({
      userId: m.user_id,
      itemId: String(m.item_id),
      itemType: m.item_type === "tv" ? "tv" : "movie",
      itemName: m.item_name as string,
      imageUrl: m.image_url,
      watchedOn: isoDay(new Date(m.created_at)),
      at: m.created_at,
    }));

  const watching: PersonWatching[] = watchingRows
    .filter((w) => w.item_name)
    .map((w) => ({
      userId: w.user_id,
      itemId: w.item_id,
      itemType: w.item_type === "tv" ? "tv" : "movie",
      itemName: w.item_name,
      imageUrl: w.image_url,
      at: w.updated_at,
    }));

  const sinceDay = isoDay(since);
  return {
    viewings: mergeWeek(
      logged,
      marked.filter((m) => m.watchedOn >= sinceDay),
    ),
    // Two a day each, so a quiet stretch shows several people, not one person's evening.
    earlier: mergeWeek([], marked, 2).slice(0, EARLIER),
    watching,
  };
}
