"use client";

import { useState } from "react";
import { EyeOff } from "lucide-react";
import Link from "@components/ui/AppLink";
import { personPath } from "@/utils/urls";
import { useEpisodeShield } from "./useEpisodeShield";
import { useEpisodeRevealed } from "./EpisodeSpoilerGate";

type Person = { id: number; name: string; character?: string | null; profile_path?: string | null };

const SHOWN = 10;

/**
 * Who's in this episode (EpisodePhone board): the regulars as faces, always —
 * they're on the series page anyway — and the guests folded while the episode
 * is ahead of you, because one name can give a turn away.
 */
export default function EpisodeGuests({ showId, seasonNumber, episodeNumber, regulars, guests }: { showId: string; seasonNumber: number; episodeNumber: number; regulars: Person[]; guests: Person[] }) {
  const shield = useEpisodeShield(showId, null, null);
  const revealed = useEpisodeRevealed(showId, seasonNumber, episodeNumber);
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  if (regulars.length === 0 && guests.length === 0) return null;
  const free = revealed || (shield.ready && shield.levelOf(seasonNumber, episodeNumber) === "open");
  const showGuests = free || open;
  const list = all ? guests : guests.slice(0, SHOWN);

  return (
    <section aria-labelledby="ep-cast" className="grid gap-4">
      <h2 id="ep-cast" className="font-display text-2xl text-ink-0">
        Who&apos;s in this episode
      </h2>
      {regulars.length > 0 && (
        <ul className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1">
          {regulars.map((p) => (
            <li key={p.id} className="w-24 shrink-0">
              <Link href={personPath(p.id, p.name)} className="group block">
                <div className="aspect-4/5 overflow-hidden rounded-media bg-raised-2">
                  {p.profile_path && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={`https://image.tmdb.org/t/p/w185${p.profile_path}`} alt="" loading="lazy" className="h-full w-full object-cover" />
                  )}
                </div>
                <strong className="mt-1.5 block truncate text-xs font-medium text-ink-0 group-hover:underline">{p.name}</strong>
                {p.character && <span className="block truncate text-xs text-ink-500">{p.character}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {guests.length > 0 &&
        (showGuests ? (
          <div className="rounded-card bg-raised p-4 ring-1 ring-inset ring-line">
            <h3 className="font-mono text-xs uppercase tracking-wide text-ink-500">Guests in this episode</h3>
            <ul className="mt-2 grid gap-0.5 sm:grid-cols-2">
              {list.map((g) => (
                <li key={`${g.id}-${g.character}`}>
                  <Link href={personPath(g.id, g.name)} className="flex min-h-11 items-baseline justify-between gap-3 rounded-control px-2 py-1.5 hover:bg-hover">
                    <span className="truncate text-sm font-medium text-ink-0">{g.name}</span>
                    {g.character && <span className="shrink-0 truncate text-xs text-ink-500">{g.character}</span>}
                  </Link>
                </li>
              ))}
            </ul>
            <div className="mt-2 flex flex-wrap items-center gap-4">
              {!all && guests.length > SHOWN && (
                <button type="button" onClick={() => setAll(true)} className="text-sm font-medium text-ink-0 underline decoration-line-input underline-offset-4">
                  and {guests.length - SHOWN} more
                </button>
              )}
              {!free && (
                <button type="button" onClick={() => setOpen(false)} className="text-sm text-ink-500 underline decoration-line-input underline-offset-4 hover:text-ink-0">
                  Hide guests
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3 rounded-card bg-raised p-4 text-sm text-ink-400 ring-1 ring-inset ring-line">
            <EyeOff className="size-4 shrink-0" aria-hidden />
            <span className="min-w-0 flex-1">Guest roles stay hidden. One name can give a turn away.</span>
            <button type="button" onClick={() => setOpen(true)} disabled={!shield.ready} className="btn-secondary">
              Show guests
            </button>
          </div>
        ))}
    </section>
  );
}
