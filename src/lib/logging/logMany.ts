/**
 * Log many (board LogSearch): tick several titles, give them one day, and
 * they go in together — one request to `/api/quick-add/bulk`, which marks
 * them watched and, with a day, gives each a viewing on it.
 *
 * Undo puts back exactly what was there: the viewings it made are deleted
 * (under your own RLS, `viewings_self`), and each title's status goes back to
 * what the route said it was before — through the same status call the marks
 * use, so the library and its mirror move together.
 */
import { supabase } from "@/utils/supabase/client";

export type ManyTitle = { itemId: string; itemType: "movie" | "tv"; itemName: string; imageUrl: string | null; genres?: string[] };

export type ManyResult = {
  previous: Record<string, string | null>;
  viewings: { id: number; itemId: string; itemType: "movie" | "tv" }[];
};

export async function logMany(titles: ManyTitle[], day: string | null): Promise<{ result: ManyResult | null; error: string | null }> {
  const res = await fetch("/api/quick-add/bulk", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      entries: titles.map((t) => ({ itemId: t.itemId, itemType: t.itemType, name: t.itemName, imgUrl: t.imageUrl, genres: t.genres ?? [], status: "watched" })),
      ...(day ? { watchedOn: day } : {}),
      previous: true,
    }),
  }).catch(() => null);
  const body = (await res?.json().catch(() => null)) as (Partial<ManyResult> & { error?: string }) | null;
  if (!res?.ok) return { result: null, error: body?.error ?? "That didn't save. Check your connection and try again." };
  return { result: { previous: body?.previous ?? {}, viewings: body?.viewings ?? [] }, error: null };
}

/** The viewings a batch made, gone again. */
export async function deleteViewings(me: string, ids: number[]): Promise<string | null> {
  if (!ids.length) return null;
  const { error } = await supabase.from("viewings").delete().eq("user_id", me).in("id", ids);
  return error ? "Couldn't take them out of your diary." : null;
}
