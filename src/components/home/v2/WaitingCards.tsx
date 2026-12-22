"use client";

import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import { useRequestActions } from "@components/rooms/RequestRow";
import { useTitleBrief } from "@components/search/v2/browseData";
import type { Pass, Request, RoomPerson } from "@/lib/db/rooms";
import type { MediaStatus } from "@/app/contextAPI/userPrefrence";
import { runtimeLabel } from "@/lib/rooms/events";
import { useNotMe, wasThereKey } from "@/lib/rooms/dismissed";
import { getPosterUrl } from "@/utils/imageUrl";
import { titlePath } from "@/utils/urls";
import { card, darkPill, outlinePill } from "./parts";
import type { TitleFacts } from "./reads";

/**
 * Waiting on you, as cards two across (Home board): who sent it, what it is,
 * the poster, their words in the voice, and one dark button. The same
 * requests answer the same way in People (rooms/RequestRow), which lists them
 * as rows.
 */
export function WaitingCard({ person, date, title, children, actions }: { person: RoomPerson; date: string; title: React.ReactNode; children?: React.ReactNode; actions: React.ReactNode }) {
  return (
    <li className={`flex flex-col gap-3 p-3.5 md:gap-3.5 md:p-4.5 ${card}`}>
      <div className="flex items-center gap-2.5">
        <Link href={roomHref(person)} aria-label={`Your room with ${person.username}`} className="shrink-0">
          <Avatar src={person.avatarUrl} name={person.username} size={34} />
        </Link>
        <p className="min-w-0 flex-1 text-base leading-snug text-ink-200">
          <strong className="font-semibold text-ink-0">{person.username}</strong> {title}
        </p>
        <time className="shrink-0 font-mono text-xs uppercase tracking-wide text-ink-500">{date}</time>
      </div>
      {children}
      <div className="mt-auto flex flex-wrap gap-2 max-md:*:flex-1">{actions}</div>
    </li>
  );
}

const roomHref = (p: RoomPerson) => `/app/people/${encodeURIComponent(p.username)}`;

/** "Mon 14 Dec", from a timestamp or a plain day. */
export function dayOf(at: string): string {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(at) ? new Date(`${at}T12:00:00`) : new Date(at);
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

const STANDING: Partial<Record<MediaStatus, string>> = { watchlist: "on your Watch later", watched: "you've seen it", watching: "you're watching it", on_hold: "on hold for you" };

/** A film they passed you, with their words. The poster opens the film; the button, your room. */
export function PassCard({ pass, facts, status }: { pass: Pass & { person: RoomPerson }; facts: TitleFacts | undefined; status: MediaStatus | null }) {
  const href = titlePath(pass.itemType, pass.itemId, pass.itemName);
  const line = [pass.itemType === "movie" ? runtimeLabel(facts?.runtime ?? null) : null, status ? STANDING[status] : null].filter(Boolean).join(" · ");
  return (
    <WaitingCard
      person={pass.person}
      date={dayOf(pass.at)}
      title={pass.itemType === "tv" ? "passed you a series" : "passed you a film"}
      actions={
        <Link href={roomHref(pass.person)} className={darkPill}>
          Open {pass.person.username}&apos;s room
        </Link>
      }
    >
      <Link href={href} className="group flex items-start gap-3.5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={getPosterUrl(pass.imageUrl, "w154")} alt="" loading="lazy" className="aspect-2/3 w-14.5 shrink-0 rounded-media bg-hover object-cover md:w-18" />
        <span className="flex min-w-0 flex-col gap-1.5">
          <strong className="font-semibold leading-snug text-ink-0 group-hover:underline group-hover:underline-offset-4 md:text-lg md:leading-snug">
            {pass.itemName}
            {facts?.year ? <span className="font-normal text-ink-500"> {facts.year}</span> : null}
          </strong>
          {pass.note && <span className="line-clamp-4 font-display text-xl leading-tight text-ink-300">“{pass.note}”</span>}
          {line && <span className="text-sm text-ink-500 first-letter:uppercase">{line}</span>}
        </span>
      </Link>
    </WaitingCard>
  );
}

/** Someone asking to follow you, or saying you watched something together. */
export function RequestCard({ request, onDone }: { request: Request; onDone: () => void }) {
  const { busy, accept, decline, acceptLabel, declineLabel } = useRequestActions(request, onDone);
  const setAside = useNotMe();
  if (request.kind === "was-there" && setAside.has(wasThereKey(request.viewingId))) return null;
  const actions = (
    <>
      <button type="button" disabled={busy} className={darkPill} onClick={() => void accept()}>
        {acceptLabel}
      </button>
      <button type="button" disabled={busy} className={outlinePill} onClick={decline}>
        {declineLabel}
      </button>
    </>
  );
  if (request.kind === "follow") {
    return (
      <WaitingCard person={request.person} date={dayOf(request.at)} title="wants to follow you" actions={actions}>
        <p className="text-sm text-ink-400 md:text-base">They would see what your profile shows: your diary, marks and takes. Your Remember notes always stay yours.</p>
      </WaitingCard>
    );
  }
  return (
    <WaitingCard
      person={request.person}
      date={dayOf(request.watchedOn)}
      title={
        <>
          says you watched <em className="font-display">{request.itemName || "something"}</em> together
        </>
      }
      actions={actions}
    >
      <WasThere request={request} />
    </WaitingCard>
  );
}

function WasThere({ request }: { request: Extract<Request, { kind: "was-there" }> }) {
  const brief = useTitleBrief(request);
  return (
    <div className="flex items-center gap-3.5">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {brief?.poster && <img src={getPosterUrl(brief.poster, "w154")} alt="" loading="lazy" className="aspect-2/3 w-10 shrink-0 rounded-media bg-hover object-cover md:w-13" />}
      <div className="flex min-w-0 flex-col gap-1">
        <Link href={titlePath(request.itemType, request.itemId, request.itemName)} className="font-semibold leading-snug text-ink-0 hover:underline hover:underline-offset-4 md:text-lg md:leading-snug">
          {request.itemName || "Open it"}
          {brief?.year ? <span className="font-normal text-ink-500"> {brief.year}</span> : null}
        </Link>
        <p className="text-sm text-ink-400">Say yes and it&apos;s in your diary too, on the same day.</p>
      </div>
    </div>
  );
}
