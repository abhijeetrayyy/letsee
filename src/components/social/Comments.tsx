"use client";

import { useEffect, useId, useRef, useState, useCallback } from "react";
import useSWR from "swr";
import Link from "@components/ui/AppLink";
import { useMediaInteraction } from "@/app/contextAPI/MediaInteractionProvider";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { ArrowUp, ChevronDown, ChevronUp, CornerDownRight, LoaderCircle, Lock, Trash2, Tv, X } from "lucide-react";
import { swrFetcher } from "@/utils/swrFetcher";
import { episodeLabel, reached } from "@/lib/logging/episodes";
import toast from "react-hot-toast";
import LikeButton from "@components/reactions/LikeButton";
import Avatar from "@components/ui/Avatar";
import { supabase } from "@/utils/supabase/client";
import {
  deleteComment,
  fetchComments as fetchCommentRows,
  postComment,
  type CommentRow,
} from "@/lib/db/comments";
import { useInView } from "@/hooks/useInView";

type Comment = CommentRow;

/**
 * A thread of replies: under a review ("Replies"), and a group room's "Talk".
 * It looks like a room (rooms/Composer, rooms/RoomItems): faces, a name and a
 * time over each message, the line you're writing with what it answers above.
 *
 * `showHeading` exists because this is mounted two ways. A review page has no
 * heading of its own for it, so it names itself; a group room's page already
 * says "Talk" over it (people/g/[slug]), so for a club the default is off —
 * rendering both printed the name twice, one line apart.
 */
export default function Comments({
  itemId,
  itemType,
  showHeading = itemType !== "club",
  series,
}: {
  itemId: string;
  itemType: string;
  showHeading?: boolean;
  /**
   * A series room (docs/IDEAS_2026-10.md §6.1): talk can be about one episode
   * of this show, and stays closed for each reader until they've reached it.
   */
  series?: { showId: string; name: string } | null;
}) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);
  const [body, setBody] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [replyTo, setReplyTo] = useState<number|null>(null);
  const [showAll, setShowAll] = useState(false);
  const [participating, setParticipating] = useState(false);
  // In a series room: your episodes of it decide what's open, and where "about" points.
  const { data: mine } = useSWR<{ episodes?: { season_number: number; episode_number: number }[] }>(series ? `/api/watched-episodes?showId=${series.showId}` : null, swrFetcher, { revalidateOnFocus: false });
  const myEps = new Set((mine?.episodes ?? []).filter((r) => r.season_number > 0).map((r) => `${r.season_number}:${r.episode_number}`));
  const myPlace = [...myEps].map((k) => k.split(":").map(Number)).sort((a, b) => b[0] - a[0] || b[1] - a[1])[0];
  const [aboutOn, setAboutOn] = useState(false);
  const about = series && aboutOn && myPlace ? { s: myPlace[0], e: myPlace[1] } : null;
  const [peeked, setPeeked] = useState<Set<number>>(new Set());
  const { ref, inView } = useInView<HTMLDivElement>();
  const { isAuthenticated } = useMediaInteraction();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const { user: authUser } = useAuth();
  const authUserId = authUser?.id ?? null;

  /**
   * Read straight from Postgres — `comments_select_public` is `USING (true)`,
   * so `/api/comments` was a Vercel function forwarding a public select. This
   * component renders on club pages, review permalinks and the club-pick
   * widget on the home page, so it ran on a lot of views.
   */
  const fetchComments = useCallback(async () => {
    setLoading(true);
    try {
      setComments(await fetchCommentRows(itemId, itemType, authUserId));
    } catch {
      // A thread that fails to load shows the empty state rather than an
      // error: the page around it is still worth reading.
    } finally {
      setLoading(false);
    }
  }, [itemId, itemType, authUserId]);

  // Nothing loads until the thread is scrolled to — on a club page and a review
  // permalink this sits at the bottom, and on the home page's club-pick widget
  // it is behind a disclosure.
  useEffect(() => { if (inView) fetchComments(); }, [inView, fetchComments]);

  /**
   * A websocket only once there is a conversation to watch — see the same note
   * in `TitleTalk`. Realtime is metered by concurrent connection, and a channel
   * held open on an empty thread is a connection spent watching nothing.
   */
  const conversationLive = inView && !!authUserId && (comments.length > 0 || participating);

  useEffect(() => {
    if (!conversationLive) return;
    const channel = supabase
      .channel(`comments-${itemType}-${itemId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "comments", filter: `item_id=eq.${itemId}` },
        () => void fetchComments(),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [conversationLive, itemId, itemType, fetchComments]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); if (!body.trim()) return;
    if (!authUserId) return;
    setSubmitting(true);
    try {
      const message = await postComment(authUserId, itemId, itemType, body, replyTo, about);
      if (message) {
        toast.error(message);
        return;
      }
      setBody("");
      setReplyTo(null);
      setParticipating(true);
      toast.success("Sent");
      // Re-read rather than appending the row we just wrote: `reaction_count`
      // and `viewer_liked` are computed alongside the select, and a locally
      // appended row has neither.
      await fetchComments();
    } catch { toast.error("That didn't send. Try again."); } finally { setSubmitting(false); }
  };

  const remove = async (id: number) => {
    if (!authUserId) return;
    try {
      const message = await deleteComment(authUserId, id);
      if (message) {
        toast.error(message);
        return;
      }
      setComments(p => p.filter(c => c.id !== id));
      toast.success("Deleted");
    } catch { toast.error("That didn't delete. Try again."); }
  };

  const top = comments.filter(c => !c.parent_id);
  const replies = (pid: number) => comments.filter(c => c.parent_id === pid);
  const visible = showAll ? top : top.slice(0, 3);
  const replyingTo = replyTo ? comments.find((c) => c.id === replyTo) ?? null : null;
  const placeholder = about
    ? `Your note on ${episodeLabel(about)}`
    : replyingTo
      ? `Reply to ${replyingTo.users?.username ?? "them"}`
      : itemType === "club"
        ? "Say something to the group"
        : "Add a reply";
  const ready = inView && !(loading && !comments.length);

  return (
    <div ref={ref} className="flex flex-col gap-5">
      {showHeading && <h2 className="text-2xl text-ink-0">{itemType === "review" ? "Replies" : "Talk"}</h2>}

      {!ready ? (
        // Still: two messages-to-be, in their final shape.
        <div aria-hidden className="flex flex-col gap-5">
          {[0, 1].map((i) => (
            <div key={i} className="flex gap-3">
              <span className="size-8 shrink-0 rounded-full bg-hover" />
              <span className="min-w-0 flex-1">
                <span className="block h-3 w-24 rounded-full bg-hover" />
                <span className={`mt-2 block h-11 rounded-card bg-hover ${i ? "w-1/2" : "w-2/3"}`} />
              </span>
            </div>
          ))}
        </div>
      ) : (
        <>
          {/* The composer, as a room's (rooms/Composer): what it answers above the line you're writing. */}
          {isAuthenticated && (
            <div className="flex flex-col gap-2">
              {series && myPlace && (
                <div className="flex flex-col items-start gap-1">
                  <button
                    type="button"
                    onClick={() => setAboutOn((v) => !v)}
                    aria-pressed={aboutOn}
                    className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition-colors ${
                      aboutOn ? "bg-action text-on-action" : "text-ink-300 ring-1 ring-inset ring-line-input hover:bg-hover hover:text-ink-0"
                    }`}
                  >
                    <Tv className="size-4" aria-hidden />
                    About {series.name} {episodeLabel({ s: myPlace[0], e: myPlace[1] })}
                  </button>
                  {aboutOn && <p className="text-xs text-ink-500">It stays closed for each of them until they&apos;ve watched it.</p>}
                </div>
              )}
              {replyingTo && (
                <div className="flex items-center gap-2 rounded-card bg-raised px-3 py-2 text-xs text-ink-400 ring-1 ring-inset ring-line-strong">
                  <CornerDownRight className="size-3.5 shrink-0 text-accent" aria-hidden />
                  <span className="min-w-0 flex-1 truncate font-medium text-ink-0">Replying to {replyingTo.users?.username ?? "a deleted account"}</span>
                  <button
                    type="button"
                    onClick={() => { setReplyTo(null); setBody(""); }}
                    aria-label="Don't reply to them"
                    className="-mr-1 flex size-8 shrink-0 items-center justify-center rounded-full text-ink-500 hover:bg-hover hover:text-ink-0"
                  >
                    <X className="size-3.5" aria-hidden />
                  </button>
                </div>
              )}
              <form onSubmit={submit} className="flex items-end gap-2">
                <label htmlFor={inputId} className="sr-only">
                  {placeholder}
                </label>
                <input
                  id={inputId}
                  ref={inputRef}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder={placeholder}
                  maxLength={2000}
                  enterKeyHint="send"
                  className="min-h-11 min-w-0 flex-1 rounded-card bg-raised px-4 py-2.5 text-base text-ink-0 ring-1 ring-inset ring-line-input placeholder:text-ink-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                />
                <button
                  type="submit"
                  disabled={submitting || !body.trim()}
                  aria-label="Send"
                  aria-busy={submitting || undefined}
                  className="flex size-11 shrink-0 items-center justify-center rounded-full bg-action text-on-action transition-colors hover:bg-action-hover disabled:opacity-40"
                >
                  {submitting ? <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden /> : <ArrowUp className="size-5" aria-hidden />}
                </button>
              </form>
            </div>
          )}

          {/* A comment whose author has deleted their account (row hidden, or no
              author once the account is gone — migration 119) keeps its place
              only while someone else's reply hangs off it, and says so; it never
              borrows a name. "@anon" was a username anyone could register. */}
          {visible.some(c => c.users?.username || replies(c.id).length > 0) && (
            <ul className="flex flex-col gap-5">
              {visible.filter(c => c.users?.username || replies(c.id).length > 0).map(c => (
                <li key={c.id} className="flex gap-3">
                  {c.users?.username ? (
                    <Link href={`/app/profile/${c.users.username}`} tabIndex={-1} aria-hidden className="shrink-0">
                      <Avatar src={c.users.avatar_url} name={c.users.username} size={32} />
                    </Link>
                  ) : (
                    <span aria-hidden className="size-8 shrink-0 rounded-full bg-hover" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="flex items-baseline gap-2 text-sm">
                      {c.users?.username ? (
                        <Link href={`/app/profile/${c.users.username}`} className="truncate font-medium text-ink-0 hover:underline hover:decoration-line-input hover:underline-offset-4">
                          {c.users.username}
                        </Link>
                      ) : (
                        <span className="font-medium text-ink-500">Deleted account</span>
                      )}
                      <time dateTime={c.created_at} className="shrink-0 font-mono text-xs tabular-nums text-ink-500">
                        {timeAgo(c.created_at)}
                      </time>
                    </p>
                    {c.users?.username ? (
                      <div className={said(c.user_id === authUserId)}>
                        {c.season && c.episode ? (
                          <EpisodeTalk
                            body={c.body}
                            ep={{ s: c.season, e: c.episode }}
                            open={c.user_id === authUserId || peeked.has(c.id) || (!!mine && reached(myEps, c.season, c.episode))}
                            onPeek={() => setPeeked((p) => new Set(p).add(c.id))}
                          />
                        ) : (
                          <p className="whitespace-pre-wrap break-words">{c.body}</p>
                        )}
                      </div>
                    ) : (
                      <p className="mt-1 text-sm italic text-ink-500">This comment was deleted.</p>
                    )}
                    {c.users?.username && (
                      <div className="-ml-2 mt-1 flex items-center gap-1">
                        <LikeButton targetType="comment" targetId={c.id} initialCount={c.reaction_count} initialLiked={c.viewer_liked} size="sm" />
                        {isAuthenticated && (
                          <button
                            type="button"
                            onClick={() => { setReplyTo(c.id); setBody(""); inputRef.current?.focus(); }}
                            className="inline-flex min-h-9 items-center rounded-full px-3 text-xs font-medium text-ink-500 transition-colors hover:bg-hover hover:text-ink-0"
                          >
                            Reply
                          </button>
                        )}
                        {/* Only your own comments — the API rejects anything else, and
                            offering an action that will fail is worse than hiding it.
                            Not hover-gated: that made it unreachable on touch. */}
                        {c.user_id === authUserId && (
                          <button
                            type="button"
                            onClick={() => remove(c.id)}
                            aria-label="Delete comment"
                            className="inline-flex size-9 items-center justify-center rounded-full text-ink-500 transition-colors hover:bg-hover hover:text-danger"
                          >
                            <Trash2 className="size-4" aria-hidden />
                          </button>
                        )}
                      </div>
                    )}
                    {replies(c.id).length > 0 && (
                      <ul className="mt-3 flex flex-col gap-4 border-l-2 border-line pl-4">
                        {replies(c.id).map(r => r.users?.username ? (
                          <li key={r.id} className="flex gap-2.5">
                            <Link href={`/app/profile/${r.users.username}`} tabIndex={-1} aria-hidden className="shrink-0">
                              <Avatar src={r.users.avatar_url} name={r.users.username} size={24} />
                            </Link>
                            <div className="min-w-0 flex-1">
                              <p className="flex items-baseline gap-2 text-sm">
                                <Link href={`/app/profile/${r.users.username}`} className="truncate font-medium text-ink-0 hover:underline hover:decoration-line-input hover:underline-offset-4">
                                  {r.users.username}
                                </Link>
                                <time dateTime={r.created_at} className="shrink-0 font-mono text-xs tabular-nums text-ink-500">
                                  {timeAgo(r.created_at)}
                                </time>
                              </p>
                              <div className={said(r.user_id === authUserId, true)}>
                                {r.season && r.episode ? (
                                  <EpisodeTalk
                                    body={r.body}
                                    ep={{ s: r.season, e: r.episode }}
                                    open={r.user_id === authUserId || peeked.has(r.id) || (!!mine && reached(myEps, r.season, r.episode))}
                                    onPeek={() => setPeeked((p) => new Set(p).add(r.id))}
                                  />
                                ) : (
                                  <p className="whitespace-pre-wrap break-words">{r.body}</p>
                                )}
                              </div>
                              <div className="-ml-2 mt-1 flex items-center">
                                <LikeButton targetType="comment" targetId={r.id} initialCount={r.reaction_count} initialLiked={r.viewer_liked} size="sm" />
                              </div>
                            </div>
                          </li>
                        ) : (
                          <li key={r.id} className="text-xs italic text-ink-500">A reply from a deleted account was removed.</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}

          {top.length > 3 && (
            <button type="button" onClick={() => setShowAll(!showAll)} aria-expanded={showAll} className="btn-ghost min-h-11 self-start">
              {showAll ? (
                <>
                  <ChevronUp className="size-4" aria-hidden />
                  Show less
                </>
              ) : (
                <>
                  <ChevronDown className="size-4" aria-hidden />
                  Show all {top.length}
                </>
              )}
            </button>
          )}
          {!isAuthenticated && (
            <p className="text-sm text-ink-500">
              <Link href="/login" className="font-medium text-ink-0 underline decoration-line-input underline-offset-4">
                Sign in
              </Link>{" "}
              to join in.
            </p>
          )}
        </>
      )}
    </div>
  );
}

/**
 * What someone said, as a room says it (rooms/RoomItems' bubbles): yours on
 * the selected fill, everyone else's on a card with a hairline.
 */
function said(mine: boolean, small = false): string {
  return `mt-1 w-fit max-w-full rounded-card px-3.5 py-2 leading-relaxed ${small ? "text-sm" : "text-base"} ${
    mine ? "bg-active text-ink-0" : "bg-raised text-ink-300 ring-1 ring-inset ring-line"
  }`;
}

/**
 * Talk about one episode (migration 126): the episode on top; the words once
 * you've reached it (yours always), or when you choose "Show anyway".
 */
function EpisodeTalk({ body, ep, open, onPeek }: { body: string; ep: { s: number; e: number }; open: boolean; onPeek: () => void }) {
  return (
    <>
      <span className="mb-1 flex items-center gap-1.5 font-mono text-xs uppercase tracking-wide text-ink-500">
        <Tv className="size-3.5" aria-hidden />
        About {episodeLabel(ep)}
      </span>
      {open ? (
        <p className="whitespace-pre-wrap break-words">{body}</p>
      ) : (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-500">
          <Lock className="size-3.5 shrink-0" aria-hidden />
          Opens when you&apos;ve watched {episodeLabel(ep)}.
          <button type="button" onClick={onPeek} className="min-h-11 font-medium text-ink-300 underline decoration-line-input underline-offset-4 hover:text-ink-0">
            Show anyway
          </button>
        </p>
      )}
    </>
  );
}

function timeAgo(iso: string): string {
  const d = Date.now() - new Date(iso).getTime();
  const m = Math.floor(d/60000);
  if (m<1) return "now"; if (m<60) return `${m}m`; const h = Math.floor(m/60);
  if (h<24) return `${h}h`; const days = Math.floor(h/24);
  if (days<30) return `${days}d`; return new Date(iso).toLocaleDateString("en-US",{month:"short",day:"numeric"});
}
