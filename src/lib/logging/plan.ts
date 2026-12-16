/**
 * A save's plan (migration 097, board MarkSheet): what it's saved for —
 * tonight, this weekend, someday — and who it's for watching with.
 *
 * Read and written in the browser under `user_media_status_self`, and only
 * the plan columns, on a row that is still a save: going through
 * `/api/user-media-status` would re-assert the status (which clears a
 * favourite as a side effect) and would record the "with" person as someone
 * who recommended it.
 */
import { supabase } from "@/utils/supabase/client";
import type { SaveFor } from "@/lib/people/lanes";

export type Plan = { saveFor: SaveFor; saveForDate: string | null; withUserId: string | null; withName: string | null };

/** The three the mark sheet offers; "tonight" is today's date, so it lapses to someday tomorrow (lib/db/upNext `setPlan`). */
export type PlanWhen = "tonight" | "weekend" | "someday";

export function planWhen(plan: Pick<Plan, "saveFor" | "saveForDate"> | null, today: string): PlanWhen | null {
  if (!plan?.saveFor) return null;
  if (plan.saveFor === "tonight") return "tonight";
  // A particular day: tonight if it's today, someday once it's gone by; a day still ahead is none of the three.
  if (plan.saveFor === "date") return plan.saveForDate === today ? "tonight" : plan.saveForDate && plan.saveForDate < today ? "someday" : null;
  return plan.saveFor === "weekend" ? "weekend" : "someday";
}

export function planColumns(when: PlanWhen, today: string): { save_for: string; save_for_date: string | null } {
  if (when === "tonight") return { save_for: "date", save_for_date: today };
  return { save_for: when, save_for_date: null };
}

export async function fetchPlan(me: string, item: { itemId: string; itemType: "movie" | "tv" }): Promise<Plan | null> {
  const { data } = await supabase
    .from("user_media_status")
    .select("save_for, save_for_date, save_with_user_id, save_with_name")
    .eq("user_id", me)
    .eq("item_id", item.itemId)
    .eq("item_type", item.itemType)
    .eq("status", "watchlist")
    .maybeSingle();
  if (!data) return null;
  return {
    saveFor: (data.save_for as SaveFor) ?? null,
    saveForDate: (data.save_for_date as string | null) ?? null,
    withUserId: (data.save_with_user_id as string | null) ?? null,
    withName: data.save_with_user_id ? null : ((data.save_with_name as string | null) ?? null),
  };
}

/** Write some of the plan. Nothing matched means it's no longer a save. */
export async function writePlan(
  me: string,
  item: { itemId: string; itemType: "movie" | "tv" },
  columns: { save_for?: string | null; save_for_date?: string | null; save_with_user_id?: string | null; save_with_name?: string | null },
): Promise<string | null> {
  const { data, error } = await supabase
    .from("user_media_status")
    .update(columns)
    .eq("user_id", me)
    .eq("item_id", item.itemId)
    .eq("item_type", item.itemType)
    .eq("status", "watchlist")
    .select("item_id");
  if (error) return "Couldn't save that. Try again.";
  return data?.length ? null : "That's no longer on your Watch later.";
}

/** The thanks to whoever passed it, in your words: it arrives in your room as you. */
export function thanksText(itemName: string, when: PlanWhen | null): string {
  const forWhen = when === "tonight" ? " for tonight" : when === "weekend" ? " for the weekend" : "";
  return `Saved ${itemName}${forWhen}. Thank you.`;
}
