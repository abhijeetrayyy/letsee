import { NextRequest } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { getAuthUserId } from "@/utils/apiAuth";
import { jsonError, jsonSuccess } from "@/utils/apiResponse";
import { normaliseDate } from "@/utils/viewings";

import { guard } from "@/lib/limits/guard";
const VALID_STATUSES = ["watchlist", "watching", "watched"] as const;
type QuickStatus = (typeof VALID_STATUSES)[number];

type Entry = {
  itemId: string | number;
  itemType?: string;
  name?: string;
  imgUrl?: string | null;
  genres?: string[];
  status?: string;
  favorite?: boolean;
  /** Undo a pick that was already written in an earlier batch. */
  remove?: boolean;
};

const MAX_ENTRIES = 200;

/**
 * POST /api/quick-add/bulk  { entries: [...], watchedOn?: "yyyy-mm-dd", previous?: true }
 *
 * Writes a whole batch of picks in one round trip. Ticking forty titles
 * should cost one request, not forty — the single-item endpoint made a fast
 * grid feel slow and hammered the database.
 *
 * Log many (the Log it sheet, board LogSearch) sends `watchedOn`: every title
 * marked watched also gets one dated viewing on that day, so it lands in the
 * diary and the stub book. Without it, nothing is dated — a back catalogue
 * marked in one sitting stays out of the diary, as before.
 *
 * Asked (`previous: true`, or with a day), the answer says what each title
 * was before and which viewings were made, so the sheet's Undo can put back
 * exactly what was there.
 */
export async function POST(req: NextRequest) {
  const limited = await guard("write", req);
  if (limited) return limited;
  const userId = await getAuthUserId();
  if (!userId) return jsonError("Not authenticated", 401);

  let body: { entries?: Entry[]; watchedOn?: unknown; previous?: unknown };
  try {
    body = await req.json();
  } catch {
    return jsonError("Invalid JSON body", 400);
  }

  const entries = Array.isArray(body.entries) ? body.entries : [];
  if (entries.length === 0) return jsonError("entries is required", 400);
  if (entries.length > MAX_ENTRIES) {
    return jsonError(`At most ${MAX_ENTRIES} entries per request`, 400);
  }

  const watchedOn = body.watchedOn == null ? null : normaliseDate(body.watchedOn);
  if (body.watchedOn != null && !watchedOn) return jsonError("watchedOn must be a date (yyyy-mm-dd) that is not in the future", 400);

  const supabase = await createClient();
  const now = new Date().toISOString();

  /**
   * What each title was before this batch, for Undo — and, when logging, a
   * series someone is part-way through keeps its status: logging a viewing of
   * it does not claim they finished it (the rule `/api/viewings` keeps).
   */
  const ids = [...new Set(entries.filter((e) => !e.remove && e.itemId != null).map((e) => String(e.itemId)))];
  const previous: Record<string, string | null> = {};
  // Read only when someone will use it: a log with a day, or a caller offering Undo.
  if (ids.length && (watchedOn || body.previous === true)) {
    const { data: before } = await supabase
      .from("user_media_status")
      .select("item_id, item_type, status")
      .eq("user_id", userId)
      .in("item_id", ids);
    for (const e of entries) {
      if (e.remove || e.itemId == null) continue;
      previous[`${e.itemType === "tv" ? "tv" : "movie"}:${e.itemId}`] = null;
    }
    for (const r of before ?? []) {
      const k = `${r.item_type}:${r.item_id}`;
      if (k in previous) previous[k] = r.status as string;
    }
  }
  /** Titles to give a dated viewing: every one marked watched, when a day was sent. */
  const toLog: { itemId: string; itemType: "movie" | "tv" }[] = [];

  const statusRows: Record<string, unknown>[] = [];
  const watchedRows: Record<string, unknown>[] = [];
  const favoriteRows: Record<string, unknown>[] = [];
  /** Ids to remove, per type: a film and a series can share an id. */
  const removals = new Map<"movie" | "tv", string[]>();

  for (const e of entries) {
    const itemId = e.itemId != null ? String(e.itemId) : null;
    if (!itemId) continue;

    // Un-ticking a poster after its batch already went out has to undo the
    // write, or the grid would show it unpicked while the row stayed saved.
    if (e.remove) {
      const t = e.itemType === "tv" ? "tv" : "movie";
      removals.set(t, [...(removals.get(t) ?? []), itemId]);
      continue;
    }
    const itemType = e.itemType === "tv" ? "tv" : "movie";
    const itemName = typeof e.name === "string" ? e.name : "";
    const imageUrl = typeof e.imgUrl === "string" && e.imgUrl.trim() ? e.imgUrl.trim() : null;
    const genres = Array.isArray(e.genres) ? e.genres : [];

    if (e.favorite) {
      favoriteRows.push({
        user_id: userId, item_id: itemId, item_type: itemType,
        item_name: itemName, image_url: imageUrl, genres,
      });
    }

    const status = VALID_STATUSES.includes(e.status as QuickStatus)
      ? (e.status as QuickStatus)
      : null;
    if (!status) continue;

    if (watchedOn && status === "watched") {
      toLog.push({ itemId, itemType });
      const was = previous[`${itemType}:${itemId}`];
      if (itemType === "tv" && (was === "watching" || was === "on_hold")) continue;
    }

    statusRows.push({
      user_id: userId, item_id: itemId, item_type: itemType, item_name: itemName,
      ...(imageUrl ? { image_url: imageUrl } : {}),
      // Saved for later now: Up next orders its lanes by when a title went on.
      ...(status === "watchlist" ? { saved_at: now } : {}),
      genres, status, updated_at: now,
    });

    // Mirror to watched_items, which is what the profile grid and diary read.
    if (status === "watched") {
      watchedRows.push({
        user_id: userId, item_id: itemId, item_type: itemType, item_name: itemName,
        ...(imageUrl ? { image_url: imageUrl } : {}),
        genres, is_watched: true,
      });
    }
  }

  // Quick-add only ever created these rows, so removing them here is safe.
  // Quick-add is a film-and-series grid, so each delete names its type: ids
  // crossed with types (in ids, in types) also took the film's twin series.
  await Promise.all(
    [...removals].flatMap(([t, ids]) => [
      supabase.from("user_media_status").delete().eq("user_id", userId).eq("item_type", t).in("item_id", ids),
      supabase.from("favorite_items").delete().eq("user_id", userId).eq("item_type", t).in("item_id", ids),
      supabase.from("watched_items").delete().eq("user_id", userId).eq("item_type", t).in("item_id", ids),
    ]),
  );

  if (statusRows.length > 0) {
    const { error } = await supabase
      .from("user_media_status")
      .upsert(statusRows, { onConflict: "user_id,item_id,item_type" });
    if (error) {
      console.error("quick-add status:", error);
      return jsonError(error.message, 500);
    }
  }

  if (watchedRows.length > 0) {
    const { error } = await supabase
      .from("watched_items")
      .upsert(watchedRows, { onConflict: "user_id,item_id,item_type" });
    if (error) console.error("quick-add watched_items mirror:", error);
    // No dated viewing unless a day was chosen (below): a back catalogue —
    // films seen over years, marked in one sitting — dated today filled the
    // diary, and everyone's "On letsee lately", with a month of films
    // "watched today". Seen is enough; the date is for what you log as it
    // happens, or the one day Log many was given.
  }

  if (favoriteRows.length > 0) {
    const { error } = await supabase
      .from("favorite_items")
      .upsert(favoriteRows, { onConflict: "user_id,item_id,item_type" });
    if (error) console.error("quick-add favorites:", error);
  }

  /**
   * The dated viewings, after the status rows: 095's projection writes
   * `watched_items.watched_at` from a viewing, so the row has to be there
   * first. A rewatch is decided here from whether the title already had a
   * viewing, as `recordViewing` decides it — never by the client.
   */
  const viewings: { id: number; itemId: string; itemType: "movie" | "tv" }[] = [];
  if (watchedOn && toLog.length) {
    const { data: earlier, error: countError } = await supabase
      .from("viewings")
      .select("item_id, item_type")
      .eq("user_id", userId)
      .in("item_id", [...new Set(toLog.map((t) => t.itemId))]);
    if (countError) {
      console.error("quick-add viewings read:", countError);
      return jsonError("Marked, but couldn't add them to your diary.", 500);
    }
    const had = new Set((earlier ?? []).map((r) => `${r.item_type}:${r.item_id}`));
    const { data: made, error } = await supabase
      .from("viewings")
      .insert(
        toLog.map((t) => ({
          user_id: userId,
          item_id: t.itemId,
          item_type: t.itemType,
          watched_on: watchedOn,
          rewatch: had.has(`${t.itemType}:${t.itemId}`),
          place: "home",
        })),
      )
      .select("id, item_id, item_type");
    if (error) {
      console.error("quick-add viewings:", error);
      return jsonError("Marked, but couldn't add them to your diary.", 500);
    }
    for (const v of made ?? []) viewings.push({ id: Number(v.id), itemId: String(v.item_id), itemType: v.item_type === "tv" ? "tv" : "movie" });
  }

  // Counters are maintained by 069/078's statement triggers on
  // user_media_status, favorite_items and watched_episodes — the write above
  // already recounted inside its own transaction. An explicit recount here is a
  // second cross-region round trip for a number that is already correct.

  return jsonSuccess({
    ok: true,
    saved: statusRows.length,
    favorites: favoriteRows.length,
    previous,
    viewings,
  });
}
