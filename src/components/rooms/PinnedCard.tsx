"use client";

import { Heart, Pin, Plus, Shuffle } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import type { Pass, Request, RoomPerson } from "@/lib/db/rooms";
import type { Pinned } from "@/lib/rooms/pinned";
import { clockLabel, type EventTitle } from "@/lib/rooms/events";
import { getPosterUrl } from "@/utils/imageUrl";
import { titlePath } from "@/utils/urls";
import { RequestText, useRequestActions } from "./RequestRow";

/**
 * The one card pinned at the top of a room (lib/rooms/pinned): tonight's
 * film, an invitation to decide, a request you can answer right here, or a
 * pass that's waiting.
 */
function when(start: string, runtime: number | null, now = Date.now()): string {
  const t = new Date(start).getTime();
  const mins = Math.round((t - now) / 60_000);
  if (mins > 90) return `starts at ${clockLabel(start)}`;
  if (mins > 1) return `starts in about ${mins} minutes`;
  if (now < t + (runtime ?? 120) * 60_000) return "on now";
  return "done for tonight";
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-ink-500">
      <Pin className="size-3" aria-hidden />
      Pinned · {children}
    </p>
  );
}

const shell = "rounded-card border border-line bg-raised p-3.5 lg:p-4";

export default function PinnedCard({
  pinned,
  person,
  onLogAfter,
  onWatchLater,
  onThank,
  thanked,
  onAnswered,
}: {
  pinned: Pinned<Pass, Request>;
  person: RoomPerson;
  onLogAfter: (title: EventTitle) => void;
  onWatchLater: (p: Pass) => void;
  onThank: (p: Pass) => void;
  thanked: boolean;
  onAnswered: () => void;
}) {
  if (pinned.kind === "tonight") {
    const ev = pinned.event;
    const start = ev.start ?? pinned.at;
    return (
      <section aria-label="Pinned: tonight" className={`${shell} flex gap-3`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={getPosterUrl(ev.title.poster, "w185")} alt="" decoding="async" className="aspect-2/3 w-14 shrink-0 rounded-media bg-hover object-cover" />
        <div className="min-w-0 flex-1">
          <Label>Tonight · {clockLabel(start)}</Label>
          <p className="mt-0.5 font-display text-2xl font-medium leading-tight text-ink-0">{ev.title.name}</p>
          <p className="text-sm text-ink-500">{[ev.service, when(start, ev.runtime)].filter(Boolean).join(" · ")}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Link href={titlePath(ev.title.type, ev.title.id, ev.title.name)} className="btn-secondary h-11 text-sm">
              Open the {ev.title.type === "tv" ? "series" : "film"}
            </Link>
            <button type="button" onClick={() => onLogAfter(ev.title)} className="btn-ghost h-11 text-sm">
              Log it after
            </button>
          </div>
        </div>
      </section>
    );
  }

  if (pinned.kind === "decide") {
    return (
      <section aria-label="Pinned: decide tonight" className={`${shell} flex flex-wrap items-center gap-3`}>
        <div className="min-w-0 flex-1 basis-48">
          <Label>Tonight</Label>
          <p className="mt-1 text-base text-ink-0">{pinned.fromMe ? `Waiting for ${person.username} to swipe.` : `${person.username} wants to decide tonight with you.`}</p>
          <p className="text-sm text-ink-500">Twelve titles from your lists. The first yes you share wins.</p>
        </div>
        <Link href={`/app/tonight/${pinned.event.session}`} className={pinned.fromMe ? "btn-secondary h-11 text-sm" : "btn-primary h-11 text-sm"}>
          <Shuffle className="size-4" aria-hidden />
          {pinned.fromMe ? "Open" : `Swipe with ${person.username}`}
        </Link>
      </section>
    );
  }

  if (pinned.kind === "request") return <PinnedRequest request={pinned.request} onAnswered={onAnswered} />;

  const p = pinned.pass;
  return (
    <section aria-label={`Pinned: a pass from ${person.username}`} className={`${shell} flex gap-3`}>
      <Link href={titlePath(p.itemType, p.itemId, p.itemName)} className="shrink-0" aria-label={`Open ${p.itemName}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={getPosterUrl(p.imageUrl, "w185")} alt="" decoding="async" className="aspect-2/3 w-14 rounded-media bg-hover object-cover" />
      </Link>
      <div className="min-w-0 flex-1">
        <Label>A pass from {person.username}, waiting</Label>
        <p className="mt-0.5 font-display text-2xl font-medium leading-tight text-ink-0">{p.itemName}</p>
        {p.note && <p className="font-display text-base italic text-ink-400">&ldquo;{p.note}&rdquo;</p>}
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" onClick={() => onWatchLater(p)} className="btn-secondary h-11 text-sm">
            <Plus className="size-4" aria-hidden />
            Watch later
          </button>
          <button type="button" onClick={() => onThank(p)} disabled={thanked} className="btn-ghost h-11 text-sm disabled:text-accent">
            <Heart className="size-4" aria-hidden />
            {thanked ? "Thanked" : "Say thanks"}
          </button>
        </div>
      </div>
    </section>
  );
}

function PinnedRequest({ request, onAnswered }: { request: Request; onAnswered: () => void }) {
  const { busy, accept, decline, acceptLabel, declineLabel } = useRequestActions(request, onAnswered);
  return (
    <section aria-label="Pinned: a request" className={`${shell} flex flex-wrap items-center gap-3`}>
      <Avatar src={request.person.avatarUrl} name={request.person.username} size={40} />
      <div className="min-w-0 flex-1 basis-48">
        <Label>{request.kind === "follow" ? "A request" : "Were you there?"}</Label>
        <p className="mt-1 text-sm text-ink-400">
          <RequestText request={request} />
        </p>
        <p className="text-xs text-ink-500">
          {request.kind === "follow" ? "They'd see your diary and takes, as your profile allows. Your private notes stay yours." : "Saying yes puts it in your diary too, on the same day, linked to theirs."}
        </p>
      </div>
      <div className="flex gap-2">
        <button type="button" disabled={busy} onClick={() => void accept()} className="inline-flex h-11 items-center rounded-full bg-inverse px-5 text-sm font-semibold text-ink-900 transition-colors hover:bg-inverse-2 disabled:opacity-60">
          {acceptLabel}
        </button>
        <button type="button" disabled={busy} onClick={decline} className="btn-secondary h-11 text-sm">
          {declineLabel}
        </button>
      </div>
    </section>
  );
}
