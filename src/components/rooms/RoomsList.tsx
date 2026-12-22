"use client";

import { useState } from "react";
import useSWR from "swr";
import { Bell, ChevronDown, Plus } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import FaceGrid from "@components/rooms/FaceGrid";
import PeopleNav from "@components/rooms/PeopleNav";
import RequestCard from "@components/rooms/RequestCard";
import StartRoomSheet from "@components/rooms/StartRoomSheet";
import { fetchGroupRooms, type GroupRoom } from "@components/rooms/groupRooms";
import { ago, rowTime } from "@components/rooms/time";
import { WIDE } from "@components/rooms/useWide";
import { fetchRoomList, type RoomList as Rooms, type RoomSummary } from "@/lib/db/rooms";
import { fetchNotifications, markNotificationsRead, type NotificationItem } from "@/lib/db/notifications";
import { getNotificationText, type NotificationLike } from "@/lib/notifications/text";
import { useNotMe, wasThereKey } from "@/lib/rooms/dismissed";
import { getPosterUrl } from "@/utils/imageUrl";

/**
 * Your rooms (boards People, PeoplePhone): the page on a phone, the left
 * column of the panel on a computer. Requests first, answered right here;
 * then a row per person and per group, newest first, each with the last thing
 * that happened and the film's poster when it was a film. Nothing is counted:
 * a room with something new carries a green dot.
 *
 * Reading this list writes nothing.
 */
const eyebrow = "font-mono text-xs font-medium uppercase tracking-wider text-ink-500";

type Row = { kind: "person"; at: string; room: RoomSummary } | { kind: "group"; at: string; group: GroupRoom };

export default function RoomsList({
  me,
  username,
  open,
  look = false,
  onOpen,
  heading = "h1",
}: {
  me: string;
  username: string | null;
  /** The room beside the list: a username, or `g:slug`. */
  open: string | null;
  /** It's only on show there: not opened yet, so what's new in it still is. */
  look?: boolean;
  /** Open a person's room in place; without it, a row is a plain link. */
  onOpen?: (username: string) => void;
  heading?: "h1" | "p";
}) {
  const { data, isLoading, error, mutate } = useSWR(["rooms", me], () => fetchRoomList(me), { revalidateOnFocus: false });
  const { data: groups } = useSWR(["group-rooms", me], () => fetchGroupRooms(me), { revalidateOnFocus: false });
  const [starting, setStarting] = useState(false);
  const setAside = useNotMe();
  const requests = (data?.requests ?? []).filter((r) => r.kind !== "was-there" || !setAside.has(wasThereKey(r.viewingId)));
  const rows: Row[] = [
    ...(data?.rooms ?? []).map((room): Row => ({ kind: "person", at: room.lastAt, room })),
    ...(groups ?? []).map((group): Row => ({ kind: "group", at: group.lastAt, group })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const sharedGroup = (id: string) => groups?.find((g) => g.members.some((m) => m.userId === id))?.name ?? null;

  return (
    <div className="px-4 pb-28 lg:p-6">
      <PeopleNav current="yours" heading={heading} />

      <div className="mt-6 flex flex-col gap-7">
        {requests.length > 0 && (
          <section aria-labelledby="requests">
            <h2 id="requests" className={`mb-2.5 ${eyebrow}`}>
              Requests
            </h2>
            <ul className="flex flex-col gap-2.5">
              {requests.map((r) => (
                <RequestCard key={r.kind === "follow" ? `f${r.id}` : `w${r.viewingId}`} request={r} group={r.kind === "follow" ? sharedGroup(r.person.id) : null} onDone={() => void mutate()} />
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="rooms">
          <h2 id="rooms" className={`mb-1.5 ${eyebrow}`}>
            Rooms
          </h2>
          {isLoading && !data ? (
            <RowsSkeleton />
          ) : rows.length > 0 ? (
            <ul className="-mx-2 flex flex-col gap-0.5 lg:-mx-2.5">
              {rows.map((r) =>
                r.kind === "person" ? (
                  <PersonRow key={r.room.person.id} room={r.room} list={data!} open={open === r.room.person.username.toLowerCase()} look={look} onOpen={onOpen} />
                ) : (
                  <GroupRow key={`g${r.group.id}`} group={r.group} open={open === `g:${r.group.slug}`} />
                ),
              )}
            </ul>
          ) : error ? (
            <p className="text-sm text-ink-500">Your rooms didn&apos;t load. Check your connection and open this again.</p>
          ) : (
            <p className="text-sm leading-relaxed text-ink-400">No rooms yet. One opens the first time you message someone, pass them a film, or log something you watched together.</p>
          )}
        </section>

        {data && (
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => setStarting(true)}
              aria-haspopup="dialog"
              className="flex h-12 items-center justify-center gap-2 rounded-full bg-raised text-base font-semibold text-ink-0 ring-1 ring-inset ring-ink-0 transition-colors hover:bg-hover lg:h-11.5 lg:text-sm"
            >
              <Plus className="size-4.5" aria-hidden />
              Start a room
            </button>
            <p className="text-center text-sm text-ink-500 text-pretty">One person or a few. Passes, plans and messages all live in the room.</p>
          </div>
        )}
        {data && <Lately me={me} />}
      </div>
      <StartRoomSheet open={starting} onClose={() => setStarting(false)} me={me} username={username} />
    </div>
  );
}

/* ── A row ─────────────────────────────────────────────────────────────── */

const row = (on: boolean) =>
  `flex items-center gap-3 rounded-card px-2 py-3 text-ink-0 transition-colors hover:bg-hover lg:px-2.5 ${on ? "bg-hover" : ""}`;

/** What the last pass or film needs to be shown with its poster and its line; the list has both for passes still open to you. */
type Last = RoomSummary["last"] & { imageUrl?: string | null; note?: string | null };

function lastOf(room: RoomSummary, list: Rooms): Last {
  const last = room.last as Last;
  if (last.kind !== "pass" || last.fromMe) return last;
  const pass = list.passesToMe.find((p) => p.person.id === room.person.id && p.itemName === last.text);
  return { ...last, imageUrl: last.imageUrl ?? pass?.imageUrl ?? null, note: last.note ?? pass?.note ?? null };
}

function LastLine({ last }: { last: Last }) {
  const film = <strong className="font-semibold text-ink-0">{last.text}</strong>;
  const text = last.text.replace(/\s+/g, " ").trim();
  switch (last.kind) {
    case "message":
      return last.fromMe ? <>You: &ldquo;{text}&rdquo;</> : <>&ldquo;{text}&rdquo;</>;
    case "together":
      return <>Watched {film} together</>;
    case "pass":
      return (
        <>
          {last.fromMe ? "You passed " : "Passed you "}
          {film}
          {last.note?.trim() && <span className="lg:hidden">: &ldquo;{last.note.trim()}&rdquo;</span>}
        </>
      );
  }
}

function PersonRow({ room, list, open, look, onOpen }: { room: RoomSummary; list: Rooms; open: boolean; look: boolean; onOpen?: (username: string) => void }) {
  const last = lastOf(room, list);
  const { person } = room;
  return (
    <li>
      <Link
        href={`/app/people/${encodeURIComponent(person.username)}`}
        aria-current={open ? "true" : undefined}
        onClick={(e) => {
          // Beside the list there's room to open it in place; elsewhere, it's its own page.
          if (!onOpen || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0 || !window.matchMedia(WIDE).matches) return;
          e.preventDefault();
          onOpen(person.username);
        }}
        className={row(open)}
      >
        <Avatar src={person.avatarUrl} name={person.username} size={48} />
        <RowText name={person.username} at={room.lastAt} fresh={room.unread && (!open || look)}>
          <LastLine last={last} />
        </RowText>
        {last.kind !== "message" && last.imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={getPosterUrl(last.imageUrl, "w92")} alt="" loading="lazy" decoding="async" className="aspect-2/3 w-8.5 shrink-0 rounded-media bg-hover object-cover lg:w-7.5" />
        )}
      </Link>
    </li>
  );
}

function GroupRow({ group, open }: { group: GroupRoom; open: boolean }) {
  return (
    <li>
      <Link href={`/app/people/g/${group.slug}`} aria-current={open ? "true" : undefined} className={row(open)}>
        <FaceGrid people={group.members} size={48} />
        <RowText name={group.name} at={group.lastAt} fresh={false}>
          {group.last}
        </RowText>
      </Link>
    </li>
  );
}

function RowText({ name, at, fresh, children }: { name: string; at: string; fresh: boolean; children: React.ReactNode }) {
  return (
    <span className="flex min-w-0 flex-1 flex-col gap-px">
      <span className="flex items-center gap-2">
        <span className="truncate text-base font-semibold leading-snug">{name}</span>
        {fresh && (
          <span className="size-2 shrink-0 rounded-full bg-action">
            <span className="sr-only">Something new</span>
          </span>
        )}
        <span className="ml-auto shrink-0 font-mono text-xs tabular-nums text-ink-500">{rowTime(at)}</span>
      </span>
      <span className="line-clamp-2 text-sm leading-snug text-ink-300 lg:line-clamp-1">{children}</span>
    </span>
  );
}

function RowsSkeleton() {
  return (
    <ul className="flex flex-col gap-0.5" aria-hidden>
      {[0, 1, 2, 3].map((i) => (
        <li key={i} className="flex items-center gap-3 py-3">
          <span className="size-12 shrink-0 rounded-full bg-hover" />
          <span className="grid flex-1 gap-2">
            <span className="h-3.5 w-28 rounded-full bg-hover" />
            <span className="h-3 w-44 rounded-full bg-hover" />
          </span>
        </li>
      ))}
    </ul>
  );
}

/* ── Lately ────────────────────────────────────────────────────────────── */

/** Requests have their place above; one is listed here only until it's been seen, so the tab's dot always has a way to clear. */
const ASKED = new Set(["follow_request", "co_log_invite"]);
/** A message is new until its room is opened, never from here. */
const notAMessage = (n: NotificationItem) => String(n.notification_type) !== "dm_received";

/**
 * What happened that isn't a conversation — replies, a title arriving on your
 * service, a new episode, a new follower, someone watching what you passed
 * them. Folded under the rooms with a green dot when something in it is new;
 * opening it is seeing it, so that is when it's marked read, and the People
 * tab's dot clears with it.
 */
function Lately({ me }: { me: string }) {
  const { data, mutate } = useSWR(["lately", me], () => fetchNotifications(me, 1, 20), { revalidateOnFocus: false });
  const [open, setOpen] = useState(false);
  const items = (data?.data ?? []).filter((n) => notAMessage(n) && (!n.is_read || !ASKED.has(String(n.notification_type)))).slice(0, 10);
  const fresh = items.some((n) => !n.is_read);
  if (!items.length) return null;

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (!next || !data?.unreadCount) return;
    void markNotificationsRead(me).then((error) => {
      if (!error) window.dispatchEvent(new Event("letsee:messages-read"));
    });
  };

  return (
    <section aria-labelledby="lately" className="border-t border-line pt-3">
      <h2 id="lately">
        <button
          type="button"
          onClick={() => {
            // Folding it again is done with it: what was new isn't any more.
            if (open) void mutate();
            toggle();
          }}
          aria-expanded={open}
          className="-mx-2 flex min-h-11 w-[calc(100%+1rem)] items-center gap-2 rounded-control px-2 text-left font-sans text-sm font-medium tracking-normal text-ink-300 transition-colors hover:bg-hover hover:text-ink-0"
        >
          <Bell className="size-4 text-ink-500" aria-hidden />
          Lately
          {fresh && !open && (
            <span className="size-2 rounded-full bg-action">
              <span className="sr-only">Something new</span>
            </span>
          )}
          <ChevronDown className={`ml-auto size-4 text-ink-500 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
        </button>
      </h2>
      {open && (
        <ul className="divide-y divide-line">
          {items.map((n) => {
            const words = getNotificationText(n as unknown as NotificationLike);
            const line = (
              <span className="flex items-start gap-3 py-3">
                {n.actor?.username ? (
                  <Avatar src={n.actor.avatar_url} name={n.actor.username} size={28} />
                ) : (
                  <span className="mt-2 size-1.5 shrink-0 rounded-full bg-ink-600" aria-hidden />
                )}
                <span className="min-w-0 flex-1 text-sm leading-snug text-ink-300">
                  {words.text}
                  {words.detail && <span className="mt-0.5 block truncate text-ink-500">{words.detail}</span>}
                </span>
                <span className="shrink-0 font-mono text-xs tabular-nums text-ink-500">{ago(n.created_at)}</span>
                {!n.is_read && (
                  <span className="mt-1.5 size-2 shrink-0 rounded-full bg-action">
                    <span className="sr-only">New</span>
                  </span>
                )}
              </span>
            );
            return (
              <li key={n.id}>
                {words.href ? (
                  <Link href={words.href} className="-mx-2 block rounded-control px-2 transition-colors hover:bg-hover">
                    {line}
                  </Link>
                ) : (
                  line
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
