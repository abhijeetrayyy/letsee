"use client";

import { Clapperboard, Gamepad2, Shuffle } from "lucide-react";
import Link from "@components/ui/AppLink";
import Faces from "@components/ds/Faces";
import { chainDid, frameDid } from "@/lib/play/copy";
import { clockLabel, doneLabel, runtimeLabel, type RoomEvent } from "@/lib/rooms/events";
import { getPosterUrl } from "@/utils/imageUrl";
import { titlePath } from "@/utils/urls";
import { EventHead } from "./RoomItems";

/**
 * A room event in the timeline (lib/rooms/events): tonight's film locked in,
 * an invitation to decide, a finished game, a nudge. Anything unrecognised
 * is drawn as the plain line it was sent with.
 */
type Who = { username: string; avatarUrl: string | null };

const GAME_NAME = { frame: "Frame of the day", chain: "Cast chain", who: "Who said it?" } as const;

export default function RoomEventView({ event, fromMe, at, me, them }: { event: RoomEvent; fromMe: boolean; at: string; me: Who; them: Who }) {
  const who = fromMe ? me : them;
  const subject = fromMe ? "You" : them.username;

  if (event.kind === "tonight_locked") {
    const start = event.start ?? at;
    const done = doneLabel(start, event.runtime);
    return (
      <article aria-label={`Tonight, ${clockLabel(start)}: ${event.title.name}`} className="my-2">
        <EventHead who={who.username} avatarUrl={who.avatarUrl} at={at}>
          <strong className="font-semibold text-ink-0">{subject}</strong> locked in tonight
        </EventHead>
        <Link href={titlePath(event.title.type, event.title.id, event.title.name)} className="flex gap-3 rounded-card bg-inverse p-3 text-ink-900 transition-opacity hover:opacity-95">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={getPosterUrl(event.title.poster, "w185")} alt="" loading="lazy" decoding="async" className="aspect-2/3 w-14 shrink-0 rounded-media object-cover" />
          <span className="min-w-0">
            <span className="block font-mono text-xs uppercase tracking-wider opacity-70">Tonight · {clockLabel(start)}</span>
            <span className="mt-1 block font-display text-xl leading-snug">{event.title.name}</span>
            <span className="mt-1 block text-sm opacity-80">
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
      <article className="my-2">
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
        <div className="flex items-center gap-3 rounded-card border border-line-strong bg-raised p-3">
          <span aria-hidden className="flex shrink-0">
            {posters.map((c, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={`${c.type}:${c.id}`} src={getPosterUrl(c.poster, "w92")} alt="" loading="lazy" decoding="async" className={`aspect-2/3 w-10 rounded-media bg-hover object-cover ring-2 ring-raised ${i ? "-ml-4" : ""}`} />
            ))}
          </span>
          <span className="min-w-0 flex-1 text-sm text-ink-400">
            {event.deck.length ? `${event.deck.length} titles from your lists` : "Twelve titles from your lists"}
            {event.start ? `, for around ${clockLabel(event.start)}` : ""}. The first yes you share wins.
          </span>
          <Link href={`/app/tonight/${event.session}`} className="btn-primary min-h-11 shrink-0">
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
      <article className="my-2">
        <EventHead who={who.username} avatarUrl={who.avatarUrl} at={at}>
          <span className="inline-flex items-center gap-1.5">
            <Gamepad2 className="size-3.5 text-ink-500" aria-hidden />
            {GAME_NAME[event.game]}
          </span>
        </EventHead>
        <div className="flex items-center gap-3 rounded-card border border-line-strong bg-raised p-3">
          <Faces people={[who]} size={32} />
          <p className="min-w-0 flex-1 text-sm text-ink-300">
            {did ? (
              <>
                <strong className="font-semibold text-ink-0">{subject}</strong> {did}.
              </>
            ) : (
              event.text || `${subject} played ${GAME_NAME[event.game]}.`
            )}
            <span className="mt-0.5 block text-xs text-ink-500">No film names in here, so it stays a surprise.</span>
          </p>
          {!fromMe && (
            <Link href={event.href} className="btn-secondary min-h-11 shrink-0">
              Your turn
            </Link>
          )}
        </div>
      </article>
    );
  }

  if (event.kind === "nudge") {
    return (
      <p className="my-3 flex flex-wrap items-center justify-center gap-2 text-center text-sm text-ink-500">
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
    <p className="my-3 text-center text-sm text-ink-500">
      {fromMe ? "You" : them.username}: {event.text}
    </p>
  ) : null;
}
