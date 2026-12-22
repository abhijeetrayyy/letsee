"use client";

import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import type { Request } from "@/lib/db/rooms";
import { useNotMe, wasThereKey } from "@/lib/rooms/dismissed";
import { useRequestActions } from "@components/rooms/RequestRow";
import { ago, watchedLabel } from "@components/rooms/time";
import { useFilm } from "@components/rooms/useFilm";
import { getPosterUrl } from "@/utils/imageUrl";

/**
 * Someone asking something of you, as a card at the top of People (boards
 * People, PeoplePhone): a face, or the film with a face on its corner, the
 * question in a line, and the two answers side by side. The answering is
 * rooms/RequestRow's, so it does the same thing as on Home and in a room.
 */
export default function RequestCard({ request, group, onDone }: { request: Request; /** A group you're both in. */ group: string | null; onDone: () => void }) {
  const { busy, accept, decline, acceptLabel, declineLabel } = useRequestActions(request, onDone);
  const setAside = useNotMe();
  const film = useFilm(request.kind === "was-there" ? request : null);
  if (request.kind === "was-there" && setAside.has(wasThereKey(request.viewingId))) return null;
  const { person } = request;
  const room = `/app/people/${encodeURIComponent(person.username)}`;
  return (
    <li className="flex flex-col gap-3 rounded-card border border-line bg-raised p-3.5 lg:border-transparent lg:bg-page">
      <div className="flex items-center gap-3">
        {request.kind === "was-there" ? (
          <span className="relative h-14.5 w-11 shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={getPosterUrl(film?.poster, "w92")} alt="" decoding="async" className="aspect-2/3 w-9.5 rounded-media bg-hover object-cover" />
            <span className="absolute -bottom-1 -right-0.5 rounded-full ring-2 ring-raised lg:ring-page">
              <Avatar src={person.avatarUrl} name={person.username} size={24} />
            </span>
          </span>
        ) : (
          <Link href={room} tabIndex={-1} aria-hidden className="shrink-0">
            <Avatar src={person.avatarUrl} name={person.username} size={44} />
          </Link>
        )}
        <div className="min-w-0">
          <p className="text-base leading-snug text-ink-0 text-pretty">
            <Link href={room} className="font-semibold hover:underline">
              {person.username}
            </Link>{" "}
            {request.kind === "follow" ? (
              "wants to follow you"
            ) : (
              <>
                says you watched {request.itemName ? <strong className="font-semibold">{request.itemName}</strong> : "something"} together
              </>
            )}
          </p>
          <p className="mt-0.5 text-sm text-ink-500">
            {request.kind === "follow" ? (group ? `In ${group} with you` : asked(request.at)) : `${watchedLabel(request.watchedOn)} · yes adds it to your diary`}
          </p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" disabled={busy} onClick={() => void accept()} className="h-11 rounded-full bg-inverse text-sm font-semibold text-ink-900 transition-colors hover:bg-inverse-2 disabled:opacity-60">
          {acceptLabel}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={decline}
          className="h-11 rounded-full bg-raised text-sm font-medium text-ink-0 ring-1 ring-inset ring-line-strong transition-colors hover:bg-hover disabled:opacity-60"
        >
          {declineLabel}
        </button>
      </div>
    </li>
  );
}

function asked(at: string): string {
  const when = ago(at);
  return when === "now" ? "Asked just now" : /^\d+[mhd]$/.test(when) ? `Asked ${when} ago` : `Asked ${when}`;
}
