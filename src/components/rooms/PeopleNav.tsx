"use client";

import { useCallback, useState } from "react";
import { Plus } from "lucide-react";
import Link from "@components/ui/AppLink";
import StartRoomSheet from "@components/rooms/StartRoomSheet";
import { useAuth } from "@/app/contextAPI/AuthProvider";

/**
 * The top of People (boards People, PeoplePhone): the name of the place with
 * a round plus beside it, then the switch — **Rooms**, the people you have,
 * and **Activity**, what everyone's been logging. The plus starts a room,
 * with one person or a few, or finds someone new.
 */
export default function PeopleNav({ current, heading: Heading = "h1" }: { current: "yours" | "activity" | null; /** Beside an open room, the room is the page and this is only the name of the list. */ heading?: "h1" | "p" }) {
  const { user, status } = useAuth();
  const [starting, setStarting] = useState(false);
  const close = useCallback(() => setStarting(false), []);
  const item = (on: boolean) =>
    `inline-flex h-11 items-center justify-center rounded-full text-base transition-colors lg:h-10 lg:text-sm ${on ? "bg-raised font-semibold text-ink-0 shadow-sm" : "font-medium text-ink-400 hover:text-ink-0"}`;
  return (
    <div className="flex flex-col gap-1 lg:gap-5.5">
      <div className="flex h-14 items-center justify-between gap-3 lg:h-11">
        <Heading className="font-display text-3xl font-medium leading-none tracking-tight text-ink-0 lg:text-4xl">People</Heading>
        {status === "ok" && user && (
          <>
            <button
              type="button"
              onClick={() => setStarting(true)}
              aria-haspopup="dialog"
              aria-label="Start a room"
              className="-mr-2.5 grid size-11 shrink-0 place-items-center rounded-full text-ink-0 transition-colors hover:bg-hover lg:mr-0 lg:ring-1 lg:ring-inset lg:ring-line-strong"
            >
              <Plus className="size-5.5 lg:size-5" aria-hidden />
            </button>
            <StartRoomSheet open={starting} onClose={close} me={user.id} username={user.username ?? null} />
          </>
        )}
      </div>
      <nav aria-label="People" className="grid grid-cols-2 rounded-full bg-active p-0.75">
        <Link href="/app/people" prefetch aria-current={current === "yours" ? "page" : undefined} className={item(current !== "activity")}>
          Rooms
        </Link>
        <Link href="/app/people/activity" prefetch aria-current={current === "activity" ? "page" : undefined} className={item(current === "activity")}>
          Activity
        </Link>
      </nav>
    </div>
  );
}
