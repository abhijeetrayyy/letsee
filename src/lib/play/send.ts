import { supabase } from "@/utils/supabase/client";

/**
 * A result sent into a room: a plain message with a link, written in the
 * browser under the rooms' own policies, and only when someone presses the
 * button. Each returns the new row's id so the toast can offer Undo.
 *
 * ── Why a plain message, for now ───────────────────────────────────────────
 * A one-to-one room is `messages` (sender, recipient). Its `message_type` is
 * a Postgres enum that holds only 'text' and 'cardmix'; a `game_result` value
 * is phase 5's, with the room event that renders it. Until then a result is
 * an ordinary 'text' message, which every room already shows.
 *
 * A group room's talk is `comments` with `item_type = 'club'` — it has no
 * type or metadata column at all — so a Who said it? round is posted there
 * as one plain line too.
 */

export async function sendToPerson(me: string, otherId: string, text: string): Promise<string | null> {
  const { data, error } = await supabase
    .from("messages")
    .insert({ sender_id: me, recipient_id: otherId, content: text, message_type: "text" })
    .select("id")
    .single();
  return error || !data ? null : String(data.id);
}

export async function unsendToPerson(id: string): Promise<void> {
  await supabase.from("messages").delete().eq("id", id);
}

export async function postToGroup(me: string, clubId: number, text: string): Promise<number | null> {
  const { data, error } = await supabase
    .from("comments")
    .insert({ user_id: me, item_id: String(clubId), item_type: "club", body: text, parent_id: null })
    .select("id")
    .single();
  return error || !data ? null : Number(data.id);
}

export async function unpostToGroup(id: number): Promise<void> {
  await supabase.from("comments").delete().eq("id", id);
}

/** An absolute link for a message, from wherever the app is running. */
export const linkTo = (path: string) => (typeof window === "undefined" ? path : `${window.location.origin}${path}`);
