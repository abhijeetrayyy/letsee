/**
 * Your groups as rows among your rooms (boards People, PeoplePhone): who's in
 * each, and the last thing that happened — a vote that's open, or the last
 * thing said in its talk. Read in the browser under your own RLS, three small
 * reads for all of them together, never one per group.
 *
 * There is no record of what you've read in a group, so a row here never
 * claims there's something new.
 */
import { supabase } from "@/utils/supabase/client";
import { getBlockedUserIds } from "@/utils/blocks";
import { fetchMyClubs } from "@/lib/db/social";
import { closesLine } from "@/lib/rooms/clubVoteRules";

export type GroupRoom = {
  id: number;
  slug: string;
  name: string;
  members: { userId: string; username: string; avatarUrl: string | null }[];
  lastAt: string;
  last: string;
};

type MemberRow = { club_id: number; user_id: string; users: { username: string | null; avatar_url: string | null } | { username: string | null; avatar_url: string | null }[] | null };

export async function fetchGroupRooms(me: string): Promise<GroupRoom[]> {
  const clubs = await fetchMyClubs(me);
  if (!clubs.length) return [];
  const ids = clubs.map((c) => c.id);
  const [members, said, votes, blocked] = await Promise.all([
    supabase
      .from("club_members")
      .select("club_id, user_id, users!inner(username, avatar_url)")
      .in("club_id", ids)
      .eq("status", "active")
      .order("joined_at", { ascending: true })
      .limit(400)
      .then(({ data }) => (data ?? []) as unknown as MemberRow[]),
    supabase
      .from("comments")
      .select("item_id, user_id, body, season, episode, created_at")
      .eq("item_type", "club")
      .in("item_id", ids.map(String))
      .order("created_at", { ascending: false })
      .limit(60)
      .then(({ data }) => data ?? []),
    // The vote's table is the group's own (131); without it there's simply no vote to name.
    supabase
      .from("club_votes")
      .select("club_id, closes_at, created_at")
      .in("club_id", ids)
      .gt("closes_at", new Date().toISOString())
      .then(({ data }) => data ?? []),
    getBlockedUserIds(supabase, me),
  ]);

  return clubs
    .map((c): GroupRoom => {
      const people = members
        .filter((m) => Number(m.club_id) === c.id)
        .flatMap((m) => {
          const u = Array.isArray(m.users) ? m.users[0] : m.users;
          return u?.username ? [{ userId: m.user_id, username: u.username, avatarUrl: u.avatar_url }] : [];
        });
      const vote = votes.find((v) => Number(v.club_id) === c.id);
      const line = said.find((s) => Number(s.item_id) === c.id && !blocked.has(s.user_id));
      const who = line ? (line.user_id === me ? "You" : people.find((p) => p.userId === line.user_id)?.username ?? null) : null;
      // Talk about an episode stays closed until you get there: only that something was said.
      const words = line ? (line.season && line.episode ? "a note on an episode" : `“${String(line.body).replace(/\s+/g, " ").trim()}”`) : null;
      return {
        id: c.id,
        slug: c.slug,
        name: c.name,
        // Everyone else first: the face of a group is the people you're in it with.
        members: [...people.filter((p) => p.userId !== me), ...people.filter((p) => p.userId === me)],
        lastAt: [vote?.created_at as string | undefined, line?.created_at as string | undefined, c.created_at].filter((d): d is string => !!d).sort().at(-1)!,
        last: vote ? `${closesLine(String(vote.closes_at))}` : words ? `${who ? `${who}: ` : ""}${words}` : "Nothing said here yet",
      };
    })
    .sort((a, b) => b.lastAt.localeCompare(a.lastAt));
}
