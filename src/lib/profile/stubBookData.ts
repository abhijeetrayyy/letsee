/**
 * The stub book's reads, from the browser under the viewer's own RLS
 * (`viewings_select_profile_visible`): exactly who may read the profile's
 * diary fold may read these, and nobody else. No server route.
 *
 * A year is read in two steps so a year of 600 viewings never arrives at
 * once: first one date per viewing (a few bytes each), which is enough to lay
 * out the months and find the days of catching up (lib/profile/stubBook.ts);
 * then the stubs of the months on screen, without those days, and the
 * brought-in rows a run at a time when someone looks.
 */
import { supabase } from "@/utils/supabase/client";
import { fetchDiary } from "@/lib/db/viewings";

const PAGE = 1000;
/** A year of five thousand viewings is a bulk import; the plan stops there. */
const MAX_PAGES = 5;

/** One `watched_on` per viewing in the year, newest first. Throws on a failed read. */
export async function fetchYearDates(userId: string, year: number): Promise<string[]> {
  const out: string[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const { data, error } = await supabase
      .from("viewings")
      .select("watched_on")
      .eq("user_id", userId)
      .gte("watched_on", `${year}-01-01`)
      .lte("watched_on", `${year}-12-31`)
      .order("watched_on", { ascending: false })
      .order("id", { ascending: false })
      .range(page * PAGE, page * PAGE + PAGE - 1);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as { watched_on: string }[];
    out.push(...rows.map((r) => r.watched_on));
    if (rows.length < PAGE) break;
  }
  return out;
}

/** Is there anything logged before this year? One row, not a count. */
export async function hasEarlierYear(userId: string, year: number): Promise<boolean> {
  const { data } = await supabase.from("viewings").select("id").eq("user_id", userId).lt("watched_on", `${year}-01-01`).limit(1);
  return (data ?? []).length > 0;
}

/** Stubs between two days, newest first, leaving out the days of catching up. */
export function fetchStubs(userId: string, from: string, to: string, exceptDays: string[], limit: number) {
  return fetchDiary(userId, { from, to, exceptDays, limit: Math.max(1, Math.min(limit, 1000)) });
}
