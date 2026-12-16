/**
 * The two reads the top of Home may make, each one request at most, in the
 * browser under the viewer's own RLS — and each only at its hour.
 *
 * Evening: which of your saves are on the Watch later of someone close
 * (`user_media_status_select_profile_visible` returns rows only for profiles
 * you may see, so a private friend contributes nothing). Morning: a Tonight
 * session decided last night (`watch_sessions_participant_read` returns only
 * sessions you were in), with who else was in it.
 */
import { supabase } from "@/utils/supabase/client";
import type { RoomPerson } from "@/lib/db/rooms";
import type { DecidedSession, OverlapRow } from "./picks";

export async function fetchTonightOverlap(people: string[], items: string[]): Promise<OverlapRow[]> {
  if (!people.length || !items.length) return [];
  const { data, error } = await supabase
    .from("user_media_status")
    .select("user_id, item_id, item_type, save_with_user_id")
    .eq("status", "watchlist")
    .in("user_id", people)
    .in("item_id", items)
    .limit(300);
  if (error) throw error;
  return (data ?? []) as OverlapRow[];
}

type SessionRow = {
  decided_item_id: string | null;
  decided_item_type: string | null;
  watch_session_participants: { user_id: string; users: { id: string; username: string | null; avatar_url: string | null } | { id: string; username: string | null; avatar_url: string | null }[] | null }[] | null;
};

export async function fetchDecidedLastNight(me: string, window: { start: Date; end: Date }): Promise<DecidedSession | null> {
  const { data, error } = await supabase
    .from("watch_sessions")
    .select("decided_item_id, decided_item_type, watch_session_participants(user_id, users(id, username, avatar_url))")
    .not("decided_at", "is", null)
    .gte("decided_at", window.start.toISOString())
    .lt("decided_at", window.end.toISOString())
    .order("decided_at", { ascending: false })
    .limit(1);
  if (error) throw error;
  const row = (data?.[0] ?? null) as SessionRow | null;
  if (!row?.decided_item_id) return null;
  const people: RoomPerson[] = [];
  for (const p of row.watch_session_participants ?? []) {
    const u = Array.isArray(p.users) ? p.users[0] : p.users;
    if (p.user_id !== me && u?.username) people.push({ id: u.id, username: u.username, avatarUrl: u.avatar_url });
  }
  return { itemId: row.decided_item_id, itemType: row.decided_item_type === "tv" ? "tv" : "movie", people };
}
