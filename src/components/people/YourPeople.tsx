"use client";

import { MessageCircle } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import { rowTime } from "@components/rooms/time";
import type { PersonFacts } from "@/lib/db/people";
import { profilePath, titlePath } from "@/utils/urls";

/**
 * The people you follow or have a room with, and the last film each of them
 * watched (People → Everyone). Whoever watched something most recently is
 * first, someone who's written to you before that. The row is their profile;
 * the poster is the film; the bubble is your room.
 */
export type Yours = { facts: PersonFacts; unread: boolean; followsYou: boolean };

export default function YourPeople({ people }: { people: Yours[] }) {
  return (
    <ul className="grid gap-2 sm:grid-cols-2 lg:gap-3">
      {people.map(({ facts: p, unread, followsYou }) => {
        const film = p.latest?.film;
        return (
          <li key={p.id} className="flex min-w-0 items-center gap-1 rounded-card border border-line bg-raised p-2 pr-3 lg:bg-page">
            <Link href={profilePath(p.username)} className="flex min-w-0 flex-1 items-center gap-3 rounded-control p-1">
              <Avatar src={p.avatarUrl} name={p.username} size={52} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-base font-semibold leading-snug text-ink-0">{p.username}</span>
                <span className="block truncate text-sm text-ink-300">{film ? `${p.latest!.verb} ${film.name}` : "Nothing marked yet"}</span>
                <span className="block truncate text-sm text-ink-500">{[p.latest ? rowTime(p.latest.at) : null, followsYou ? "Follows you" : null].filter(Boolean).join(" · ") || p.tagline}</span>
              </span>
            </Link>
            <Link
              href={`/app/people/${encodeURIComponent(p.username)}`}
              aria-label={unread ? `${p.username} sent you something. Open your room` : `Your room with ${p.username}`}
              className="relative grid size-11 shrink-0 place-items-center rounded-full text-ink-500 transition-colors hover:bg-hover hover:text-ink-0"
            >
              <MessageCircle className="size-4.5" aria-hidden />
              {unread && <span className="absolute right-2 top-2 size-2.5 rounded-full bg-action ring-2 ring-raised" aria-hidden />}
            </Link>
            {film?.image && (
              <Link href={titlePath(film.itemType, film.itemId, film.name)} aria-label={film.name} className="shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={film.image} alt="" loading="lazy" decoding="async" className="aspect-2/3 w-10 rounded-media bg-hover object-cover" />
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}
