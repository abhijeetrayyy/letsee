"use client";

import { useState } from "react";
import useSWR from "swr";
import { Heart, Lock, Plus, Quote as QuoteIcon, Send, Tv } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import { useSpoilerShield } from "@components/tv/useSpoilerShield";
import type { Message } from "@components/rooms/useThread";
import type { Pass, Together } from "@/lib/db/rooms";
import { epKey, episodeLabel, reached } from "@/lib/logging/episodes";
import { reactionOf, type EpisodeRef } from "@/lib/people/reactions";
import { quoteOf, type Quote } from "@/lib/rooms/events";
import { getPosterUrl } from "@/utils/imageUrl";
import { titlePath } from "@/utils/urls";
import { swrFetcher } from "@/utils/swrFetcher";
import { watchedLabel } from "@components/rooms/time";

/**
 * The pieces of a room's timeline (boards RoomPhone, RoomAman, RoomNeha):
 * a message, an episode note that stays closed past your place, a viewing
 * you shared, a film one of you passed the other. Room events (tonight
 * locked, a nudge, a game) are `RoomEventView`.
 */

const time = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }).toLowerCase();

function Foot({ message, mine, showTime, onRetry }: { message: Message; mine: boolean; showTime: boolean; onRetry: (m: Message) => void }) {
  if (message.failed) {
    return (
      <button type="button" onClick={() => onRetry(message)} className="mt-1 min-h-11 px-1 text-xs text-danger underline underline-offset-2">
        Not sent. Try again
      </button>
    );
  }
  if (message.pending) return <span className="mt-1 px-1 text-xs text-ink-600">Sending…</span>;
  if (!showTime) return null;
  return (
    <span className="mb-2 mt-1 px-1 text-xs text-ink-600">
      {time(message.created_at)}
      {mine && message.is_read && " · Read"}
    </span>
  );
}

function bubbleClass(message: Message, mine: boolean) {
  return `rounded-card px-3.5 py-2 text-base leading-relaxed ${mine ? "bg-active text-ink-0" : "bg-raised text-ink-300 ring-1 ring-inset ring-line"} ${
    message.pending ? "opacity-70" : ""
  } ${message.failed ? "ring-1 ring-danger" : ""}`;
}

/** The take a reply answers, above the reply. */
export function QuoteBlock({ quote }: { quote: Quote }) {
  return (
    <span className="mb-2 block border-l-2 border-line-input pl-3 text-sm leading-snug text-ink-400">
      <span className="font-medium text-ink-300">
        {quote.author}
        {quote.title ? ` on ${quote.title}` : ""}
      </span>
      : <span className="font-display italic">&ldquo;{quote.text}&rdquo;</span>
      {quote.href && (
        <>
          {" "}
          <Link href={quote.href} className="text-ink-500 underline decoration-line-input underline-offset-4 hover:text-ink-0">
            Full take
          </Link>
        </>
      )}
    </span>
  );
}

export function Bubble({ message, mine, showTime, onRetry }: { message: Message; mine: boolean; showTime: boolean; onRetry: (m: Message) => void }) {
  const reaction = reactionOf(message.metadata);
  if (reaction) return <ReactionBubble message={message} mine={mine} reaction={reaction} showTime={showTime} onRetry={onRetry} />;
  const quote = quoteOf(message.metadata);
  return (
    <div className={`flex flex-col ${mine ? "items-end pl-12 sm:pl-24" : "items-start pr-12 sm:pr-24"}`}>
      <div className={bubbleClass(message, mine)}>
        {quote && <QuoteBlock quote={quote} />}
        {message.content && <p className="whitespace-pre-wrap break-words">{message.content}</p>}
      </div>
      <Foot message={message} mine={mine} showTime={showTime} onRetry={onRetry} />
    </div>
  );
}

/**
 * An episode note (lib/people/reactions): yours, open; theirs, closed until
 * you've reached that episode — your own ticks decide, from the same cache
 * as the series page — or until you've turned the spoiler shield off
 * (ds `useSpoilerShield`, phase 1). Closed while either is still loading,
 * so it never flashes open, with an honest "Show anyway".
 */
function ReactionBubble({
  message,
  mine,
  reaction,
  showTime,
  onRetry,
}: {
  message: Message;
  mine: boolean;
  reaction: EpisodeRef & { text: string };
  showTime: boolean;
  onRetry: (m: Message) => void;
}) {
  const shield = useSpoilerShield();
  const { data } = useSWR<{ episodes?: { season_number: number; episode_number: number }[] }>(mine ? null : `/api/watched-episodes?showId=${reaction.show_id}`, swrFetcher, {
    revalidateOnFocus: false,
  });
  const [peek, setPeek] = useState(false);
  const watched = new Set((data?.episodes ?? []).map((r) => epKey(r.season_number, r.episode_number)));
  const caughtUp = !!data && reached(watched, reaction.s, reaction.e);
  const open = mine || peek || caughtUp || (shield.ready && !shield.on);
  const ep = episodeLabel(reaction);
  return (
    <div className={`flex flex-col ${mine ? "items-end pl-12 sm:pl-24" : "items-start pr-12 sm:pr-24"}`}>
      <div className={bubbleClass(message, mine)}>
        <Link href={titlePath("tv", reaction.show_id, reaction.show_name)} className="mb-1 flex items-center gap-1.5 font-mono text-xs uppercase tracking-wide text-ink-500 hover:text-ink-0">
          <Tv className="size-3.5" aria-hidden />
          {reaction.show_name} · {ep}
          {!mine && caughtUp && <span className="normal-case tracking-normal"> · you&apos;ve seen it</span>}
        </Link>
        {open ? (
          <p className="whitespace-pre-wrap break-words">{reaction.text}</p>
        ) : (
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-500">
            <Lock className="size-3.5 shrink-0" aria-hidden />
            Opens when you&apos;ve watched {ep}.
            <button type="button" onClick={() => setPeek(true)} className="min-h-11 font-medium text-ink-300 underline decoration-line-input underline-offset-4 hover:text-ink-0">
              Show anyway
            </button>
          </p>
        )}
      </div>
      <Foot message={message} mine={mine} showTime={showTime} onRetry={onRetry} />
    </div>
  );
}

/** Who did it, and when: the line over an event card. */
export function EventHead({ who, avatarUrl, children, at }: { who: string; avatarUrl: string | null; children: React.ReactNode; at: string }) {
  return (
    <div className="mb-2 flex items-center gap-2 text-sm text-ink-400">
      <Avatar src={avatarUrl} name={who} size={24} />
      <span className="min-w-0 flex-1">{children}</span>
      <span className="shrink-0 font-mono text-xs tabular-nums text-ink-500">{time(at)}</span>
    </div>
  );
}

export function EventCard({ href, poster, children }: { href: string; poster: string | null; children: React.ReactNode }) {
  return (
    <Link href={href} className="flex w-full items-center gap-3 rounded-card border border-line-strong bg-raised px-3 py-2.5 transition-colors hover:bg-hover">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={getPosterUrl(poster, "w92")} alt="" loading="lazy" decoding="async" className="aspect-2/3 w-12 shrink-0 rounded-media bg-hover object-cover" />
      <span className="min-w-0 text-sm leading-snug text-ink-400">{children}</span>
    </Link>
  );
}

function loggedThatDay(t: Together): boolean {
  const d = new Date(t.at);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` === t.watchedOn;
}

/** A viewing you logged with them, and what each of you said about it for the other to read. Their words can be quoted in a reply. */
export function TogetherEvent({
  together,
  person,
  me,
  onQuote,
}: {
  together: Together;
  person: { username: string; avatarUrl: string | null };
  me: { username: string; avatarUrl: string | null };
  onQuote: (q: Quote) => void;
}) {
  const { mine, theirs } = together.words ?? { mine: null, theirs: null };
  return (
    <div className="my-2">
      <EventHead who={me.username} avatarUrl={me.avatarUrl} at={together.at}>
        <strong className="font-semibold text-ink-0">You</strong> logged a film with {person.username}
      </EventHead>
      <EventCard href={titlePath(together.itemType, together.itemId, together.itemName)} poster={together.imageUrl}>
        <em className="block font-display text-base not-italic text-ink-0">{together.itemName}</em>
        {/* The day heading already says when, unless it was logged on a later day. */}
        {!loggedThatDay(together) && <span className="mt-0.5 block font-mono text-xs uppercase tracking-wide text-ink-500">{watchedLabel(together.watchedOn)}</span>}
        {theirs && (
          <span className="mt-2 block font-display text-base italic leading-snug text-ink-200">
            &ldquo;{theirs}&rdquo; <span className="font-sans text-xs not-italic text-ink-500">— {person.username}</span>
          </span>
        )}
        {mine && (
          <span className="mt-2 block font-display text-base italic leading-snug text-ink-200">
            &ldquo;{mine}&rdquo; <span className="font-sans text-xs not-italic text-ink-500">— you</span>
          </span>
        )}
      </EventCard>
      {theirs && (
        <button
          type="button"
          onClick={() => onQuote({ text: theirs, author: person.username, title: together.itemName, href: null })}
          className="btn-ghost mt-1 min-h-11"
        >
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
 * A pass, with what you can do about it (boards RoomPhone, RoomNeha): theirs
 * to you — **Watch later** (the Mark sheet) and **Say thanks**; yours to them
 * — where it stands, and **Unsend** while they haven't watched it.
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
  person: { username: string; avatarUrl: string | null };
  me: { username: string; avatarUrl: string | null };
  withState?: boolean;
  thanked: boolean;
  onWatchLater: (p: Pass) => void;
  onThank: (p: Pass) => void;
  onUnsend: ((p: Pass) => void) | null;
}) {
  const name = person.username;
  const open = !pass.watchedAt && !(pass.dismissedAt && !pass.fromMe);
  const state = pass.watchedAt
    ? pass.fromMe
      ? `${name} watched it`
      : "You watched it"
    : pass.dismissedAt && !pass.fromMe
      ? "Set aside"
      : pass.fromMe
        ? `Sent · ${name} hasn't watched it yet`
        : null;
  return (
    <article aria-label={pass.fromMe ? `You passed ${name} ${pass.itemName}` : `${name} passed you ${pass.itemName}`} className="my-2">
      <EventHead who={pass.fromMe ? me.username : name} avatarUrl={pass.fromMe ? me.avatarUrl : person.avatarUrl} at={pass.at}>
        {pass.fromMe ? (
          <>
            <strong className="font-semibold text-ink-0">You</strong> passed {name} a film
          </>
        ) : (
          <>
            <strong className="font-semibold text-ink-0">{name}</strong> passed you a film
          </>
        )}
      </EventHead>
      <div className="overflow-hidden rounded-card border border-line-strong bg-raised">
        <Link href={titlePath(pass.itemType, pass.itemId, pass.itemName)} className="flex gap-3 p-3 transition-colors hover:bg-hover">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={getPosterUrl(pass.imageUrl, "w185")} alt="" loading="lazy" decoding="async" className="aspect-2/3 w-16 shrink-0 rounded-media bg-hover object-cover" />
          <span className="min-w-0">
            <span className="flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-ink-500">
              <Send className="size-3" aria-hidden />
              {pass.fromMe ? `Your pass to ${name}` : `A pass from ${name}`}
            </span>
            <span className="mt-1 block font-display text-xl leading-snug text-ink-0">{pass.itemName}</span>
            {pass.note && <span className="mt-1.5 block font-display text-base italic leading-snug text-ink-300">&ldquo;{pass.note}&rdquo;</span>}
          </span>
        </Link>
        {withState && (state || (!pass.fromMe && open)) && (
          <div className="flex flex-wrap items-center gap-2 border-t border-line px-3 py-2">
            {state && <span className="min-w-0 flex-1 text-sm text-ink-500">{state}</span>}
            {!pass.fromMe && open && (
              <>
                <button type="button" onClick={() => onWatchLater(pass)} className="btn-secondary min-h-11">
                  <Plus className="size-4" aria-hidden />
                  Watch later
                </button>
                <button type="button" onClick={() => onThank(pass)} disabled={thanked} className="btn-ghost min-h-11 disabled:text-accent">
                  <Heart className="size-4" aria-hidden />
                  {thanked ? "Thanked" : "Say thanks"}
                </button>
              </>
            )}
            {pass.fromMe && open && onUnsend && (
              <button type="button" onClick={() => onUnsend(pass)} className="btn-ghost min-h-11">
                Unsend
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
