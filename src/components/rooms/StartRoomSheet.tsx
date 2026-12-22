"use client";

import { useState } from "react";
import useSWR, { mutate as mutateSWR } from "swr";
import { useRouter } from "next/navigation";
import { ChevronRight, Search, Send, Users } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import Sheet from "@components/ds/Sheet";
import { inviteSomeone } from "@components/home/v2/parts";
import { fetchRoomList, searchPeople, type NamedCompanion, type RoomPerson } from "@/lib/db/rooms";
import { fetchClubs } from "@/lib/db/social";

/**
 * Start a room (the round plus and the button on boards People and
 * PeoplePhone): one person, a few, or someone who isn't here yet.
 *
 * Typing finds your own rooms first, then anyone on letsee by username. Under
 * that: people you follow each other with and haven't a room with, a group of
 * your own (clubs became group rooms, migration 107) or one you could join,
 * and your link, with the people you've named on your films. Everything but
 * your list is read only while the sheet is open.
 */
export default function StartRoomSheet({ open, onClose, me, username }: { open: boolean; onClose: () => void; me: string; username: string | null }) {
  return (
    <Sheet open={open} onClose={onClose} title="Start a room" description="One person or a few. Passes, plans and messages all live in the room.">
      <Body me={me} username={username} onClose={onClose} />
    </Sheet>
  );
}

const label = "font-mono text-xs font-medium uppercase tracking-wider text-ink-500";
const field = "h-11 rounded-control bg-raised px-3.5 text-base text-ink-0 ring-1 ring-inset ring-line-input placeholder:text-ink-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus";

function Body({ me, username, onClose }: { me: string; username: string | null; onClose: () => void }) {
  // The same read as the list behind it, already made.
  const { data: list } = useSWR(["rooms", me], () => fetchRoomList(me), { revalidateOnFocus: false });
  const [query, setQuery] = useState("");
  const q = query.trim().replace(/^@/, "").toLowerCase();
  const { data: found } = useSWR(q.length >= 2 ? ["people-search", me, q] : null, () => searchPeople(q, me), { revalidateOnFocus: false, keepPreviousData: true });
  const rooms = (list?.rooms ?? []).map((r) => r.person);
  const roomIds = new Set(rooms.map((p) => p.id));
  const mine = q ? rooms.filter((p) => p.username.toLowerCase().includes(q)) : [];
  const others = q ? (found ?? []).filter((p) => !roomIds.has(p.id)) : [];
  const waiting = (list?.people ?? []).map((p) => p.person).filter((p) => !roomIds.has(p.id)).slice(0, 6);

  return (
    <div className="grid gap-6">
      <label className="relative block">
        <span className="sr-only">Someone&apos;s username</span>
        <Search className="pointer-events-none absolute left-4 top-1/2 size-4.5 -translate-y-1/2 text-ink-500" aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Someone's username"
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          className="h-12 w-full rounded-full bg-raised pl-11 pr-4 text-base text-ink-0 ring-1 ring-inset ring-line-input placeholder:text-ink-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        />
      </label>

      {q ? (
        <div className="grid gap-3">
          {mine.length > 0 && <People title="Your rooms" people={mine} onPick={onClose} />}
          {others.length > 0 && <People title="On letsee" people={others} onPick={onClose} />}
          {!mine.length && !others.length && q.length >= 2 && found && <p className="text-sm text-ink-500">No one by that name yet.</p>}
          <Link href={`/app/people/find?q=${encodeURIComponent(q)}`} onClick={onClose} className="inline-flex min-h-11 items-center text-sm font-medium text-accent hover:underline hover:underline-offset-4">
            Search everyone on letsee for &ldquo;{q}&rdquo;
          </Link>
        </div>
      ) : (
        <>
          {waiting.length > 0 && <People title="You follow each other" people={waiting} onPick={onClose} />}
          <Link href="/app/people/find" onClick={onClose} className="-my-2 flex min-h-11 items-center justify-between gap-3 text-base font-medium text-ink-0 hover:text-accent">
            Find people on letsee
            <ChevronRight className="size-4 text-ink-500" aria-hidden />
          </Link>
          <Group me={me} onClose={onClose} />
          <Bring username={username} named={(list?.named ?? []).slice(0, 3)} />
        </>
      )}
    </div>
  );
}

function People({ title, people, onPick }: { title: string; people: RoomPerson[]; onPick: () => void }) {
  return (
    <section aria-label={title}>
      <h3 className={`mb-1.5 ${label}`}>{title}</h3>
      <ul className="-mx-2">
        {people.map((p) => (
          <li key={p.id}>
            <Link href={`/app/people/${encodeURIComponent(p.username)}`} onClick={onPick} className="flex items-center gap-3 rounded-card px-2 py-2 transition-colors hover:bg-hover">
              <Avatar src={p.avatarUrl} name={p.username} size={40} />
              <span className="min-w-0 flex-1 truncate text-base font-semibold text-ink-0">{p.username}</span>
              <ChevronRight className="size-4 shrink-0 text-ink-500" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A room for a few: start one, or join one that's open to join. */
function Group({ me, onClose }: { me: string; onClose: () => void }) {
  const router = useRouter();
  const { data } = useSWR(["clubs", me], () => fetchClubs(me), { revalidateOnFocus: false });
  const [making, setMaking] = useState(false);
  const [name, setName] = useState("");
  const [about, setAbout] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const others = (data ?? []).filter((c) => !c.isMember).slice(0, 4);

  const create = async () => {
    if (name.trim().length < 3) {
      setError("Give the group a name of three letters or more.");
      return;
    }
    setSaving(true);
    setError("");
    const res = await fetch("/api/clubs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name.trim(), description: about.trim() }),
    }).catch(() => null);
    const body = await res?.json().catch(() => null);
    setSaving(false);
    if (!res?.ok || !body?.club?.slug) {
      setError(body?.error ?? "That didn't save. Check your connection.");
      return;
    }
    void mutateSWR(["clubs", me]);
    void mutateSWR(["my-clubs", me]);
    void mutateSWR(["group-rooms", me]);
    onClose();
    router.push(`/app/people/g/${body.club.slug}`);
  };

  return (
    <section aria-labelledby="start-group" className="grid gap-3 border-t border-line pt-5">
      <h3 id="start-group" className={label}>
        A room for a few
      </h3>
      {making ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void create();
          }}
          className="grid gap-3"
        >
          <label className="grid gap-1.5">
            <span className="text-sm font-medium text-ink-0">Its name</span>
            <input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Sunday film night" className={field} />
          </label>
          <label className="grid gap-1.5">
            <span className="text-sm font-medium text-ink-0">What it&apos;s for (optional)</span>
            <input value={about} onChange={(e) => setAbout(e.target.value)} maxLength={160} placeholder="Horror, once a month, at Sam's" className={field} />
          </label>
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <button type="submit" disabled={saving} className="btn-primary h-12 text-base disabled:opacity-60">
            {saving ? "Starting…" : "Start the group"}
          </button>
        </form>
      ) : (
        <button type="button" onClick={() => setMaking(true)} className="flex h-12 items-center justify-center gap-2 rounded-full bg-raised text-base font-semibold text-ink-0 ring-1 ring-inset ring-ink-0 transition-colors hover:bg-hover">
          <Users className="size-4.5" aria-hidden />
          Start a group
        </button>
      )}
      {others.length > 0 && !making && (
        <>
          <p className="mt-1 text-sm text-ink-500">Or one you could join</p>
          <ul className="-mx-2">
            {others.map((c) => (
              <li key={c.slug}>
                <Link href={`/app/people/g/${c.slug}`} onClick={onClose} className="flex items-center gap-3 rounded-card px-2 py-2 transition-colors hover:bg-hover">
                  <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-hover text-ink-300">
                    <Users className="size-4.5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base font-semibold text-ink-0">{c.name}</span>
                    <span className="block truncate text-sm text-ink-500">
                      {c.member_count} {c.member_count === 1 ? "person" : "people"}
                      {c.description ? ` · ${c.description}` : ""}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/** Someone who isn't here: the people you've named on your films, and your link. */
function Bring({ username, named }: { username: string | null; named: NamedCompanion[] }) {
  return (
    <section aria-labelledby="start-bring" className="grid gap-3 border-t border-line pt-5">
      <h3 id="start-bring" className={label}>
        Someone who isn&apos;t here
      </h3>
      <p className="text-sm text-ink-400">Send them your link. When they join from it, they land in a room with you.</p>
      {named.length > 0 && (
        <ul className="divide-y divide-line">
          {named.map((n) => (
            <li key={n.name} className="flex items-center gap-3 py-2">
              <Avatar src={null} name={n.name} size={36} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-base font-semibold text-ink-0">{n.name}</span>
                <span className="block text-sm text-ink-500">On {n.viewings === 1 ? "one of your films" : `${n.viewings} of your films`}</span>
              </span>
              <button type="button" onClick={() => void inviteSomeone(username)} aria-label={`Send ${n.name} your link`} className="btn-secondary h-11 shrink-0 text-sm">
                Invite
              </button>
            </li>
          ))}
        </ul>
      )}
      <button type="button" onClick={() => void inviteSomeone(username)} className="btn-secondary h-12 text-base">
        <Send className="size-4" aria-hidden />
        Send your link
      </button>
    </section>
  );
}
