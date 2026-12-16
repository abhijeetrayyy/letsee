/**
 * The year card's reads (utils/yearCard.ts), from the browser under the
 * viewer's own RLS, once, when the card comes into view. No server route, no
 * TMDB: a title's year, length, language and genres come from
 * `title_metadata`, which the app already keeps for every title (readable by
 * anyone).
 *
 * Everyone who may see the card: the year's dates, its viewings logged as
 * watched (without the days of catching up), their facts, and the person's
 * four. The owner also: their Watch later and the passes waiting in it, for
 * "Fill one tonight". A visitor reads none of that.
 */
import { supabase } from "@/utils/supabase/client";
import { catchUpDays } from "@/utils/yearStory";
import { titleKey, type CardViewing, type TitleFacts, type TonightCandidate } from "@/utils/yearCard";
import { fetchStubs, fetchYearDates } from "@/lib/profile/stubBookData";

export type FourTitle = { itemId: string; itemType: "movie" | "tv"; itemName: string; imageUrl: string | null };

export type YearCardData = {
  /** How many dates the year holds at all: none means nothing here is readable. */
  dated: number;
  viewings: CardViewing[];
  facts: Map<string, TitleFacts>;
  four: FourTitle[];
  tonight: TonightCandidate[];
};

/** A year's live viewings are bounded by the rule itself (five a day at most); this caps the read. */
const MAX_LIVE = 600;
/** Ids per `in (…)` filter, so the address stays short. */
const CHUNK = 150;

type FactsRow = { item_id: string; item_type: string; release_year: number | null; runtime_minutes: number | null; original_language: string | null; genres: string[] | null };

async function fetchFacts(ids: string[]): Promise<Map<string, TitleFacts>> {
  const facts = new Map<string, TitleFacts>();
  const unique = [...new Set(ids)];
  const chunks: string[][] = [];
  for (let i = 0; i < unique.length; i += CHUNK) chunks.push(unique.slice(i, i + CHUNK));
  const results = await Promise.all(
    chunks.map((c) => supabase.from("title_metadata").select("item_id, item_type, release_year, runtime_minutes, original_language, genres").in("item_id", c)),
  );
  for (const { data } of results) {
    for (const r of (data ?? []) as FactsRow[]) {
      facts.set(`${r.item_type}:${r.item_id}`, {
        releaseYear: r.release_year ?? null,
        runtime: r.runtime_minutes ?? null,
        language: r.original_language || null,
        genres: Array.isArray(r.genres) ? r.genres.filter((g): g is string => typeof g === "string") : [],
      });
    }
  }
  return facts;
}

type SavedRow = { item_id: string; item_type: string; item_name: string | null; image_url: string | null; genres: string[] | null };

/** Their Watch later, most recently saved first, with who passed each one when someone did. */
async function fetchWatchLater(userId: string): Promise<(Omit<TonightCandidate, "facts"> & { genres: string[] })[]> {
  const [{ data: saved }, { data: passes }] = await Promise.all([
    supabase
      .from("user_media_status")
      .select("item_id, item_type, item_name, image_url, genres")
      .eq("user_id", userId)
      .eq("status", "watchlist")
      .order("saved_at", { ascending: false, nullsFirst: false })
      .limit(150),
    supabase
      .from("title_recommendations")
      .select("item_id, item_type, from_user_id")
      .eq("to_user_id", userId)
      .is("watched_at", null)
      .is("dismissed_at", null)
      .order("created_at", { ascending: false })
      .limit(60),
  ]);
  const passRows = (passes ?? []) as { item_id: string; item_type: string; from_user_id: string }[];
  const fromIds = [...new Set(passRows.map((p) => p.from_user_id))];
  const names = new Map<string, string>();
  if (fromIds.length) {
    const { data: people } = await supabase.from("users").select("id, username").in("id", fromIds).is("deleted_at", null);
    for (const u of (people ?? []) as { id: string; username: string | null }[]) if (u.username) names.set(u.id, u.username);
  }
  const passedBy = new Map<string, string>();
  for (const p of passRows) {
    const who = names.get(p.from_user_id);
    const key = `${p.item_type}:${p.item_id}`;
    if (who && !passedBy.has(key)) passedBy.set(key, who);
  }
  return ((saved ?? []) as SavedRow[])
    .filter((r) => r.item_name)
    .map((r) => {
      const itemType = r.item_type === "tv" ? ("tv" as const) : ("movie" as const);
      const itemId = String(r.item_id);
      return {
        itemId,
        itemType,
        itemName: r.item_name as string,
        imageUrl: r.image_url ?? null,
        passedBy: passedBy.get(`${itemType}:${itemId}`) ?? null,
        genres: Array.isArray(r.genres) ? r.genres : [],
      };
    });
}

export async function fetchYearCard(userId: string, year: number, isOwner: boolean): Promise<YearCardData> {
  const dates = await fetchYearDates(userId, year);
  const caughtUp = catchUpDays(dates);
  const live = dates.filter((d) => !caughtUp.has(d)).length;

  const [entries, fourRes, later] = await Promise.all([
    live > 0 ? fetchStubs(userId, `${year}-01-01`, `${year}-12-31`, [...caughtUp].sort(), Math.min(live + 10, MAX_LIVE)) : Promise.resolve([]),
    supabase.from("user_favorite_display").select("item_id, item_type, item_name, image_url").eq("user_id", userId).order("position", { ascending: true }).limit(4),
    isOwner ? fetchWatchLater(userId) : Promise.resolve([]),
  ]);

  const viewings: CardViewing[] = entries
    .filter((e) => e.itemName)
    .map((e) => ({
      id: e.id,
      itemId: e.itemId,
      itemType: e.itemType,
      itemName: e.itemName,
      imageUrl: e.imageUrl,
      watchedOn: e.watchedOn,
      place: e.place,
      rewatch: e.rewatch,
      people: e.companions.flatMap((c) =>
        c.username && c.userId
          ? [{ key: `u:${c.userId}`, name: c.username }]
          : !c.userId && c.name?.trim()
            ? [{ key: `n:${c.name.trim().toLowerCase()}`, name: c.name.trim() }]
            : [],
      ),
    }));

  const facts = await fetchFacts([...viewings.map((v) => v.itemId), ...later.map((l) => l.itemId)]);

  const tonight: TonightCandidate[] = later.map(({ genres, ...c }) => {
    const known = facts.get(titleKey(c));
    // A title the metadata job hasn't reached yet still has the genres it was saved with.
    return { ...c, facts: known ?? (genres.length ? { releaseYear: null, runtime: null, language: null, genres } : null) };
  });

  const four = ((fourRes.data ?? []) as { item_id: string; item_type: string; item_name: string; image_url: string | null }[]).map((f) => ({
    itemId: String(f.item_id),
    itemType: f.item_type === "tv" ? ("tv" as const) : ("movie" as const),
    itemName: f.item_name,
    imageUrl: f.image_url ?? null,
  }));

  return { dated: dates.length, viewings, facts, four, tonight };
}
