"use client";

import { useEffect, useId, useRef, useState, useCallback } from "react";
import Link from "@components/ui/AppLink";
import { useMediaInteraction } from "@/app/contextAPI/MediaInteractionProvider";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { ArrowUp, ChevronDown, ChevronUp, CornerDownRight, LoaderCircle, Trash2, X } from "lucide-react";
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
 * The replies under a take, which anyone can read. It looks like a room
 * (rooms/RoomItems): faces, a name and a time over what each person said, and
 * the line you're writing with what it answers above it. A group's talk is
 * its own conversation (rooms/GroupTalk).
 */
export default function Comments({ itemId, itemType }: { itemId: string; itemType: string }) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);
  const [body, setBody] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [replyTo, setReplyTo] = useState<number|null>(null);
  const [showAll, setShowAll] = useState(false);
  const [participating, setParticipating] = useState(false);
  const { ref, inView } = useInView<HTMLDivElement>();
  const { isAuthenticated } = useMediaInteraction();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const { user: authUser } = useAuth();
  const authUserId = authUser?.id ?? null;

  /**
   * Read straight from Postgres — `comments_select_public` is `USING (true)`,
   * so `/api/comments` was a Vercel function forwarding a public select. This
   * component renders on every take's page, so it ran on a lot of views.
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

  // Nothing loads until the thread is scrolled to: it sits at the bottom of the page.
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
      const message = await postComment(authUserId, itemId, itemType, body, replyTo);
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
  const placeholder = replyingTo ? `Reply to ${replyingTo.users?.username ?? "them"}` : "Add a reply";
  const ready = inView && !(loading && !comments.length);

  return (
    <div ref={ref} className="flex flex-col gap-5">
      <h2 className="text-2xl text-ink-0">Replies</h2>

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
                  className="min-h-11.5 min-w-0 flex-1 rounded-full bg-raised px-4 py-2.5 text-base text-ink-0 ring-1 ring-inset ring-line-input placeholder:text-ink-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                />
                <button
                  type="submit"
                  disabled={submitting || !body.trim()}
                  aria-label="Send"
                  aria-busy={submitting || undefined}
                  className="grid size-11.5 shrink-0 place-items-center rounded-full bg-inverse text-ink-900 transition-colors hover:bg-inverse-2 disabled:cursor-default disabled:hover:bg-inverse"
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
                        <p className="whitespace-pre-wrap wrap-break-word">{c.body}</p>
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
                                <p className="whitespace-pre-wrap wrap-break-word">{r.body}</p>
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

/** What someone said, as a room says it (rooms/RoomItems' bubbles). */
function said(mine: boolean, small = false): string {
  return `mt-1 w-fit max-w-full rounded-2xl px-3.5 py-2 leading-snug ${small ? "text-sm" : "text-base"} ${mine ? "bg-inverse text-ink-900" : "border border-line bg-raised text-ink-0"}`;
}

function timeAgo(iso: string): string {
  const d = Date.now() - new Date(iso).getTime();
  const m = Math.floor(d/60000);
  if (m<1) return "now"; if (m<60) return `${m}m`; const h = Math.floor(m/60);
  if (h<24) return `${h}h`; const days = Math.floor(h/24);
  if (days<30) return `${days}d`; return new Date(iso).toLocaleDateString("en-US",{month:"short",day:"numeric"});
}
