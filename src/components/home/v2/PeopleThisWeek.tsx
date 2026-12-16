"use client";

import { useContext } from "react";
import Link from "@components/ui/AppLink";
import Faces from "@components/ds/Faces";
import UserPrefrenceContext from "@/app/contextAPI/userPrefrence";
import { groupWeek, names } from "@/lib/people/home";
import type { PersonViewing } from "@/lib/db/peopleActivity";
import type { RoomPerson } from "@/lib/db/rooms";
import { getPosterUrl } from "@/utils/imageUrl";
import { titlePath } from "@/utils/urls";

/** Most of a busy week on one screen; the rest is a tap away in Activity. */
const SHOWN = 8;

/**
 * Your people this week (Home board): their stubs from the last seven days,
 * newest first, several people on one title as one entry — and where it
 * touches you ("It's on your Watch later", "You logged it too"). A finite
 * list that says when it ends. Home's own read (fetchPeopleActivity), under
 * each person's visibility; nothing more is fetched here.
 */
export default function PeopleThisWeek({ viewings, people }: { viewings: PersonViewing[]; people: Map<string, RoomPerson> }) {
  const { getStatus } = useContext(UserPrefrenceContext);
  const all = groupWeek(viewings).filter((g) => g.userIds.some((id) => people.has(id)));
  const shown = all.slice(0, SHOWN);

  return (
    <section aria-labelledby="people-week-h">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <div>
          <h2 id="people-week-h" className="font-display text-3xl text-ink-0">
            Your people this week
          </h2>
          <p className="mt-1 text-sm text-ink-500">Their stubs from the last seven days, newest first.</p>
        </div>
        <Link href="/app/people/activity?scope=people" className="inline-flex min-h-11 items-center text-sm font-medium text-ink-400 hover:text-ink-0">
          All activity
        </Link>
      </div>

      {shown.length === 0 ? (
        <p className="rounded-card border border-line bg-raised px-4 py-4 text-sm text-ink-400">Nothing logged by your people this week yet. When they log something, it&apos;s here.</p>
      ) : (
        <ol className="grid gap-3 lg:grid-cols-2">
          {shown.map((g) => {
            const who = g.userIds.map((id) => people.get(id)).filter((p): p is RoomPerson => !!p);
            const status = getStatus(g.itemId, g.itemType);
            const touch =
              status === "watched" ? "You logged it too" : status === "watching" ? "You're watching it too" : status === "watchlist" ? "It's on your Watch later" : status === "on_hold" ? "On hold for you" : null;
            const [y, m, d] = g.latest.split("-").map(Number);
            const day = new Date(y, m - 1, d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
            return (
              <li key={`${g.itemType}:${g.itemId}`}>
                <Link href={titlePath(g.itemType, g.itemId, g.itemName)} className="flex h-full items-stretch gap-4 rounded-card border border-line bg-raised p-4 transition-colors hover:bg-hover">
                  <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <span className="flex items-center gap-2 text-sm text-ink-400">
                      <Faces people={who} size={24} />
                      <span className="min-w-0 truncate">
                        <strong className="font-semibold text-ink-0">{names(who.map((p) => p.username))}</strong> watched
                      </span>
                    </span>
                    <span className="font-display text-xl leading-snug text-ink-0">{g.itemName}</span>
                    {touch && <span className="mt-auto text-sm text-accent">{touch}</span>}
                  </span>
                  {/* The stub: their poster and the day. */}
                  <span className="flex w-20 shrink-0 flex-col gap-1.5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={getPosterUrl(g.imageUrl, "w154")} alt="" loading="lazy" className="aspect-2/3 w-full rounded-media bg-hover object-cover" />
                    <span className="font-mono text-xs uppercase leading-tight tracking-wide text-ink-500">{day}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      )}

      {shown.length > 0 &&
        (all.length > shown.length ? (
          <p className="mt-5 text-sm text-ink-500">
            The rest of the week is in{" "}
            <Link href="/app/people/activity?scope=people" className="font-medium text-ink-300 underline decoration-line-input underline-offset-4 hover:text-ink-0">
              People, under Activity
            </Link>
            .
          </p>
        ) : (
          <div className="mt-5 text-sm text-ink-500">
            <p className="font-medium text-ink-300">That&apos;s everyone this week.</p>
            <p className="mt-0.5">
              Older moments live in{" "}
              <Link href="/app/people/activity?scope=people" className="underline decoration-line-input underline-offset-4 hover:text-ink-0">
                People, under Activity
              </Link>
              .
            </p>
          </div>
        ))}
    </section>
  );
}
