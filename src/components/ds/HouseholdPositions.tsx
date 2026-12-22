"use client";

import useSWR from "swr";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import { fetchHousehold, fetchTheirEpisodes } from "@/lib/db/households";
import { epKey, nextEpisode, positionOf, upTo, type Ep, type SeasonInfo } from "@/lib/logging/episodes";
import { householdLine } from "@/lib/people/household";
import { tonightHref } from "@/lib/people/tonight";
import type { RoomPerson } from "@/lib/db/rooms";

type Placed = RoomPerson & { at: Ep | null; seen: Set<string> };

/**
 * Watching together (Series board, beside the episodes): where the people you
 * live with are in the series, on one line with you, and what you could all
 * watch next (migration 124). Nothing for anyone who hasn't said who they live
 * with. Their episodes read under their profile's visibility and diary switch.
 */
export default function HouseholdPositions({
  me,
  showId,
  seasons,
  lastAired,
  watched,
}: {
  me: { id: string; username: string; avatarUrl: string | null };
  showId: string;
  seasons: SeasonInfo[];
  lastAired: Ep | null;
  /** Your own marked episodes. */
  watched: Set<string>;
}) {
  const { data: everyone } = useSWR(["household", me.id], () => fetchHousehold(me.id), { revalidateOnFocus: false });
  // Someone who keeps their diary to themselves isn't at the start of the series; we just don't know.
  const household = everyone?.filter((h) => h.showsDiary !== false);
  const ids = (household ?? []).map((h) => h.id);
  const { data: theirs } = useSWR(ids.length ? ["household-episodes", showId, ...ids] : null, () => Promise.all(ids.map((id) => fetchTheirEpisodes(id, showId))), { revalidateOnFocus: false });
  if (!household?.length || !theirs) return null;

  const mine = positionOf(seasons, watched, lastAired);
  const people: Placed[] = household.map((h, i) => ({ ...h, seen: theirs[i] ?? new Set(), at: positionOf(seasons, theirs[i] ?? new Set(), lastAired) }));
  const total = upTo(seasons, { s: Number.MAX_SAFE_INTEGER, e: 0 }, lastAired).length;
  const along = (at: Ep | null) => (at && total ? (upTo(seasons, at, lastAired).length / total) * 100 : 0);
  // The first aired episode none of you has seen; if that's nothing, there's nothing to plan.
  const all = new Set([...watched, ...people.flatMap((p) => [...p.seen])]);
  const together = nextEpisode(seasons, all, lastAired);
  const isNext = (seen: Set<string>) => {
    const n = nextEpisode(seasons, seen, lastAired);
    return !!n && !!together && epKey(n.s, n.e) === epKey(together.s, together.e);
  };
  const level = isNext(watched) && people.every((p) => isNext(p.seen));
  const regular = seasons.filter((s) => s.season_number > 0 && s.episode_count > 0);
  const faces = [{ id: me.id, username: me.username, avatarUrl: me.avatarUrl, at: mine }, ...people];

  return (
    <section aria-labelledby="household-h" className="rounded-card bg-raised p-5 ring-1 ring-inset ring-line">
      <h2 id="household-h" className="font-sans text-base font-semibold text-ink-0">
        Watching together
      </h2>
      <p className="mt-1.5 text-sm text-ink-400">Your household&apos;s places in the series.</p>

      <div aria-hidden className="mt-4">
        <div className="relative mx-3.5 h-7">
          <span className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-active" />
          {faces.map((p, i) => {
            // Side by side in the same place: the next one steps aside, so nobody is hidden.
            const same = faces.slice(0, i).filter((q) => along(q.at) === along(p.at)).length;
            return (
              <span key={p.id} className="absolute top-0 -translate-x-1/2 rounded-full ring-2 ring-raised" style={{ left: `${along(p.at)}%`, marginLeft: along(p.at) > 50 ? -18 * same : 18 * same }}>
                <Avatar src={p.avatarUrl} name={p.username} size={28} />
              </span>
            );
          })}
        </div>
        {regular.length > 1 && regular.length <= 10 && (
          <div className="mt-1.5 flex justify-between font-mono text-xs text-ink-500">
            {regular.map((s) => (
              <span key={s.season_number}>S{s.season_number}</span>
            ))}
          </div>
        )}
      </div>

      <ul className="mt-3 grid gap-1.5 text-sm text-ink-400">
        <li>
          <strong className="font-semibold text-ink-0">You</strong> {mine ? `are through S${mine.s} E${mine.e}` : "haven't started"}
        </li>
        {people.map((p) => (
          <li key={p.id}>
            <Link href={`/app/people/${encodeURIComponent(p.username)}`} className="underline-offset-4 hover:text-ink-0 hover:underline">
              {householdLine(p.username, p.at, mine, seasons, lastAired)}
            </Link>
          </li>
        ))}
      </ul>

      {together && (
        <>
          <p className="mt-4 rounded-control bg-page px-3 py-2.5 text-sm text-ink-400">
            <strong className="font-semibold text-ink-0">New to all of you:</strong> S{together.s} E{together.e}
            {level ? "." : ", once you've caught up with each other."}
          </p>
          <Link href={tonightHref(people.map((p) => p.username))} className="mt-3 flex h-11 items-center justify-center rounded-full bg-inverse px-5 text-sm font-semibold text-ink-900 transition-colors hover:bg-inverse-2">
            Plan a night with {people.length === 1 ? people[0].username : "them"}
          </Link>
        </>
      )}
    </section>
  );
}
