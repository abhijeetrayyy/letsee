/**
 * What you wrote on a save (097): the note, when it's for and who it's with.
 *
 * It's yours alone. The columns sit on `user_media_status`, a row anyone who
 * may see your profile can read, so nobody's session may select them, yours
 * included (134). They're read through `my_save_plans()` (133), which answers
 * only for whoever is asking. Writing them is a plain UPDATE under your own
 * RLS, never part of an upsert (utils/mediaStatus.ts says why).
 */
import { supabase } from "@/utils/supabase/client";

export type SavePlanRow = {
  item_id: string;
  item_type: string;
  status: string;
  save_note: string | null;
  save_for: string | null;
  save_for_date: string | null;
  save_with_user_id: string | null;
  save_with_name: string | null;
};

const keyOf = (r: { item_id: string; item_type: string }) => `${r.item_type === "tv" ? "tv" : "movie"}:${r.item_id}`;

/** One title's row, written on or not; null when you've never marked it. */
export async function fetchSavePlan(itemId: string, itemType: "movie" | "tv"): Promise<SavePlanRow | null> {
  const { data } = await supabase.rpc("my_save_plans", { p_item_id: itemId, p_item_type: itemType });
  return ((data ?? []) as SavePlanRow[])[0] ?? null;
}

/** Everything you've written on, keyed `movie:603`. */
export async function fetchSavePlans(): Promise<Map<string, SavePlanRow>> {
  const { data, error } = await supabase.rpc("my_save_plans");
  if (error) throw error;
  return new Map(((data ?? []) as SavePlanRow[]).map((r) => [keyOf(r), r]));
}

export const savePlanKey = keyOf;
