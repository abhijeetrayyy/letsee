import useSWR from "swr";
import { fetchConversations } from "@/lib/db/social";
import type { PlayPerson } from "@/lib/play/results";

/**
 * The people you have a room with, most recent first: who "Tell priya" and
 * "Nudge sam" can reach. A one-to-one room is its messages, so these are the
 * people you've talked to (lib/db/social.ts). Three small reads under your
 * own RLS, shared by Play and its games and never made on Home: Play names
 * who hasn't played today, and draws the faces a ballot would have.
 */
export function useRoomPeople(me: string | null, enabled: boolean) {
  const { data } = useSWR(me && enabled ? ["play-room-people", me] : null, ([, id]: [string, string]) => fetchConversations(id), {
    revalidateOnFocus: false,
  });
  const people: PlayPerson[] = (data ?? []).slice(0, 12).map((c) => ({ id: c.userId, username: c.username, avatarUrl: c.avatarUrl }));
  return people;
}
