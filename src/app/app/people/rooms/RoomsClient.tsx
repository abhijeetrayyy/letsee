"use client";

import { useCallback, useEffect, useState } from "react";
import useSWR from "swr";
import Link from "@components/ui/AppLink";
import PeoplePanel from "@components/rooms/PeoplePanel";
import RoomsList from "@components/rooms/RoomsList";
import { useWide } from "@components/rooms/useWide";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { fetchRoomList } from "@/lib/db/rooms";
import RoomClient from "../[username]/RoomClient";

/**
 * People → Rooms (docs/design/PAGES.md §2; boards People, PeoplePhone).
 *
 * On a phone, the list of your rooms. On a computer, one panel in two parts:
 * the list down the left and a room filling the right — the one you choose
 * (`?room=priya`), and before that the most recent one, to look at. Looking
 * writes nothing: that room is marked read only once it's opened from the
 * list, or touched where it is.
 */
export default function RoomsClient() {
  const { user, status } = useAuth();
  const me = status === "ok" ? user?.id ?? null : null;
  const wide = useWide();
  const { data } = useSWR(me ? ["rooms", me] : null, () => fetchRoomList(me!), { revalidateOnFocus: false });

  const [chosen, setChosen] = useState<string | null>(null);
  const [touched, setTouched] = useState<string | null>(null);
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("room");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address is only readable after mount
    if (wanted) setChosen(wanted);
  }, []);
  const choose = useCallback((username: string) => {
    setChosen(username);
    const url = new URL(window.location.href);
    url.searchParams.set("room", username);
    window.history.replaceState(null, "", url.pathname + url.search);
  }, []);

  if (status === "anon") {
    return (
      <div className="mx-auto w-full max-w-app px-gutter pb-16 pt-6 sm:pt-10">
        <h1 className="mb-3 text-4xl text-ink-0 sm:text-5xl">Your rooms</h1>
        <p className="max-w-read text-base text-ink-400">Each friend you watch with has a room: the films you pass each other, what you watched together, and everything you say about it.</p>
        <Link href="/login?next=/app/people/rooms" className="btn-primary mt-6 h-12 text-base">
          Sign in
        </Link>
      </div>
    );
  }

  const newest = data?.rooms[0]?.person.username ?? null;
  // Once touched it stays open, whatever the list does around it.
  const open = chosen ?? touched ?? newest;
  const look = !chosen && !touched;
  const touch = look ? () => setTouched(newest) : undefined;

  return (
    <PeoplePanel label={open ? `Your room with ${open}` : "A room"} aside={wide && me ? <RoomsList me={me} username={user?.username ?? null} open={open?.toLowerCase() ?? null} look={look} onOpen={choose} /> : null}>
      {/* The page itself on a phone, where there's no panel. */}
      <div className="lg:hidden">{!wide && me && <RoomsList me={me} username={user?.username ?? null} open={null} />}</div>
      {wide && me && data && (
        <div className="flex min-h-0 flex-1 flex-col" onPointerDownCapture={touch} onKeyDownCapture={touch} onWheelCapture={touch}>
          {open ? (
            <RoomClient key={`${open.toLowerCase()}${chosen ? "" : ":look"}`} username={open} embedded look={look} />
          ) : (
            <div className="m-auto flex flex-col items-center gap-2 px-8 py-16 text-center">
              <h2 className="text-2xl text-ink-0">Pick a room</h2>
              <p className="max-w-80 text-sm text-ink-400 text-pretty">When you message someone, pass them a film or log one you watched together, it opens here.</p>
            </div>
          )}
        </div>
      )}
    </PeoplePanel>
  );
}
