"use client";

import Link from "@components/ui/AppLink";
import useSWR from "swr";
import { Users } from "lucide-react";
import Avatar from "@components/ui/Avatar";
import FollowButton from "@components/profile/FollowButton";
import { fetchTitleRoom, type Person, type Room } from "@/lib/db/room";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { roomKey } from "@/lib/db/keys";
import { useInView } from "@/hooks/useInView";
import { formatStars } from "@/utils/ratingScale";

/**
 * Everyone who is in the room with you on one title.
 *
 * This replaces three sidebar cards — TitleAudience, FriendsWhoWatched and
 * RatingDistribution — which each fetched separately, each rendered its own
 * border, and between them still answered only "who did I already know". Three
 * boxes stacked in a column read as three unrelated facts; the people on a
 * title page are one fact.
 *
 * ── The order is the argument ───────────────────────────────────────────────
 * People first, numbers last. The histogram is the room's aggregate opinion and
 * it is genuinely useful, but it is the part of this block a reader can get
 * anywhere. Who is standing here is the part they cannot, so it goes on top and
 * the distribution sits underneath as the footnote it is.
 *
 * ── There is no composer here ───────────────────────────────────────────────
 * TitleTalk is the only place on a title page you can type. This block is for
 * reading the room, and it links into that thread rather than repeating it:
 * a person who wrote about the title is labelled as having written, and their
 * words stay in the one place they were posted.
 */

type Status = "watchlist" | "watching" | "watched" | "on_hold" | "dropped";

const STATUS_LABEL: Record<Status, string> = {
  watched: "Watched",
  watching: "Watching",
  on_hold: "On hold",
  dropped: "Dropped",
  watchlist: "Watch later",
};

/**
 * The counts from `title_audience` exclude the viewer, so every sentence here
 * has to put them back in explicitly or it quietly undercounts the room by one
 * to the only person reading it.
 *
 * "Only" appears when the overlap is small. On a community this size a rare
 * title is the more interesting outcome, not the lesser one, and the word is
 * what carries that — the sentence states the number and stops.
 */
function audienceLine(
  watchers: number,
  communityUsers: number,
  viewerHasSeen: boolean,
  otherRaters: number,
): string {
  if (watchers > 0) {
    if (viewerHasSeen) {
      return watchers === 1
        ? "You and one other person here have seen this."
        : `You and ${watchers} others here have seen this.`;
    }
    if (watchers === 1) return "One person here has seen this.";
    const rare = communityUsers > 0 && (watchers <= 3 || watchers / communityUsers <= 0.15);
    return rare
      ? `Only ${watchers} people here have seen this.`
      : `${watchers} people here have seen this.`;
  }

  // `title_audience` counts library entries, so a title someone rated without
  // ever adding arrives here with zero watchers and a histogram directly
  // beneath it. "Nobody here has watched this" printed above a bar chart is the
  // block arguing with itself.
  if (otherRaters > 0) {
    return otherRaters === 1
      ? "One person here has rated this."
      : `${otherRaters} people here have rated this.`;
  }
  return viewerHasSeen
    ? "You're the only one here who's watched this."
    : "Nobody here has watched this yet.";
}

/** "Watched · wrote about it" — what this person did, in the order they did it. */
function personLine(p: Person): string {
  const bits: string[] = [];
  if (p.status) bits.push(STATUS_LABEL[p.status]);
  else if (p.rated) bits.push("Rated it");
  if (p.hasNote) bits.push(bits.length ? "wrote about it" : "Wrote about it");
  return bits.join(" · ");
}

function Score({ value }: { value: number | null }) {
  if (value === null) return null;
  return (
    <span className="shrink-0 text-sm font-medium tabular-nums text-ink-0">
      <span aria-hidden>★ {formatStars(value)}</span>
      <span className="sr-only">Rated {formatStars(value)} out of 5</span>
    </span>
  );
}

const LABEL = "mb-2 font-mono text-xs font-medium uppercase tracking-wider text-ink-500";

/** The frame every state of this block sits in, the same as FitsTonight beside it. */
const PANEL = "rounded-card bg-raised p-5 ring-1 ring-inset ring-line";

/**
 * One person: face, name, what they did, their stars. The same row as a
 * list of people anywhere else (profile/Connections), so the face and name
 * are one link and the row lights as a whole.
 */
function PersonRow({ p, meta, trailing }: { p: Person; meta: React.ReactNode; trailing: React.ReactNode }) {
  return (
    <li className="flex min-h-14 items-center gap-3">
      <Link
        href={`/app/profile/${p.username}`}
        className="-mx-2 flex min-w-0 flex-1 items-center gap-3 rounded-card px-2 py-2 transition-colors hover:bg-hover"
      >
        <Avatar src={p.avatarUrl} name={p.username} size={36} />
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium text-ink-0">{p.username}</span>
          {meta && <span className="block truncate text-xs text-ink-500">{meta}</span>}
        </span>
      </Link>
      {trailing}
    </li>
  );
}

export default function TheRoom({
  itemId,
  itemType,
}: {
  itemId: string | number;
  itemType: "movie" | "tv";
}) {
  const { user } = useAuth();
  const viewerId = user?.id ?? null;

  /**
   * Nine queries and an assembly step, run in the browser instead of on a
   * function. `/api/title-room` did exactly this and nothing else — see
   * `@/lib/db/room` for what each gate is for. It rendered on every movie and
   * series page, which is most of the traffic this site gets.
   *
   * The key is shared with `TitleTalk`, which invalidates it after a rating so
   * the average eight hundred pixels below the stars stops disagreeing with
   * them.
   */
  /**
   * Deferred until it is scrolled to.
   *
   * This is nine queries, two of which aggregate over every rating on the
   * title, and it sits below the synopsis, the cast, the trailers and the
   * composer. Most visits to a film page never reach it — so most visits were
   * paying for it anyway, on a shared database instance where a query nobody
   * reads still slows down the ones people are waiting on.
   */
  const { ref, inView } = useInView<HTMLDivElement>();

  const { data, error, isLoading } = useSWR<Room>(
    inView ? roomKey(itemId, itemType) : null,
    () => fetchTitleRoom(itemId, itemType, viewerId),
  );

  // A request that failed is not an empty room, and the skeleton below would
  // otherwise sit there forever — which is the one thing that reads as broken.
  if (error) return null;

  // The room's own shape, still: the heading, a line with faces, three rows.
  if (!inView || isLoading || !data) {
    return (
      <div ref={ref} role="status" aria-busy="true" aria-label="Loading who's here" className={PANEL}>
        <div className="h-4 w-24 rounded-full bg-hover" />
        <div className="mt-4 flex items-center gap-3">
          <div className="size-8 shrink-0 rounded-full bg-hover" />
          <div className="h-3 w-44 rounded-full bg-hover" />
        </div>
        <ul className="mt-5">
          {[0, 1, 2].map((i) => (
            <li key={i} className="flex min-h-14 items-center gap-3">
              <div className="size-9 shrink-0 rounded-full bg-hover" />
              <div className="h-3 w-28 rounded-full bg-hover" />
            </li>
          ))}
        </ul>
      </div>
    );
  }

  // `viewerId` is already in scope from the session — the response echoes it
  // back only so a caller that had no session handy could use it.
  const { audience, ratings, following, followingTotal, discover, viewerScore } = data;
  const maxCount = Math.max(...ratings.distribution.map((d) => d.count), 1);
  const line = audienceLine(
    audience.watchers,
    audience.communityUsers,
    data.viewerHasSeen,
    ratings.total - (viewerScore !== null ? 1 : 0),
  );

  /**
   * Nothing at all. The card stays — same frame, same heading — and says the
   * one true thing. An empty state that vanishes is indistinguishable from a
   * broken one, and an empty state that asks the reader for something turns a
   * quiet fact into a chore.
   */
  const bare =
    audience.watchers === 0 &&
    following.length === 0 &&
    discover.length === 0 &&
    ratings.total === 0;

  const more = followingTotal - following.length;

  return (
    <section aria-labelledby="the-room-h" className={`${PANEL} animate-fade-up`}>
      <h2 id="the-room-h" className="text-base font-medium text-ink-0">
        Who&apos;s here
      </h2>

      {bare ? (
        <div className="mt-3 flex items-center gap-3">
          <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-hover">
            <Users className="size-4 text-ink-500" />
          </span>
          <p className="text-sm text-ink-400">{line}</p>
        </div>
      ) : (
        <>
          <div className="mt-3 flex items-center gap-3">
            {audience.sample.length > 0 && (
              <div className="flex shrink-0 -space-x-2">
                {audience.sample.slice(0, 4).map((m, i) => (
                  <Link
                    key={m.userId}
                    href={`/app/profile/${m.username}`}
                    title={`@${m.username}`}
                    className="relative flex rounded-full ring-2 ring-raised"
                    style={{ zIndex: 4 - i }}
                  >
                    <Avatar src={m.avatarUrl} name={m.username} size="sm" />
                  </Link>
                ))}
              </div>
            )}
            <p className="text-sm text-ink-300">{line}</p>
          </div>

          {following.length > 0 && (
            <div className="mt-5">
              <p className={LABEL}>You follow</p>
              <ul>
                {following.map((p) => (
                  <PersonRow key={p.userId} p={p} meta={personLine(p)} trailing={<Score value={p.score} />} />
                ))}
              </ul>
              {more > 0 && (
                <p className="mt-1 text-xs text-ink-500">
                  {more === 1 ? "And one more person you follow." : `And ${more} more people you follow.`}
                </p>
              )}
            </div>
          )}

          {discover.length > 0 && (
            <div className="mt-5">
              {/* The heading has to earn a follow button sitting beside a name
                  the reader does not know, so it states the one thing they have
                  in common. That these are strangers is carried by the
                  structure — this list is what is left after "You follow" —
                  rather than by a label announcing it. */}
              <p className={LABEL}>Rated it highly</p>
              <ul>
                {discover.map((p) => (
                  <PersonRow
                    key={p.userId}
                    p={p}
                    meta={
                      <>
                        {p.score !== null && <span className="text-ink-0">★ {formatStars(p.score)}</span>}
                        {p.hasNote && <span>{p.score !== null ? " · " : ""}wrote about it</span>}
                      </>
                    }
                    trailing={
                      <FollowButton
                        targetUserId={p.userId}
                        currentUserId={viewerId}
                        targetVisibility={p.visibility}
                        initialStatus={p.followState}
                        size="sm"
                        emphasis="quiet"
                        className="shrink-0"
                      />
                    }
                  />
                ))}
              </ul>
            </div>
          )}

          {ratings.total > 0 && (
            <div className="mt-5 border-t border-line pt-5">
              <p className={LABEL}>How it rates here</p>
              {/* Halved, not re-rounded: 7.4/10 is 3.7 stars. Snapping a mean
                  to the nearest half-star throws away precision that an
                  average legitimately has even though no single rating does.
                  Said as a sentence, whose it is first (SYSTEM.md §1.6). */}
              <p className="text-sm text-ink-400">
                Everyone here <span className="font-medium tabular-nums text-ink-0">★ {(ratings.average / 2).toFixed(1)}</span>
                {" from "}
                {ratings.total === 1 ? "one rating" : `${ratings.total} ratings`}
                {viewerScore !== null && (
                  <>
                    {" · "}
                    You <span className="font-medium tabular-nums text-ink-0">★ {formatStars(viewerScore)}</span>
                  </>
                )}
              </p>

              {/* The chart is the sentence's picture, so it's hidden from
                  screen readers and the spread is listed for them instead.
                  The room's bars are quiet; yours is the one solid ink bar,
                  because where you sit is the one thing in it about you. */}
              <div aria-hidden className="mt-3">
                <div className="flex h-14 items-end gap-0.75">
                  {ratings.distribution.map((d) => (
                    <div key={d.score} className="flex h-full flex-1 items-end">
                      <div
                        title={`${formatStars(d.score)}★ · ${d.count} ${d.count === 1 ? "rating" : "ratings"}`}
                        style={{ height: `${Math.max(4, (d.count / maxCount) * 100)}%` }}
                        className={`w-full rounded-t-sm ${viewerScore === d.score ? "bg-ink-0" : "bg-muted"}`}
                      />
                    </div>
                  ))}
                </div>
                {/* Ten bars, five labels. The buckets are half-stars because
                    that is what is stored; labelling all ten is unreadable at
                    a sidebar's width, so only the whole stars are marked. */}
                <div className="mt-1 flex gap-0.75">
                  {ratings.distribution.map((d) => (
                    <div key={d.score} className="flex-1 text-center font-mono text-xs text-ink-600">
                      {d.score % 2 === 0 ? d.score / 2 : ""}
                    </div>
                  ))}
                </div>
              </div>
              <ul className="sr-only">
                {ratings.distribution
                  .filter((d) => d.count > 0)
                  .map((d) => (
                    <li key={d.score}>
                      {formatStars(d.score)} stars: {d.count === 1 ? "one rating" : `${d.count} ratings`}
                    </li>
                  ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}
