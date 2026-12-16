/**
 * Who among your people has already seen a title (board PassSheet, "Already
 * seen it"): they're shown with their stars, not offered as someone to pass
 * it to. Two reads in the browser when the pass sheet opens, under RLS —
 * `user_media_status` and `user_ratings` are readable only where the person's
 * profile is visible to you, so a private profile is never "already seen it".
 */
import { supabase } from "@/utils/supabase/client";

/** userId → their stored score (1–10), or null when seen but not rated. */
export type Seen = Map<string, number | null>;

export async function fetchSeenBy(itemId: string, itemType: "movie" | "tv", ids: string[]): Promise<Seen> {
  const seen: Seen = new Map();
  const pool = [...new Set(ids)].slice(0, 60);
  if (!pool.length) return seen;
  const [{ data: marks }, { data: ratings }] = await Promise.all([
    supabase.from("user_media_status").select("user_id").eq("item_id", itemId).eq("item_type", itemType).eq("status", "watched").in("user_id", pool),
    supabase.from("user_ratings").select("user_id, score").eq("item_id", itemId).eq("item_type", itemType).in("user_id", pool),
  ]);
  for (const m of marks ?? []) seen.set(m.user_id as string, null);
  // A rating is a viewing too, even where the status row says otherwise.
  for (const r of ratings ?? []) if (r.score != null) seen.set(r.user_id as string, Number(r.score));
  return seen;
}

/** Your people, split: who could still be passed it, and who's seen it (with stars, rated first). */
export function splitBySeen<P extends { id: string }>(people: P[], seen: Seen): { open: P[]; seen: { person: P; score: number | null }[] } {
  const open: P[] = [];
  const already: { person: P; score: number | null }[] = [];
  for (const p of people) {
    if (seen.has(p.id)) already.push({ person: p, score: seen.get(p.id) ?? null });
    else open.push(p);
  }
  already.sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
  return { open, seen: already };
}

/** The line under "Add a line": where the pass goes. */
export function passNote(people: string[], groups: string[]): string {
  if (!people.length && !groups.length) return "Pick who it's for. Your line goes with it.";
  if (people.length === 1 && !groups.length) return `It lands in your room with ${people[0]}. You'll hear when they watch it.`;
  if (!people.length && groups.length === 1) return `It goes in ${groups[0]}'s talk, as a pick for the group.`;
  if (!groups.length) return "Each of them gets it in your room together. You'll hear when they watch it.";
  return "People get it in your room with them; groups get it in their talk, as a pick.";
}

/** The button: "Pass to neha", "Pass to Sunday film club", "Pass to 3". */
export function passLabel(people: string[], groups: string[]): string {
  const all = [...people, ...groups];
  if (!all.length) return "Pick someone";
  if (all.length === 1) return `Pass to ${all[0]}`;
  if (all.length === 2) return `Pass to both`;
  return `Pass to ${all.length}`;
}
