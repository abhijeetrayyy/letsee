import { supabase } from "@/utils/supabase/client";
import { getBlockedUserIds } from "@/utils/blocks";
import { fetchMyClubs } from "@/lib/db/social";
import { titleMetaFor } from "@/utils/viewings";
import type { PlayPerson } from "@/lib/play/results";
import { pickRound, type WhoRoom, type WhoTake } from "@/lib/play/round";

/**
 * Who said it? (board WhoSaidIt): a take from someone in your group room,
 * four faces from the group, guess who wrote it.
 *
 * Only takes the whole group can already read: public ones (`is_public`,
 * which is `visibility = 'shelf'`, under `takes_public_read`). Never a private
 * note, and never an "us" take — those are readable only by who was there,
 * and the rest of the group wasn't. Your own takes are left out; you'd know.
 *
 * Every read is the viewer's own, under RLS: the groups you're in, who else
 * is in them, and their public takes. The film's name comes from the
 * author's library, which their privacy setting may hide; a take whose film
 * can't be named is still a take.
 */

export type { WhoRoom, WhoTake } from "@/lib/play/round";
export type WhoRound = WhoTake & { author: PlayPerson; faces: PlayPerson[]; film: string | null; image: string | null };

const MIN_TAKES = 3;

/** Groups you're in that have enough to play with: two or more others, three or more public takes between them. */
export async function findWhoRooms(me: string): Promise<WhoRoom[]> {
  const clubs = (await fetchMyClubs(me)).slice(0, 10);
  if (!clubs.length) return [];
  const { data: memberRows } = await supabase
    .from("club_members")
    .select("club_id, user_id")
    .in(
      "club_id",
      clubs.map((c) => c.id),
    )
    .eq("status", "active")
    .limit(500);
  const others = [...new Set((memberRows ?? []).map((m) => m.user_id as string).filter((id) => id !== me))];
  if (!others.length) return [];

  const [{ data: takeRows }, { data: users }, blocked] = await Promise.all([
    supabase
      .from("takes")
      .select("user_id, item_id, item_type, body, updated_at")
      .in("user_id", others)
      // Said in every query that reads takes for someone else (lib/db/takes.ts): it is what keeps a diary note private.
      .eq("is_public", true)
      .eq("scope", "title")
      .not("body", "is", null)
      .order("updated_at", { ascending: false })
      .limit(200),
    supabase.from("users").select("id, username, avatar_url").in("id", others),
    getBlockedUserIds(supabase, me),
  ]);

  const people = new Map<string, PlayPerson>();
  for (const u of users ?? []) if (u.username && !blocked.has(u.id)) people.set(u.id, { id: u.id, username: u.username, avatarUrl: u.avatar_url ?? null });
  const takes: WhoTake[] = (takeRows ?? [])
    .filter((t) => people.has(t.user_id) && typeof t.body === "string" && t.body.trim().length >= 12 && t.body.trim().length <= 320)
    .map((t) => ({ authorId: t.user_id as string, itemId: String(t.item_id), itemType: t.item_type === "tv" ? "tv" : "movie", body: (t.body as string).trim() }));

  const rooms: WhoRoom[] = [];
  for (const club of clubs) {
    const ids = new Set((memberRows ?? []).filter((m) => m.club_id === club.id).map((m) => m.user_id as string));
    const members = [...ids].map((id) => people.get(id)).filter((p): p is PlayPerson => !!p);
    const theirs = takes.filter((t) => ids.has(t.authorId));
    if (members.length >= 2 && theirs.length >= MIN_TAKES) rooms.push({ club: { id: club.id, slug: club.slug, name: club.name }, members, takes: theirs });
  }
  return rooms.sort((a, b) => b.takes.length - a.takes.length);
}

/** The round with each film's name and poster, read from each author's library. */
export async function loadRound(room: WhoRoom, day: string, me: string): Promise<WhoRound[]> {
  const round = pickRound(room, day, me);
  const authors = [...new Set(round.map((r) => r.authorId))];
  const meta = new Map<string, { name: string; image: string | null }>();
  await Promise.all(
    authors.map(async (author) => {
      const found = await titleMetaFor(
        supabase,
        author,
        round.filter((r) => r.authorId === author).map((r) => r.itemId),
      ).catch(() => new Map<string, { name: string; image: string | null }>());
      for (const [key, value] of found) meta.set(`${author}:${key}`, value);
    }),
  );
  return round.map((r) => {
    const m = meta.get(`${r.authorId}:${r.itemType}:${r.itemId}`);
    return { ...r, film: m?.name ?? null, image: m?.image ?? null };
  });
}
