import { NextRequest } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { getAuthUserId } from "@/utils/apiAuth";
import { jsonError, jsonSuccess } from "@/utils/apiResponse";

import { guard } from "@/lib/limits/guard";
export const dynamic = "force-dynamic";

const MIN_YEAR = 2000;

/**
 * PUT /api/year-review — publish or unpublish one year, and choose its film.
 *
 * The only thing that can make a year public, and it only ever acts on the
 * caller's own row. Publishing here does not touch users.visibility: a
 * followers-only profile stays followers-only, and exactly one year's summary
 * becomes linkable. See 059_year_in_review.sql.
 *
 * `{ film: { itemId, itemType } }` sets the film of the year (128); `{ film:
 * null }` clears it. The film must be one the caller logged that year — a
 * film of the year is something you watched, and the name and poster are
 * copied from the caller's own diary rather than trusted from the request.
 * Either field may come alone; whatever is absent is left as it was.
 */
export async function PUT(req: NextRequest) {
  const limited = await guard("heavy", req);
  if (limited) return limited;
  const userId = await getAuthUserId();
  if (!userId) return jsonError("Not authenticated", 401);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return jsonError("Invalid JSON body", 400);
  }

  const year = Number(body.year);
  if (!Number.isInteger(year) || year < MIN_YEAR || year > new Date().getUTCFullYear() + 1) {
    return jsonError("Invalid year", 400);
  }

  const hasPublic = "isPublic" in body;
  const hasFilm = "film" in body;
  if (!hasPublic && !hasFilm) return jsonError("Nothing to change", 400);
  if (hasPublic && typeof body.isPublic !== "boolean") {
    return jsonError("isPublic must be true or false", 400);
  }

  const supabase = await createClient();
  const row: Record<string, unknown> = { user_id: userId, year, updated_at: new Date().toISOString() };
  if (hasPublic) row.is_public = body.isPublic;

  if (hasFilm) {
    const film = body.film as { itemId?: unknown; itemType?: unknown } | null;
    if (film === null) {
      Object.assign(row, { film_item_id: null, film_item_type: null, film_item_name: null, film_image_url: null });
    } else {
      const itemId = typeof film?.itemId === "string" || typeof film?.itemId === "number" ? String(film.itemId) : "";
      const itemType = film?.itemType === "tv" ? "tv" : film?.itemType === "movie" ? "movie" : null;
      if (!/^\d{1,10}$/.test(itemId) || !itemType) return jsonError("Pick a film from your year", 400);

      const [{ data: viewing }, { data: title }] = await Promise.all([
        supabase
          .from("viewings")
          .select("id")
          .eq("user_id", userId)
          .eq("item_id", itemId)
          .eq("item_type", itemType)
          .gte("watched_on", `${year}-01-01`)
          .lte("watched_on", `${year}-12-31`)
          .limit(1)
          .maybeSingle(),
        supabase
          .from("user_media_status")
          .select("item_name, image_url")
          .eq("user_id", userId)
          .eq("item_id", itemId)
          .eq("item_type", itemType)
          .maybeSingle(),
      ]);
      if (!viewing || !title?.item_name) return jsonError("That isn't in your diary for this year", 400);

      Object.assign(row, {
        film_item_id: itemId,
        film_item_type: itemType,
        film_item_name: title.item_name,
        film_image_url: title.image_url ?? null,
      });
    }
  }

  const { error } = await supabase.from("year_reviews").upsert(row, { onConflict: "user_id,year" });

  if (error) {
    console.error("year-review upsert:", error);
    return jsonError("Couldn't save that", 500);
  }

  return jsonSuccess({ ok: true, year, ...(hasPublic ? { isPublic: body.isPublic } : {}), ...(hasFilm ? { film: row.film_item_id ? { itemId: row.film_item_id, itemType: row.film_item_type, itemName: row.film_item_name, imageUrl: row.film_image_url } : null } : {}) });
}
