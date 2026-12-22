"use client";

import { Fragment } from "react";
import Avatar from "@components/ui/Avatar";
import { dayShort } from "@/lib/play/date";
import { faceUrl } from "@/lib/play/images";
import type { ChainPerson, ChainPuzzle } from "@/lib/play/types";
import type { CardViewing, Tonight, YearCard } from "@/utils/yearCard";
import { getPosterUrl } from "@/utils/imageUrl";
import { FACE } from "./parts";

/**
 * Play's pictures (boards Play, PlayPhone): each game drawn from what it is
 * really about today — the take you'd be asked, the two actors, the posters
 * you've saved — and as an empty outline where there is nothing real to show.
 * All of them stand beside words that say the same, so they are hidden from a
 * screen reader by whoever places them.
 */

type Face = { username: string; avatarUrl: string | null };

const DASHED = "border border-dashed border-line-input";

/* ── Who said it? ──────────────────────────────────────────────────────── */

/** A take nobody has signed, and the faces it could belong to. */
export function WhoArt({ quote, faces }: { quote: string | null; faces: Face[] }) {
  return (
    <div className="flex h-full flex-col justify-between gap-3.5 px-7 pb-5.5 pt-7">
      {quote ? (
        <p className="line-clamp-4 font-display text-2xl italic leading-tight text-ink-0">&ldquo;{quote}&rdquo;</p>
      ) : (
        <span className="flex flex-col gap-3">
          <span className="block h-8 font-display text-7xl leading-none text-accent">&ldquo;</span>
          <span className="h-2.5 w-11/12 rounded-full bg-hover" />
          <span className="h-2.5 w-3/5 rounded-full bg-hover" />
        </span>
      )}
      <div className="flex items-center gap-2">
        {[0, 1, 2, 3].map((i) =>
          faces[i] ? <Avatar key={i} src={faces[i].avatarUrl} name={faces[i].username} size={40} /> : faces.length ? null : <span key={i} className={`size-10 rounded-full ${DASHED}`} />,
        )}
        <span className="ml-1.5 font-display text-3xl leading-none text-accent">?</span>
      </div>
    </div>
  );
}

export function WhoThumb({ faces }: { faces: Face[] }) {
  return (
    <span className="grid grid-cols-2 gap-1">
      {[0, 1, 2, 3].map((i) =>
        faces[i] ? (
          <Avatar key={i} src={faces[i].avatarUrl} name={faces[i].username} size={30} />
        ) : (
          <span key={i} className={`grid size-7.5 place-items-center rounded-full font-display text-base leading-none text-accent ${DASHED}`}>{i === 3 ? "?" : ""}</span>
        ),
      )}
    </span>
  );
}

/* ── Cast chain ────────────────────────────────────────────────────────── */

function Portrait({ person, className }: { person: ChainPerson; className: string }) {
  const src = faceUrl(person.profile);
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} alt="" loading="lazy" className={`shrink-0 rounded-full bg-hover ${FACE} ${className}`} /> : <span className={`shrink-0 rounded-full bg-hover ${className}`} />;
}

/** The two actors, and the empty places between them. */
export function ChainArt({ chain }: { chain: ChainPuzzle }) {
  const slots = ["h-10 w-7 rounded-media xl:h-12.5 xl:w-8.5", "size-8 rounded-full xl:size-10", "h-10 w-7 rounded-media xl:h-12.5 xl:w-8.5"];
  const dash = <span className="mx-0.75 h-0 flex-1 border-t-2 border-dashed border-line-input" />;
  return (
    <div className="flex h-full flex-col justify-center gap-3 px-5 xl:px-7">
      <div className="flex items-center">
        <Portrait person={chain.from} className="size-14 ring-2 ring-ink-0 xl:size-21" />
        {slots.map((s, i) => (
          <Fragment key={i}>
            {dash}
            <span className={`shrink-0 ${DASHED} ${s}`} />
          </Fragment>
        ))}
        {dash}
        <Portrait person={chain.to} className="size-14 ring-2 ring-ink-0 xl:size-21" />
      </div>
      <div className="flex items-baseline justify-between gap-3 text-sm font-semibold leading-tight text-ink-0">
        <span className="min-w-0">{chain.from.name}</span>
        <span className="hidden shrink-0 font-mono text-xs font-medium uppercase tracking-wide text-ink-500 xl:block">Film · actor · film</span>
        <span className="min-w-0 text-right">{chain.to.name}</span>
      </div>
    </div>
  );
}

export function ChainThumb({ chain }: { chain: ChainPuzzle }) {
  return (
    <span className="relative block size-16">
      <Portrait person={chain.from} className="absolute left-0 top-0 size-10 ring-2 ring-raised" />
      <Portrait person={chain.to} className="absolute bottom-0 right-0 size-10 ring-2 ring-raised" />
    </span>
  );
}

/* ── Decide tonight ────────────────────────────────────────────────────── */

function Leaf({ url, size, className }: { url?: string; size: "w154" | "w342"; className: string }) {
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={getPosterUrl(url, size)} alt="" loading="lazy" decoding="async" className={`absolute rounded-media bg-hover object-cover ${className}`} />
  ) : (
    <span className={`absolute rounded-media border border-line-strong bg-hover ${className}`} />
  );
}

function NameTag({ person, says, className }: { person: Face; says: string; className: string }) {
  return (
    <span className={`absolute bottom-4 flex max-w-32 items-center gap-1.5 rounded-full border border-line-strong bg-page/85 py-1 pl-1 pr-2.5 text-xs text-ink-0 ${className}`}>
      <Avatar src={person.avatarUrl} name={person.username} size={22} />
      <span className="truncate">{says}</span>
    </span>
  );
}

/** Three of the titles you've saved, and the two of you who'd be choosing. */
export function DecideArt({ posters, you, partner }: { posters: string[]; you: Face | null; partner: Face | null }) {
  const [front, left, right] = posters;
  return (
    <div className="relative h-full overflow-hidden">
      <Leaf url={left} size="w154" className={`left-1/2 top-10 -ml-37.5 h-39 w-26 -rotate-10 ${left ? "opacity-75" : ""}`} />
      <Leaf url={right} size="w154" className={`left-1/2 top-10 ml-11.5 h-39 w-26 rotate-10 ${right ? "opacity-75" : ""}`} />
      <Leaf url={front} size="w342" className="left-1/2 top-5.5 -ml-15 h-45 w-30 shadow-2xl" />
      {you && <NameTag person={you} says="you" className="right-1/2 mr-13" />}
      {partner && <NameTag person={partner} says={partner.username} className="left-1/2 ml-12.5" />}
    </div>
  );
}

export function DecideThumb({ posters }: { posters: string[] }) {
  return (
    <span className="relative block h-18 w-16">
      <Leaf url={posters[1]} size="w154" className="left-0.5 top-1.5 h-15 w-10 -rotate-9" />
      <Leaf url={posters[0]} size="w154" className="right-0.5 top-1 h-15 w-10 rotate-7 shadow-lg" />
    </span>
  );
}

/* ── This year ─────────────────────────────────────────────────────────── */

const BLANK = Array.from({ length: 25 }, (_, index) => ({ index, centre: index === 12, by: null }));

/** The year card, small: what filled it, and the lines drawn through. */
export function YearGrid({ card, tonight, four, className }: { card: YearCard | null; tonight: Tonight | null; four: number; className: string }) {
  const target = new Set(tonight?.fills.map((s) => s.index) ?? []);
  return (
    <div className={`grid shrink-0 grid-cols-5 ${className}`}>
      {(card?.squares ?? BLANK).map((s) => (
        <span key={s.index} className="relative aspect-square">
          {s.by ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={getPosterUrl(s.by.imageUrl, "w92")} alt="" loading="lazy" decoding="async" className="size-full rounded-media bg-hover object-cover" />
          ) : s.centre ? (
            <span className="grid size-full place-items-center rounded-media bg-inverse font-mono text-xs font-medium text-ink-900">{four || ""}</span>
          ) : (
            <span className={`block size-full rounded-media border border-dashed ${target.has(s.index) ? "border-accent" : "border-line-input"}`} />
          )}
          {card?.rows.includes(Math.floor(s.index / 5)) && <span className="absolute -inset-x-0.75 top-1/2 z-10 h-0.75 -translate-y-1/2 bg-accent" />}
          {card?.cols.includes(s.index % 5) && <span className="absolute -inset-y-0.75 left-1/2 z-10 w-0.75 -translate-x-1/2 bg-accent" />}
        </span>
      ))}
    </div>
  );
}

const PLACE: Record<CardViewing["place"], string> = { home: " · at home", cinema: " · at the cinema", other: "" };

/**
 * The last three stubs, one on another, newest on top. Before there are any,
 * the same three tickets with nothing printed on them.
 */
export function StubPile({ stubs, small = false, className = "" }: { stubs: CardViewing[]; small?: boolean; className?: string }) {
  const paper = ["bg-ink-400 -rotate-8", "bg-inverse-2 rotate-5", "bg-inverse shadow-2xl"];
  const place = small
    ? ["left-1.5 right-2.5 top-[12%] h-13", "left-1 right-1.5 top-[27%] h-13", "inset-x-0 top-[47%] h-16"]
    : ["left-2.5 right-2.5 top-7.5 h-19.5", "left-1 right-2 top-20.5 h-19.5", "inset-x-0 top-35 h-22"];
  const pile = [stubs[2], stubs[1], stubs[0]];
  return (
    <div className={`relative shrink-0 ${className}`}>
      {pile.map((s, i) => {
        const front = i === 2;
        return (
          <span key={i} className={`absolute flex overflow-hidden rounded-control text-ink-900 ${paper[i]} ${place[i]}`}>
            <span className={`flex min-w-0 flex-1 flex-col justify-center gap-0.5 ${small ? "px-2.5" : "px-3.5"}`}>
              {s ? (
                <>
                  <span className="truncate font-mono text-xs uppercase text-ink-900/70">
                    {dayShort(s.watchedOn)}
                    {front && !small ? PLACE[s.place] : ` ${s.watchedOn.slice(0, 4)}`}
                  </span>
                  <span className={`truncate font-display leading-tight ${front && !small ? "text-2xl" : "text-base"}`}>{s.itemName}</span>
                </>
              ) : (
                <>
                  <span className="h-1.5 w-2/5 rounded-full bg-ink-900/20" />
                  <span className="mt-1 h-2.5 w-3/4 rounded-full bg-ink-900/20" />
                </>
              )}
            </span>
            <span className={`grid shrink-0 place-items-center border-l-2 border-dashed border-ink-900/20 font-mono text-xs uppercase text-ink-900/70 [writing-mode:vertical-rl] ${small ? "w-7.5" : "w-11"}`}>
              {front ? "letsee" : ""}
            </span>
          </span>
        );
      })}
    </div>
  );
}
