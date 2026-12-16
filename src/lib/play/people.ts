import useSWR from "swr";
import { fetchConversations } from "@/lib/db/social";
import type { PlayPerson } from "@/lib/play/results";

/**
 * The people you have a room with, most recent first: who "Tell priya" and
 * "Nudge sam" can reach. A one-to-one room is its messages, so these are the
 * people you've talked to (lib/db/social.ts). Read only on a finished round,
 * never on the hub or Home.
 */
export function useRoomPeople(me: string | null, enabled: boolean) {
  const { data } = useSWR(me && enabled ? ["play-room-people", me] : null, ([, id]: [string, string]) => fetchConversations(id), {
    revalidateOnFocus: false,
  });
  const people: PlayPerson[] = (data ?? []).slice(0, 12).map((c) => ({ id: c.userId, username: c.username, avatarUrl: c.avatarUrl }));
  return people;
}
