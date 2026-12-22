"use client";

import PeoplePanel from "@components/rooms/PeoplePanel";
import RoomsList from "@components/rooms/RoomsList";
import { useWide } from "@components/rooms/useWide";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import RoomClient from "./RoomClient";

/** A room at its own address: the whole page on a phone, the People panel with your rooms beside it on a computer. */
export default function RoomScreen({ username }: { username: string }) {
  const { user, status } = useAuth();
  const wide = useWide();
  const me = status === "ok" ? user?.id ?? null : null;
  return (
    <PeoplePanel
      label={`Your room with ${username}`}
      aside={wide && me ? <RoomsList me={me} username={user?.username ?? null} open={username.toLowerCase()} heading="p" /> : null}
    >
      <RoomClient key={username.toLowerCase()} username={username} />
    </PeoplePanel>
  );
}
