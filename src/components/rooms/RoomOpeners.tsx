"use client";

import useSWR from "swr";
import type { RoomPerson } from "@/lib/db/rooms";
import { fetchFacts } from "@/lib/db/people";
import { fetchFavouritesBoth } from "@/lib/rooms/room";
import { getPosterUrl } from "@/utils/imageUrl";

/**
 * A room nobody has said anything in: something to say. Up to three films to
 * start from — one you both love, the last thing they watched, one of their
 * four — and tapping one puts it in the message, ready to finish. Two small
 * reads, only while the room is empty.
 */
type Opener = { key: string; why: string; name: string; image: string | null };

export default function RoomOpeners({ me, person, onSay }: { me: string; person: RoomPerson; onSay: (film: string) => void }) {
  const { data: both } = useSWR(["favourites-both", me, person.id], () => fetchFavouritesBoth(me, person.id), { revalidateOnFocus: false });
  const { data: facts } = useSWR(["people-facts", person.id], () => fetchFacts([person.id]), { revalidateOnFocus: false });
  const them = facts?.get(person.id);

  const all: Opener[] = [
    ...(both ?? []).slice(0, 2).map((f) => ({ key: `${f.itemType}:${f.itemId}`, why: "You both love", name: f.itemName, image: f.imageUrl })),
    ...(them?.latest ? [{ key: `${them.latest.film.itemType}:${them.latest.film.itemId}`, why: `${person.username} ${them.latest.verb === "Watching" ? "is watching" : them.latest.verb.toLowerCase()}`, name: them.latest.film.name, image: them.latest.film.image }] : []),
    ...(them && them.visibility === "public" ? them.four : []).map((f) => ({ key: `${f.itemType}:${f.itemId}`, why: "One of their favourites", name: f.name, image: f.image })),
  ];
  // A film once, for its best reason: they're listed best first.
  const openers = all.filter((o, i) => o.name && all.findIndex((x) => x.key === o.key) === i).slice(0, 3);

  return (
    <div className="m-auto flex w-full flex-col items-center gap-2 py-10 text-center">
      <h2 className="text-2xl text-ink-0">You and {person.username}</h2>
      <p className="max-w-80 text-sm text-ink-400 text-pretty">
        {openers.length ? "A film is an easier opener than “hi”. Start with one of these, or pass them something." : "Passes, notes, games and the nights you share all land here. Pass them a film you love to start."}
      </p>
      {openers.length > 0 && (
        <ul className="mt-4 flex w-full max-w-sheet flex-col gap-2">
          {openers.map((o) => (
            <li key={o.key}>
              <button type="button" onClick={() => onSay(o.name)} className="flex w-full items-center gap-3 rounded-card border border-line bg-raised p-2.5 pr-4 text-left transition-colors hover:bg-hover lg:bg-page">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={getPosterUrl(o.image, "w92")} alt="" decoding="async" className="aspect-2/3 w-10 shrink-0 rounded-media bg-hover object-cover" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm text-ink-500">{o.why}</span>
                  <span className="block truncate text-base font-semibold text-ink-0">{o.name}</span>
                </span>
                <span className="shrink-0 text-sm font-medium text-accent">Say something</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
