"use client";

import Link from "@components/ui/AppLink";
import { useState } from "react";
import useSWR from "swr";
import { ChevronDown } from "lucide-react";
import Avatar from "@components/ui/Avatar";
import FollowButton from "@components/profile/FollowButton";
import { fetchTitleRoom, type Room } from "@/lib/db/room";
import { fetchTakesForTitle, type TakesForTitle } from "@/lib/db/takes";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { roomKey, takesKey } from "@/lib/db/keys";
import { useInView } from "@/hooks/useInView";
import { tonightHref } from "@/lib/people/tonight";
import { formatStars } from "@/utils/ratingScale";
import { NA } from "@/utils/takes";
import { didWhat } from "./titleWords";

/**
 * Your people and this title (Main, FilmPhone, Series boards): each of the
 * people you follow who's marked it, in a sentence, with what they wrote about
 * a film — then a night with someone who wants to watch it too.
 *
 * ── The order is the argument ───────────────────────────────────────────────
 * People first, numbers last. Everyone else here — how many have seen it, who
 * rated it highly, how the ratings spread — is genuinely useful, but it's the
 * part a reader can get anywhere, so it's one line that opens.
 *
 * ── There is no composer here ───────────────────────────────────────────────
 * TitleTalk is the only place on a title page you can type. This block reads
 * the room; a person's words link into that thread.
 */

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

/** How many people show before "And 4 more". */
const PEOPLE = 4;

const LABEL = "mb-1 font-mono text-xs font-medium uppercase tracking-wider text-ink-500";

/** The frame every state of this block sits in, the same as the cards around it. */
const PANEL = "rounded-card bg-raised p-4 ring-1 ring-inset ring-line md:p-5";

export default function TheRoom({
  itemId,
  itemType,
}: {
  itemId: string | number;
  itemType: "movie" | "tv";
}) {
  const { user } = useAuth();
  const viewerId = user?.id ?? null;
  const [everyone, setEveryone] = useState(false);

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
  // Their words, only when one of them wrote some — the same entry Takes reads
  // further down, so it's asked for once. Films only: on a series, words about
  // the whole of it may be ahead of you.
  const wrote = itemType === "movie" && !!viewerId && !!data?.following.some((p) => p.hasNote);
  const id = { itemId: String(itemId), itemType, scope: "title" as const, seasonNumber: NA, episodeNumber: NA };
  const { data: takes } = useSWR<TakesForTitle>(wrote ? takesKey(id.itemId, itemType, "title", NA, NA, viewerId) : null, () => fetchTakesForTitle(id, viewerId));

  // A request that failed is not an empty room, and the skeleton below would
  // otherwise sit there forever — which is the one thing that reads as broken.
  if (error) return null;

  // Its smallest true shape, still: a heading and one line.
  if (!inView || isLoading || !data) {
    return (
      <div id="your-people" ref={ref} role="status" aria-busy="true" aria-label="Loading your people" className={`${PANEL} scroll-mt-24`}>
        <div className="h-4 w-40 rounded-full bg-hover" />
        <div className="mt-4 h-3 w-52 max-w-full rounded-full bg-hover" />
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

  const signedIn = !!viewerId;
  const shown = everyone ? following : following.slice(0, PEOPLE);
  const folded = following.length - shown.length;
  const more = followingTotal - following.length;
  const words = new Map((takes?.others ?? []).filter((t) => !t.forUs && t.body.trim()).map((t) => [t.username, t.body.trim()]));
  // Someone who wants to watch it too, while you haven't: a night to plan.
  const partner = !data.viewerHasSeen ? following.find((p) => p.status === "watchlist") ?? null : null;
  const hasMore = discover.length > 0 || ratings.total > 0;
  const what = itemType === "tv" ? "series" : "film";

  return (
    <section id="your-people" aria-labelledby="the-room-h" className={`${PANEL} scroll-mt-24`}>
      <h2 id="the-room-h" className="font-sans text-base font-semibold text-ink-0">
        {signedIn ? `Your people and this ${what}` : "Who's here"}
      </h2>

      {signedIn && following.length === 0 && <p className="mt-2 text-sm text-ink-400">Nobody you follow has marked it yet.</p>}
      {following.length > 0 && (
        <ul className="mt-3.5 grid gap-3.5">
          {shown.map((p) => {
            const said = words.get(p.username);
            return (
              <li key={p.userId} className={`flex gap-3 ${said ? "items-start" : "items-center"}`}>
                <span aria-hidden className="shrink-0">
                  <Avatar src={p.avatarUrl} name={p.username} size={36} />
                </span>
                <div className="min-w-0 text-sm text-ink-400">
                  <Link href={`/app/profile/${p.username}`} className="font-semibold text-ink-0 underline-offset-4 hover:underline">
                    {p.username}
                  </Link>{" "}
                  {didWhat(p)}
                  {said ? (
                    <a href="#takes" className="mt-0.5 line-clamp-3 font-display text-base leading-normal text-ink-300 hover:text-ink-0">
                      “{said}”
                    </a>
                  ) : (
                    p.hasNote &&
                    p.status && (
                      <>
                        {" · "}
                        <a href="#takes" className="underline decoration-line-input underline-offset-4 hover:text-ink-0">
                          wrote about it
                        </a>
                      </>
                    )
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {folded > 0 && (
        <button type="button" onClick={() => setEveryone(true)} className="mt-1 min-h-11 text-sm font-medium text-accent underline-offset-4 hover:text-accent-soft hover:underline">
          And {folded} more
        </button>
      )}
      {folded === 0 && more > 0 && <p className="mt-3 text-sm text-ink-500">{more === 1 ? "And one more person you follow." : `And ${more} more people you follow.`}</p>}

      {partner && (
        <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
          <Link href={tonightHref([partner.username])} className="inline-flex h-11 flex-auto items-center justify-center rounded-full bg-inverse px-4 text-sm font-semibold text-ink-900 transition-colors hover:bg-inverse-2">
            Watch it with {partner.username}
          </Link>
          <Link href={`/app/people/${encodeURIComponent(partner.username)}`} className="inline-flex h-11 flex-auto items-center justify-center rounded-full px-4 text-sm font-medium text-ink-0 ring-1 ring-inset ring-line-strong transition-colors hover:bg-hover">
            Open the room
          </Link>
        </div>
      )}

      {/* Everyone else: one true line, and what's behind it for whoever wants it. */}
      {hasMore ? (
        <details className="group mt-3 border-t border-line">
          <summary className="-mb-2 flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-sm text-ink-400 transition-colors hover:text-ink-0 [&::-webkit-details-marker]:hidden">
            {line}
            <ChevronDown className="size-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden />
          </summary>
          <div className="grid gap-5 pt-4">
            {discover.length > 0 && (
              <div>
                {/* The heading has to earn a follow button sitting beside a name
                    the reader does not know, so it states the one thing they
                    have in common. */}
                <p className={LABEL}>Rated it highly</p>
                <ul>
                  {discover.map((p) => (
                    <li key={p.userId} className="flex min-h-14 items-center gap-3">
                      <Link href={`/app/profile/${p.username}`} className="-mx-2 flex min-w-0 flex-1 items-center gap-3 rounded-card px-2 py-2 transition-colors hover:bg-hover">
                        <Avatar src={p.avatarUrl} name={p.username} size={36} />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium text-ink-0">{p.username}</span>
                          <span className="block truncate text-xs text-ink-500">
                            {[p.score !== null ? `${formatStars(p.score)} stars` : null, p.hasNote ? "wrote about it" : null].filter(Boolean).join(" · ")}
                          </span>
                        </span>
                      </Link>
                      <FollowButton
                        targetUserId={p.userId}
                        currentUserId={viewerId}
                        targetVisibility={p.visibility}
                        initialStatus={p.followState}
                        size="sm"
                        emphasis="quiet"
                        className="shrink-0"
                      />
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {ratings.total > 0 && (
              <div>
                <p className={LABEL}>How it rates here</p>
                {/* Halved, not re-rounded: 7.4/10 is 3.7 stars. Snapping a mean
                    to the nearest half-star throws away precision that an
                    average legitimately has even though no single rating does. */}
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
                    Yours is the one solid ink bar. */}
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
                  {/* Ten bars, five labels: only the whole stars are marked. */}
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
          </div>
        </details>
      ) : (
        <p className={`text-sm text-ink-400 ${following.length > 0 ? "mt-3 border-t border-line pt-3" : "mt-2"}`}>{line}</p>
      )}
    </section>
  );
}
