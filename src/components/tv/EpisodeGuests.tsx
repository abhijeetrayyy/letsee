"use client";

import { useState } from "react";
import { Shield } from "lucide-react";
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
      <h2 id="ep-cast" className="font-display text-2xl text-ink-0 sm:text-3xl">
        Who&apos;s in this episode
      </h2>
      {regulars.length > 0 && (
        <ul className="no-scrollbar -mx-gutter flex gap-3 overflow-x-auto px-gutter pb-1 sm:mx-0 sm:grid sm:grid-cols-6 sm:gap-x-4 sm:gap-y-5 sm:overflow-visible sm:px-0">
          {regulars.map((p) => (
            <li key={p.id} className="w-26 shrink-0 sm:w-auto">
              <Link href={personPath(p.id, p.name)} className="group block">
                <span className="block aspect-4/5 overflow-hidden rounded-control bg-hover">
                  {p.profile_path && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={`https://image.tmdb.org/t/p/w185${p.profile_path}`} alt="" loading="lazy" decoding="async" className="size-full object-cover object-[50%_20%]" />
                  )}
                </span>
                <strong className="mt-1.5 block text-sm font-semibold leading-tight text-ink-0 group-hover:underline group-hover:decoration-line-input">{p.name}</strong>
                {p.character && <span className="mt-0.5 block text-xs leading-snug text-ink-500">{p.character}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {guests.length > 0 &&
        (showGuests ? (
          <div className="rounded-card bg-raised p-4 ring-1 ring-inset ring-line">
            <h3 className="font-mono text-xs font-medium uppercase tracking-wider text-ink-500">Guests in this episode</h3>
            <ul className="mt-1 grid sm:grid-cols-2 sm:gap-x-8">
              {list.map((g) => (
                <li key={`${g.id}-${g.character}`}>
                  <Link href={personPath(g.id, g.name)} className="flex min-h-11 items-center justify-between gap-3 border-b border-line py-1.5 text-sm hover:bg-hover">
                    <span className="truncate font-medium text-ink-0">{g.name}</span>
                    {g.character && <span className="min-w-0 truncate text-right text-ink-500">{g.character}</span>}
                  </Link>
                </li>
              ))}
            </ul>
            <div className="mt-2 flex flex-wrap items-center gap-4">
              {!all && guests.length > SHOWN && (
                <button type="button" onClick={() => setAll(true)} className="inline-flex min-h-11 items-center text-sm font-medium text-accent underline-offset-4 hover:underline">
                  and {guests.length - SHOWN} more
                </button>
              )}
              {!free && (
                <button type="button" onClick={() => setOpen(false)} className="ml-auto inline-flex min-h-11 items-center text-sm font-medium text-accent underline-offset-4 hover:underline">
                  Hide guests
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-3 rounded-card bg-raised py-2 pl-3.5 pr-2 text-sm text-ink-400 ring-1 ring-inset ring-line">
            <Shield className="size-4.5 shrink-0 text-accent" aria-hidden />
            <span className="min-w-0 flex-1 text-pretty leading-snug">Guest roles stay hidden. One name can give a turn away.</span>
            <button type="button" onClick={() => setOpen(true)} disabled={!shield.ready} className="btn-secondary h-11 shrink-0 px-3.5 text-sm disabled:opacity-60">
              Show guests
            </button>
          </div>
        ))}
    </section>
  );
}
