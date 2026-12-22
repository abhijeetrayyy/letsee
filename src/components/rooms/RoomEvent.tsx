"use client";

import { Check, Clapperboard, Play, Shuffle } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import { chainDid, frameDid } from "@/lib/play/copy";
import { clockLabel, doneLabel, runtimeLabel, type RoomEvent } from "@/lib/rooms/events";
import { getPosterUrl } from "@/utils/imageUrl";
import { titlePath } from "@/utils/urls";
import { clock } from "./time";
import { EventHead, type Who } from "./RoomItems";

/**
 * A room event in the timeline (lib/rooms/events): tonight's film locked in,
 * an invitation to decide, a finished game, a nudge. Anything unrecognised
 * is drawn as the plain line it was sent with.
 */
const GAME_NAME = { frame: "Frame of the day", chain: "Cast chain", who: "Who said it?" } as const;

export default function RoomEventView({ event, fromMe, at, me, them }: { event: RoomEvent; fromMe: boolean; at: string; me: Who; them: Who }) {
  const who = fromMe ? me : them;
  const subject = fromMe ? "You" : them.username;

  if (event.kind === "tonight_locked") {
    const start = event.start ?? at;
    const done = doneLabel(start, event.runtime);
    return (
      <article aria-label={`Tonight, ${clockLabel(start)}: ${event.title.name}`}>
        <EventHead who={who.username} avatarUrl={who.avatarUrl} at={at}>
          <strong className="font-semibold text-ink-0">{subject}</strong> locked in tonight
        </EventHead>
        <Link href={titlePath(event.title.type, event.title.id, event.title.name)} data-theme="dark" className="flex items-center gap-3.5 rounded-card bg-page p-3 text-ink-0 transition-colors hover:bg-raised lg:p-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={getPosterUrl(event.title.poster, "w185")} alt="" loading="lazy" decoding="async" className="aspect-2/3 w-14 shrink-0 rounded-media bg-hover object-cover" />
          <span className="min-w-0">
            <span className="block font-mono text-xs uppercase tracking-wider text-ink-500">Tonight · {clockLabel(start)}</span>
            <span className="mt-0.5 block font-display text-2xl font-medium leading-tight">{event.title.name}</span>
            <span className="mt-1 block text-sm text-ink-400">
              {[`You and ${them.username}`, event.service, done ? `done ${done}` : runtimeLabel(event.runtime)].filter(Boolean).join(" · ")}
            </span>
          </span>
        </Link>
      </article>
    );
  }

  if (event.kind === "decide") {
    const posters = event.deck.slice(0, 3);
    return (
      <article>
        <EventHead who={who.username} avatarUrl={who.avatarUrl} at={at}>
          {fromMe ? (
            <>
              <strong className="font-semibold text-ink-0">You</strong> asked {them.username} to decide tonight
            </>
          ) : (
            <>
              <strong className="font-semibold text-ink-0">{them.username}</strong> wants to decide tonight with you
            </>
          )}
        </EventHead>
        <div className="flex flex-wrap items-center gap-3 rounded-card border border-line bg-raised p-3.5">
          <span aria-hidden className="flex shrink-0">
            {posters.map((c, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={`${c.type}:${c.id}`} src={getPosterUrl(c.poster, "w92")} alt="" loading="lazy" decoding="async" className={`aspect-2/3 w-10 rounded-media bg-hover object-cover ring-2 ring-raised ${i ? "-ml-4" : ""}`} />
            ))}
          </span>
          <span className="min-w-0 flex-1 basis-40 text-sm text-ink-400">
            {event.deck.length ? `${event.deck.length} titles from your lists` : "Twelve titles from your lists"}
            {event.start ? `, for around ${clockLabel(event.start)}` : ""}. The first yes you share wins.
          </span>
          <Link href={`/app/tonight/${event.session}`} className={`${fromMe ? "btn-secondary" : "btn-primary"} h-11 shrink-0 text-sm`}>
            <Shuffle className="size-4" aria-hidden />
            {fromMe ? "Open" : "Swipe"}
          </Link>
        </div>
      </article>
    );
  }

  if (event.kind === "game_result") {
    const did =
      event.score === null
        ? null
        : event.game === "frame"
          ? frameDid(event.score)
          : event.game === "chain"
            ? chainDid(event.score)
            : null;
    return (
      <article data-theme="dark" aria-label={`${GAME_NAME[event.game]}: ${subject}`} className="overflow-hidden rounded-card bg-page text-ink-0">
        <Sprockets />
        <div className="flex flex-col gap-3.5 p-4 lg:flex-row lg:items-center lg:gap-7 lg:px-5.5 lg:py-5">
          <div className="flex min-w-0 flex-1 flex-col gap-3.5">
            <div className="flex items-center gap-3">
              <Avatar src={who.avatarUrl} name={who.username} size={40} />
              <p className="min-w-0">
                <span className="block font-mono text-xs uppercase tracking-wider text-ink-500">
                  {GAME_NAME[event.game]} · {clock(at)}
                </span>
                <span className="block font-display text-2xl font-medium leading-tight">{did ? `${subject} ${did}` : event.text || `${subject} played`}</span>
              </p>
            </div>
            {event.game === "frame" && event.score !== null && (
              <ol aria-hidden className="grid w-full max-w-80 grid-cols-5 gap-1.5">
                {[1, 2, 3, 4, 5].map((clue) => (
                  <li key={clue} className={`grid h-9 place-items-center rounded-media ${clue === event.score ? "bg-action text-on-action" : "bg-raised ring-1 ring-inset ring-line-strong"}`}>
                    {clue === event.score && <Check className="size-4" strokeWidth={3} />}
                  </li>
                ))}
              </ol>
            )}
          </div>
          <div className="flex flex-col gap-2.5 lg:w-60 lg:shrink-0">
            <p className="text-sm text-ink-400">{event.game === "frame" ? "One frame, five clues. " : ""}{fromMe ? `The answer stays hidden from ${them.username} until they've played.` : "The answer stays hidden until you've played yours."}</p>
            {!fromMe && (
              <Link href={event.href} className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-inverse text-base font-semibold text-ink-900 transition-colors hover:bg-inverse-2 lg:h-11.5">
                <Play className="size-3.5 fill-current" aria-hidden />
                Your turn
              </Link>
            )}
          </div>
        </div>
      </article>
    );
  }

  if (event.kind === "nudge") {
    return (
      <p className="flex flex-wrap items-center justify-center gap-2 text-center text-sm text-ink-500">
        <Clapperboard className="size-4" aria-hidden />
        <span>
          {fromMe ? "You" : them.username}: {event.text}
        </span>
        {event.href && (
          <Link href={event.href} className="font-medium text-ink-0 underline decoration-line-input underline-offset-4">
            {event.label ?? "Open"}
          </Link>
        )}
      </p>
    );
  }

  // Something this version doesn't know how to draw: the words it was sent with.
  return event.text ? (
    <p className="text-center text-sm text-ink-500">
      {fromMe ? "You" : them.username}: {event.text}
    </p>
  ) : null;
}

/** The edge of a strip of film, over a game's card. */
function Sprockets() {
  return (
    <span aria-hidden className="flex h-4 items-center justify-between overflow-hidden bg-raised px-3">
      {Array.from({ length: 22 }, (_, i) => (
        <span key={i} className={`h-1.75 w-4 shrink-0 rounded-xs bg-active ${i > 12 ? "hidden lg:block" : ""}`} />
      ))}
    </span>
  );
}
