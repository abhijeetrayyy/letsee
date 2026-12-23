/**
 * Everyone on letsee, a page at a time (People → New on letsee): read in the
 * browser under the viewer's own RLS. Nobody you've blocked or who blocked
 * you, and nobody whose account is closed: every read of `users` filters
 * `deleted_at`, and the row is hidden from everyone else besides (082).
 *
 * What a person shares with you, and what's on their card, is lib/db/people.
 */
import { supabase } from "@/utils/supabase/client";
import { getBlockedUserIds } from "@/utils/blocks";
import { joinedLine } from "@/lib/people/meet";

export type Candidate = {
  id: string;
  username: string;
  avatarUrl: string | null;
  /** "Joined this week". */
  reason: string | null;
};

/**
 * Everyone on letsee, newest first, a page at a time. People you follow are in it too: it's everyone, and
 * their row says so. Someone who joined this week is easy to say hello to.
 */
export async function everyoneNewest(me: string, from: number, size = 20): Promise<{ people: Candidate[]; more: boolean }> {
  const [{ data: users }, blocked] = await Promise.all([
    supabase
      .from("users")
      .select("id, username, avatar_url, created_at")
      .not("username", "is", null)
      .is("deleted_at", null)
      .neq("id", me)
      .order("created_at", { ascending: false })
      .order("id")
      // One past the page, to know whether there's another.
      .range(from, from + size),
    getBlockedUserIds(supabase, me),
  ]);
  const rows = users ?? [];
  return {
    people: rows
      .slice(0, size)
      .filter((u) => !blocked.has(u.id))
      .map((u) => ({ id: u.id, username: u.username as string, avatarUrl: u.avatar_url ?? null, reason: joinedLine(u.created_at as string | null) })),
    more: rows.length > size,
  };
}
