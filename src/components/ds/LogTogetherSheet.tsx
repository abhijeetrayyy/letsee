"use client";

import { useRef, useState } from "react";
import Sheet from "@components/ds/Sheet";
import LogSheet from "@components/ds/LogSheet";
import TitlePicker, { type PickedTitle } from "@components/ds/TitlePicker";
import type { RoomPerson } from "@/lib/db/rooms";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { todayIso } from "@/utils/viewings";

/**
 * Log one together, from their room (docs/design/RETHINK.md §4, header
 * actions). Pick the film; then it's the one log-details screen (ds/LogSheet,
 * board LogDetails) with them already on it, tonight, at home — and your
 * words start out for the people who were there (112), which they read in
 * this room and on the film's page. They're asked whether they were there;
 * nothing lands in their diary until they say yes (096's co-log invite).
 * Save prints the stub, with Undo in the toast.
 *
 * `onLogged` runs once the flow closes with a log in it, so a room refreshes
 * after the stub has been seen, not from under it.
 */
export default function LogTogetherSheet({
  open,
  onClose,
  person,
  onLogged,
}: {
  open: boolean;
  onClose: () => void;
  person: RoomPerson;
  onLogged?: () => void;
}) {
  const { user } = useAuth();
  const [title, setTitle] = useState<PickedTitle | null>(null);
  const logged = useRef(false);

  const close = () => {
    onClose();
    setTitle(null);
    if (logged.current) {
      logged.current = false;
      onLogged?.();
    }
  };

  return (
    <>
      <Sheet open={open && !title} onClose={close} title={`Log one with ${person.username}`} description={`${person.username} will be asked whether they were there too.`}>
        <TitlePicker onPick={setTitle} placeholder="What did you watch?" />
      </Sheet>
      {user && title && (
        <LogSheet
          open={open}
          onClose={close}
          userId={user.id}
          viewing={null}
          itemId={title.itemId}
          itemType={title.itemType}
          itemName={title.itemName}
          imageUrl={title.imageUrl}
          prefill={{ day: todayIso(), place: "home", people: [{ kind: "user", userId: person.id, username: person.username, avatarUrl: person.avatarUrl }] }}
          back={{ label: "Pick another title", onClick: () => setTitle(null) }}
          onChanged={(entry) => {
            logged.current = !!entry;
          }}
        />
      )}
    </>
  );
}
