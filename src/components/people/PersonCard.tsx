"use client";

import { MessageCircle } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import FollowButton from "@components/profile/FollowButton";
import { rowTime } from "@components/rooms/time";
import type { Latest, PersonFacts } from "@/lib/db/people";
import { cardFilms, joinedLine, whyThem, type Signals } from "@/lib/people/meet";
import { profilePath } from "@/utils/urls";

/**
 * Someone you could know, as the films they love (People → Everyone).
 *
 * A name tells you nothing about a stranger; four posters do. So the card
 * opens on theirs, in the light of the first one, what you share leading. Then
 * who they are: their own line, why they're here in a few words, and the last
 * thing they watched. Follow and Say hi are the two things to do about it.
 */
export type CardPerson = { id: string; username: string; avatarUrl: string | null };

export default function PersonCard({
  me,
  person,
  facts,
  signals,
  following,
  followsYou,
}: {
  me: string;
  person: CardPerson;
  facts: PersonFacts | undefined;
  signals: Signals | null;
  following: boolean;
  followsYou: boolean;
}) {
  const profile = profilePath(person.username);
  const open = !facts || facts.visibility === "public" || following;
  const films = facts && open ? cardFilms(signals?.loves ?? [], facts.four, facts.loves, facts.recent) : [];
  const why = signals ? whyThem(signals) : null;
  const small = [followsYou ? "Follows you" : null, latestLine(open ? facts?.latest : null) ?? joinedLine(facts?.joinedAt ?? null)].filter(Boolean).join(" · ");

  return (
    <li className="group/card flex min-w-0 flex-col overflow-hidden rounded-card border border-line bg-raised">
      <Link href={profile} aria-label={films.length ? `${person.username}: ${films.map((f) => f.name).join(", ")}` : person.username} data-theme="dark" className="relative isolate block overflow-hidden bg-page">
        {films[0]?.image && (
          // The film light: the first poster, blurred into the ground behind all four.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={films[0].image} alt="" aria-hidden loading="lazy" decoding="async" className="absolute inset-0 -z-10 size-full scale-150 object-cover opacity-60 blur-2xl" />
        )}
        <span className="grid grid-cols-4 gap-2 p-3 pb-9">
          {Array.from({ length: 4 }, (_, i) =>
            films[i] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={i} src={films[i].image!} alt="" loading="lazy" decoding="async" className="aspect-2/3 w-full rounded-media bg-hover object-cover shadow-lg transition-transform duration-300 group-hover/card:-translate-y-0.5" />
            ) : (
              // Holds its place: every card's band is the same height, however few films there are.
              <span key={i} className="aspect-2/3 w-full" />
            ),
          )}
        </span>
      </Link>

      <div className="flex flex-1 flex-col gap-3 px-4 pb-4">
        <div className="-mt-6 flex items-end justify-between gap-3">
          <Link href={profile} tabIndex={-1} aria-hidden className="relative rounded-full ring-4 ring-raised">
            <Avatar src={person.avatarUrl} name={person.username} size={56} />
          </Link>
          <FollowButton
            targetUserId={person.id}
            currentUserId={me}
            targetVisibility={facts?.visibility ?? "public"}
            initialStatus={following ? "following" : "follow"}
            followsYou={followsYou}
            emphasis="quiet"
            className="relative h-10 px-4.5 text-sm font-semibold"
          />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h3 className="truncate font-display text-2xl font-medium leading-tight text-ink-0">
            <Link href={profile} className="hover:underline hover:decoration-line-input hover:underline-offset-4">
              {person.username}
            </Link>
          </h3>
          {facts?.tagline && <p className="line-clamp-2 font-display text-base italic leading-snug text-ink-400">{facts.tagline}</p>}
          {why && <p className="line-clamp-2 text-sm font-medium leading-snug text-accent">{why}</p>}
          <p className="line-clamp-2 text-sm leading-snug text-ink-500">{small}</p>
        </div>
        <Link href={`/app/people/${encodeURIComponent(person.username)}`} aria-label={`Say hi to ${person.username}`} className="-mb-1.5 -ml-2 inline-flex h-11 items-center gap-2 self-start rounded-full px-2 text-sm font-medium text-ink-0 transition-colors hover:text-accent">
          <MessageCircle className="size-4" aria-hidden />
          Say hi
        </Link>
      </div>
    </li>
  );
}

/** "Watched Panchayat · 7 Dec". */
export function latestLine(latest: Latest | null | undefined): string | null {
  // The date stays in one piece at the end of a line.
  return latest ? `${latest.verb} ${latest.film.name} · ${rowTime(latest.at).replace(/ /g, "\u00a0")}` : null;
}

/** Someone who's just arrived and has nothing to show yet: a row, not an empty card. */
export function QuietRow({ me, person, facts, following, followsYou }: { me: string; person: CardPerson; facts: PersonFacts | undefined; following: boolean; followsYou: boolean }) {
  const profile = profilePath(person.username);
  return (
    <li className="flex items-center gap-3 p-3">
      <Link href={profile} className="flex min-w-0 flex-1 items-center gap-3 rounded-control">
        <Avatar src={person.avatarUrl} name={person.username} size={44} />
        <span className="min-w-0">
          <span className="block truncate text-base font-semibold text-ink-0">{person.username}</span>
          <span className="block truncate text-sm text-ink-500">{[followsYou ? "Follows you" : null, facts?.tagline ?? joinedLine(facts?.joinedAt ?? null)].filter(Boolean).join(" · ")}</span>
        </span>
      </Link>
      <Link href={`/app/people/${encodeURIComponent(person.username)}`} aria-label={`Say hi to ${person.username}`} className="grid size-11 shrink-0 place-items-center rounded-full text-ink-500 transition-colors hover:bg-hover hover:text-ink-0">
        <MessageCircle className="size-4.5" aria-hidden />
      </Link>
      <FollowButton targetUserId={person.id} currentUserId={me} targetVisibility={facts?.visibility ?? "public"} initialStatus={following ? "following" : "follow"} followsYou={followsYou} emphasis="quiet" className="h-10 shrink-0 px-4 text-sm" />
    </li>
  );
}

export function CardsSkeleton({ n = 4 }: { n?: number }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <li key={i} className="overflow-hidden rounded-card border border-line bg-raised">
          <span className="block aspect-3/2 w-full bg-hover" />
          <span className="block space-y-2.5 p-4">
            <span className="block h-6 w-32 rounded-full bg-hover" />
            <span className="block h-3.5 w-48 max-w-full rounded-full bg-hover" />
          </span>
        </li>
      ))}
    </ul>
  );
}
