"use client";

import { useState } from "react";
import useSWR from "swr";
import { Check, Heart, Lock, Plus, Quote as QuoteIcon, Send } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import FilmStill from "@components/rooms/FilmStill";
import { clock, watchedLabel } from "@components/rooms/time";
import { filmLine, useFilm } from "@components/rooms/useFilm";
import { useSpoilerShield } from "@components/tv/useSpoilerShield";
import { useInView } from "@/hooks/useInView";
import type { Message } from "@components/rooms/useThread";
import type { Pass, Together } from "@/lib/db/rooms";
import { epKey, episodeLabel, reached } from "@/lib/logging/episodes";
import { reactionOf, type EpisodeRef } from "@/lib/people/reactions";
import { quoteOf, type Quote } from "@/lib/rooms/events";
import { getPosterUrl } from "@/utils/imageUrl";
import { titlePath } from "@/utils/urls";
import { swrFetcher } from "@/utils/swrFetcher";

/**
 * The pieces of a room's timeline (boards People, RoomPhone): a message, an
 * episode note that stays closed past your place, a film you logged together,
 * a film one of you passed the other. Room events (tonight locked, an
 * invitation, a game) are `RoomEventView`.
 *
 * The room is white on a computer and paper on a phone, so what sits on it is
 * paper there and white here: `lg:bg-page` beside `bg-raised`.
 */
export type Who = { username: string; avatarUrl: string | null };

function Foot({ message, mine, showTime, onRetry }: { message: Message; mine: boolean; showTime: boolean; onRetry: (m: Message) => void }) {
  if (message.failed) {
    return (
      <button type="button" onClick={() => onRetry(message)} className="min-h-11 px-1.5 text-xs text-danger underline underline-offset-2">
        Not sent. Try again
      </button>
    );
  }
  if (message.pending) return <span className="px-1.5 font-mono text-xs text-ink-500">Sending…</span>;
  if (!showTime) return null;
  return (
    <span className="px-1.5 font-mono text-xs tabular-nums text-ink-500">
      {clock(message.created_at)}
      {mine && message.is_read && " · read"}
    </span>
  );
}

/** The take a reply answers, above the reply. On your own dark bubble its ink is the bubble's. */
export function QuoteBlock({ quote, mine = false }: { quote: Quote; mine?: boolean }) {
  return (
    <span className={`mb-2 block border-l-2 pl-3 text-sm leading-snug ${mine ? "border-ink-600 text-ink-700" : "border-line-input text-ink-400"}`}>
      <span className={`font-medium ${mine ? "text-ink-900" : "text-ink-300"}`}>
        {quote.author}
        {quote.title ? ` on ${quote.title}` : ""}
      </span>
      : <span className="font-display italic">&ldquo;{quote.text}&rdquo;</span>
      {quote.href && (
        <>
          {" "}
          <Link href={quote.href} className="underline decoration-line-input underline-offset-4 hover:decoration-current">
            Full take
          </Link>
        </>
      )}
    </span>
  );
}

/** A message: yours black at the right, theirs with their face at the left on the last of a run. */
export function Bubble({ message, mine, them, showTime, onRetry }: { message: Message; mine: boolean; them: Who; showTime: boolean; onRetry: (m: Message) => void }) {
  const quote = quoteOf(message.metadata);
  const words = (
    <div className={`flex min-w-0 flex-col gap-0.5 ${mine ? "max-w-4/5 items-end lg:max-w-7/10" : "items-start"}`}>
      <div
        className={`max-w-full rounded-2xl px-3.5 py-2 text-base leading-snug lg:px-4 lg:py-2.5 ${
          mine ? "rounded-br-md bg-inverse text-ink-900" : "rounded-bl-md border border-line bg-raised text-ink-0 lg:border-transparent lg:bg-page"
        } ${message.pending ? "opacity-70" : ""} ${message.failed ? "ring-1 ring-danger" : ""}`}
      >
        {quote && <QuoteBlock quote={quote} mine={mine} />}
        {message.content && <p className="whitespace-pre-wrap wrap-break-word">{message.content}</p>}
      </div>
      <Foot message={message} mine={mine} showTime={showTime} onRetry={onRetry} />
    </div>
  );
  if (mine) return <div className="flex justify-end">{words}</div>;
  return (
    <div className="flex max-w-17/20 items-end gap-2 lg:max-w-3/4 lg:gap-2.5">
      {showTime ? <Avatar src={them.avatarUrl} name={them.username} size={28} /> : <span aria-hidden className="w-7 shrink-0" />}
      {words}
    </div>
  );
}

/**
 * An episode note (lib/people/reactions), as the board draws a series in a
 * room: the show, then a row for the episode — its words, or a closed row
 * until you've reached it. Your own ticks decide, from the same cache as the
 * series page, or turning the spoiler shield off (`useSpoilerShield`). Closed
 * while either is still loading, so it never flashes open, with an honest
 * "Show anyway". Notes on one show in a row share the show's heading.
 */
export function NoteEvent({
  message,
  mine,
  them,
  joined,
  several,
  showTime,
  onRetry,
}: {
  message: Message;
  mine: boolean;
  them: Who;
  /** The item above is a note on the same show by the same person. */
  joined: boolean;
  /** The item below is another. */
  several: boolean;
  showTime: boolean;
  onRetry: (m: Message) => void;
}) {
  const note = reactionOf(message.metadata) as EpisodeRef & { text: string };
  const shield = useSpoilerShield();
  const { data } = useSWR<{ episodes?: { season_number: number; episode_number: number }[] }>(mine ? null : `/api/watched-episodes?showId=${note.show_id}`, swrFetcher, {
    revalidateOnFocus: false,
  });
  const [peek, setPeek] = useState(false);
  const watched = new Set((data?.episodes ?? []).map((r) => epKey(r.season_number, r.episode_number)));
  const caughtUp = !!data && reached(watched, note.s, note.e);
  const open = mine || peek || caughtUp || (shield.ready && !shield.on);
  const ep = episodeLabel(note);
  const href = titlePath("tv", note.show_id, note.show_name);
  return (
    <article aria-label={`${mine ? "Your" : `${them.username}'s`} note on ${note.show_name}, ${ep}`} className="flex flex-col gap-1">
      <div className={`overflow-hidden rounded-card border border-line bg-raised ${message.pending ? "opacity-70" : ""}`}>
        {!joined && (
          <Link href={href} className="flex items-center gap-3 border-b border-line p-3 transition-colors hover:bg-hover lg:gap-3.5 lg:px-4.5 lg:py-3.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={getPosterUrl(note.show_image, "w92")} alt="" loading="lazy" decoding="async" className="aspect-2/3 w-10 shrink-0 rounded-media bg-hover object-cover" />
            <span className="min-w-0 flex-1">
              <span className="block text-base font-semibold leading-snug text-ink-0">
                {mine ? "You" : them.username} left {several ? "notes" : "a note"} on {note.show_name}
              </span>
              <span className="block text-sm text-ink-500">{mine ? `Closed for ${them.username} until they get there.` : several ? "Each opens as you reach it." : "It opens as you reach it."}</span>
            </span>
            <span className="hidden shrink-0 text-sm font-medium text-accent lg:block">Open the series</span>
          </Link>
        )}
        <div className="p-3 lg:px-4.5 lg:py-4">
          {open ? (
            <>
              <p className="font-mono text-xs uppercase tracking-wider text-accent">
                {ep}
                {!mine && caughtUp && " · you've seen it"}
              </p>
              <p className="mt-0.5 whitespace-pre-wrap font-display text-lg leading-snug text-ink-0 wrap-break-word">&ldquo;{note.text}&rdquo;</p>
            </>
          ) : (
            <div className="flex items-center gap-2.5 rounded-control bg-page p-2.5">
              <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-active text-ink-400">
                <Lock className="size-3.5" />
              </span>
              <span className="min-w-0 flex-1 leading-snug">
                <span className="block text-sm font-medium text-ink-0">{ep}</span>
                <span className="block text-sm text-ink-500">Opens when you log it</span>
              </span>
              <button type="button" onClick={() => setPeek(true)} className="min-h-11 shrink-0 px-1 text-sm font-medium text-ink-400 underline decoration-line-input underline-offset-4 hover:text-ink-0">
                Show anyway
              </button>
            </div>
          )}
        </div>
      </div>
      <span className={mine ? "text-right" : ""}>
        <Foot message={message} mine={mine} showTime={showTime} onRetry={onRetry} />
      </span>
    </article>
  );
}

/** Who did it, and when: the line over an event card. */
export function EventHead({ who, avatarUrl, children, at }: { who: string; avatarUrl: string | null; children: React.ReactNode; at: string }) {
  return (
    <div className="mb-2 flex items-center gap-2 text-sm text-ink-400">
      <Avatar src={avatarUrl} name={who} size={24} />
      <span className="min-w-0 flex-1">{children}</span>
      <span className="shrink-0 font-mono text-xs tabular-nums text-ink-500">{clock(at)}</span>
    </div>
  );
}

function loggedThatDay(t: Together): boolean {
  const d = new Date(t.at);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` === t.watchedOn;
}

/**
 * A film you logged with them: its poster on a phone, a still on a computer,
 * and what each of you said about it for the other to read. Their words can
 * be quoted in a reply.
 */
export function TogetherEvent({ together, person, me, onQuote }: { together: Together; person: Who; me: Who; onQuote: (q: Quote) => void }) {
  const { ref, inView } = useInView<HTMLDivElement>("300px");
  const film = useFilm(together, inView);
  const { mine, theirs } = together.words ?? { mine: null, theirs: null };
  const line = [filmLine(film, false), loggedThatDay(together) ? null : `watched ${watchedLabel(together.watchedOn)}`].filter(Boolean).join(" · ");
  const words = (text: string, by: string) => (
    <span className="block font-display text-lg leading-snug text-ink-300 lg:text-xl">
      &ldquo;{text}&rdquo; <span className="font-sans text-sm text-ink-500">{by}</span>
    </span>
  );
  return (
    <div ref={ref}>
      <EventHead who={me.username} avatarUrl={me.avatarUrl} at={together.at}>
        <strong className="font-semibold text-ink-0">You</strong> logged a {together.itemType === "tv" ? "series" : "film"} with {person.username}
      </EventHead>
      <Link
        href={titlePath(together.itemType, together.itemId, together.itemName)}
        className="flex gap-3 overflow-hidden rounded-card border border-line bg-raised p-3 transition-colors hover:bg-hover lg:gap-0 lg:p-0"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={getPosterUrl(together.imageUrl, "w185")} alt="" loading="lazy" decoding="async" className="aspect-2/3 w-16 shrink-0 self-start rounded-media bg-hover object-cover lg:hidden" />
        <span className="relative hidden min-h-39 w-60 shrink-0 lg:block">
          <FilmStill film={film} poster={together.imageUrl} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1.5 lg:gap-2 lg:px-5 lg:py-4">
          <strong className="text-base font-semibold leading-snug text-ink-0 lg:text-lg">{together.itemName}</strong>
          {theirs && words(theirs, person.username)}
          {mine && words(mine, "you")}
          {line && <span className="text-sm text-ink-500">{line}</span>}
        </span>
      </Link>
      {theirs && (
        <button type="button" onClick={() => onQuote({ text: theirs, author: person.username, title: together.itemName, href: null })} className="btn-ghost mt-1 min-h-11 text-sm">
          <QuoteIcon className="size-4" aria-hidden />
          Reply to what {person.username} said
        </button>
      )}
    </div>
  );
}

/** A title card as a pass: the recorded pass when there is one, else the card itself. */
export function cardAsPass(m: Message, me: string, recorded: Pass | undefined): Pass {
  if (recorded) return { ...recorded, note: m.content?.trim() || recorded.note };
  const meta = m.metadata ?? {};
  return {
    id: -1,
    fromMe: m.sender_id === me,
    itemId: meta.media_id ?? "",
    itemType: meta.media_type === "tv" ? "tv" : "movie",
    itemName: meta.media_name || "a title",
    imageUrl: meta.media_image || null,
    note: m.content?.trim() || null,
    at: m.created_at,
    watchedAt: null,
    dismissedAt: null,
  };
}

/**
 * A pass, big, with what you can do about it (boards People, RoomPhone): the
 * film's still with the poster over its edge, the line that came with it,
 * then **Watch later** (the Mark sheet) and **Say thanks**. Yours to them
 * says where it stands, with **Unsend** while they haven't watched it.
 *
 * Once it's been watched or set aside it's history: a small card.
 */
export function PassEvent({
  pass,
  person,
  me,
  withState = true,
  thanked,
  onWatchLater,
  onThank,
  onUnsend,
}: {
  pass: Pass;
  person: Who;
  me: Who;
  withState?: boolean;
  thanked: boolean;
  onWatchLater: (p: Pass) => void;
  onThank: (p: Pass) => void;
  onUnsend: ((p: Pass) => void) | null;
}) {
  const { ref, inView } = useInView<HTMLElement>("300px");
  const film = useFilm(pass, inView);
  const name = person.username;
  const over = !!pass.watchedAt || (!!pass.dismissedAt && !pass.fromMe);
  const state = pass.watchedAt ? (pass.fromMe ? `${name} watched it` : "You watched it") : over ? "Set aside" : pass.fromMe ? `${name} hasn't watched it yet` : null;
  const href = titlePath(pass.itemType, pass.itemId, pass.itemName);
  const line = filmLine(film);
  const giver = pass.fromMe ? "you" : name;

  return (
    <article ref={ref} aria-label={pass.fromMe ? `You passed ${name} ${pass.itemName}` : `${name} passed you ${pass.itemName}`}>
      <EventHead who={pass.fromMe ? me.username : name} avatarUrl={pass.fromMe ? me.avatarUrl : person.avatarUrl} at={pass.at}>
        {pass.fromMe ? (
          <>
            <strong className="font-semibold text-ink-0">You</strong> passed {name} a {pass.itemType === "tv" ? "series" : "film"}
          </>
        ) : (
          <>
            <strong className="font-semibold text-ink-0">{name}</strong> passed you a {pass.itemType === "tv" ? "series" : "film"}
          </>
        )}
      </EventHead>

      {over ? (
        <Link href={href} className="flex items-center gap-3 rounded-card border border-line bg-raised p-3 transition-colors hover:bg-hover">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={getPosterUrl(pass.imageUrl, "w92")} alt="" loading="lazy" decoding="async" className="aspect-2/3 w-12 shrink-0 rounded-media bg-hover object-cover" />
          <span className="min-w-0 flex-1">
            <span className="block text-base font-semibold leading-snug text-ink-0">{pass.itemName}</span>
            {pass.note && <span className="block font-display text-base italic leading-snug text-ink-400">&ldquo;{pass.note}&rdquo;</span>}
            {withState && state && (
              <span className="mt-0.5 flex items-center gap-1.5 text-sm text-ink-500">
                {pass.watchedAt && <Check className="size-3.5 text-accent" aria-hidden />}
                {state}
              </span>
            )}
          </span>
        </Link>
      ) : (
        <div className="overflow-hidden rounded-card border border-line bg-raised shadow-md lg:grid lg:grid-cols-[minmax(0,6fr)_minmax(0,7fr)]">
          <div className="relative h-43 lg:h-auto lg:min-h-75">
            <Link href={href} tabIndex={-1} aria-hidden className="absolute inset-0">
              <FilmStill film={film} poster={pass.imageUrl} />
              <span data-theme="dark" className="absolute inset-0 bg-linear-to-t from-page/50 to-transparent to-55% lg:hidden" />
            </Link>
            <span data-theme="dark" className="pointer-events-none absolute left-3 top-3 inline-flex h-7 items-center gap-1.5 rounded-full bg-page/80 px-3 font-mono text-xs uppercase tracking-wider text-ink-0">
              <Send className="size-3" aria-hidden />
              {pass.fromMe ? `Your pass to ${name}` : `A pass from ${name}`}
            </span>
          </div>
          <div className="flex min-w-0 flex-col gap-3.5 px-3.5 pb-3.5 lg:justify-center lg:gap-4 lg:px-6 lg:py-5.5">
            <Link href={href} className="group relative -mt-11 flex items-end gap-3 lg:mt-0 lg:gap-3.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={getPosterUrl(pass.imageUrl, "w185")}
                alt=""
                loading="lazy"
                decoding="async"
                className="aspect-2/3 w-20.5 shrink-0 rounded-media bg-hover object-cover shadow-lg ring-3 ring-raised lg:w-17 lg:ring-0"
              />
              <span className="min-w-0 pb-1">
                <span className="block font-display text-2xl font-medium leading-tight text-ink-0 group-hover:underline group-hover:decoration-line-input group-hover:underline-offset-4 lg:text-3xl">{pass.itemName}</span>
                {line && <span className="mt-0.5 block font-mono text-xs text-ink-500">{line}</span>}
              </span>
            </Link>
            {pass.note && (
              <blockquote className="flex flex-col gap-1 rounded-card bg-page px-4 py-3.5">
                <p className="font-display text-2xl italic leading-tight text-ink-0 text-pretty">&ldquo;{pass.note}&rdquo;</p>
                <footer className="text-sm text-ink-500">{giver}, with the pass</footer>
              </blockquote>
            )}
            {pass.fromMe ? (
              withState && (
                <div className="flex min-h-11 items-center gap-2">
                  <span className="min-w-0 flex-1 text-sm text-ink-500">{state}</span>
                  {onUnsend && (
                    <button type="button" onClick={() => onUnsend(pass)} className="btn-secondary h-11 text-sm">
                      Unsend
                    </button>
                  )}
                </div>
              )
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => onWatchLater(pass)} className="btn-primary h-12 px-3 text-base lg:h-11.5">
                  <Plus className="size-4.5" aria-hidden />
                  Watch later
                </button>
                <button
                  type="button"
                  onClick={() => onThank(pass)}
                  disabled={thanked}
                  className={`inline-flex h-12 items-center justify-center gap-2 rounded-full bg-raised px-3 text-base font-semibold ring-1 ring-inset transition-colors lg:h-11.5 ${thanked ? "text-accent ring-accent" : "text-ink-0 ring-line-strong hover:bg-hover"}`}
                >
                  <Heart className={`size-4.5 ${thanked ? "fill-current" : ""}`} aria-hidden />
                  {thanked ? "Thanked" : "Say thanks"}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </article>
  );
}
