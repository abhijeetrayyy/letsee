"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import useSWR, { mutate as globalMutate } from "swr";
import Link from "@components/ui/AppLink";
import { Lock, PenLine, Send, Trash2, X } from "lucide-react";
import Avatar from "@components/ui/Avatar";
import StarRating from "@components/ui/StarRating";
import { formatStars } from "@/utils/ratingScale";
import { useMediaInteraction } from "@/app/contextAPI/MediaInteractionProvider";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { supabase } from "@/utils/supabase/client";
import {
  deleteMyTake,
  fetchTakesForTitle,
  saveMyTake,
  type TakeIdentity,
} from "@/lib/db/takes";
import {
  deleteComment,
  fetchComments,
  postComment,
  type CommentRow,
} from "@/lib/db/comments";
import { fetchRoomList } from "@/lib/db/rooms";
import { NA } from "@/utils/takes";
import { roomKey, takesKey as buildTakesKey, commentsKey as buildCommentsKey } from "@/lib/db/keys";
import { useInView } from "@/hooks/useInView";
import { useDraft } from "@/hooks/useDraft";
import LogViewing from "./LogViewing";

/**
 * One composer, one thread.
 *
 * The detail page used to carry two boxes: "Your take" and, further down,
 * "Discussion". That asked the reader to decide *which box a thought belongs
 * in before they had finished having it* — and the honest answer was often
 * "both", or "I don't know", which resolves to writing nothing. Labelling the
 * two boxes more clearly does not fix it, because the problem is the fork, not
 * the signage.
 *
 * So there is one place to type. What you write is yours until you say
 * otherwise; if you post it, it becomes the first thing you said in the thread
 * and other people can answer it. Private and public stop being two
 * destinations and become one decision about one piece of writing — which is
 * what D1 set out to do and stopped one step short of.
 */

type Mine = { score: number | null; body: string | null; isPublic: boolean; forUs?: boolean } | null;
type Other = {
  username: string;
  avatarUrl: string | null;
  score: number | null;
  body: string;
  updatedAt: string;
  forUs?: boolean;
};
/**
 * The prompt is the single highest-leverage thing on this component.
 *
 * A blank textarea asks you to *generate* something against a standard nobody
 * states, which is why most people close it. A question asks you to *complete*
 * something — and these questions are all about memory and feeling rather than
 * craft, because craft invites the comparison that stops people writing.
 * Nobody can be wrong about what stayed with them.
 *
 * Chosen by title id rather than at random so it does not change under you
 * between renders.
 */
const PROMPTS = [
  "What stayed with you?",
  "What did it remind you of?",
  "Who did you watch it with?",
  "What were you expecting?",
  "Which bit are you still thinking about?",
  "How did it leave you feeling?",
];

function when(iso: string): string {
  const d = new Date(iso);
  const days = Math.floor((Date.now() - d.getTime()) / 86400000);
  if (Number.isNaN(days)) return "";
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 7) return `${days}d ago`;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export default function TitleTalk({
  itemId,
  itemType,
  scope = "title",
  seasonNumber,
  episodeNumber,
  itemName,
  imageUrl,
  genres,
  isAuthenticated: isAuthenticatedProp,
  startWriting = false,
}: {
  itemId: string;
  itemType: "movie" | "tv";
  /** A series, one of its seasons, or one episode — the same three D1 defined. */
  scope?: "title" | "season" | "episode";
  seasonNumber?: number;
  episodeNumber?: number;
  itemName?: string;
  imageUrl?: string | null;
  genres?: string[];
  /**
   * Optional, and the fallback is the point.
   *
   * The two detail pages render this from inside a client component and
   * already hold the answer, so they pass it. The season and episode pages
   * render it from a *server* component — and computing this prop there meant
   * a `supabase.auth.getUser()` in the render, which is a session read, which
   * is what made both of those pages uncacheable and had them rebuilding from
   * scratch on every crawler hit.
   *
   * The provider below is mounted on `/app` in `app/app/layout.tsx`, so it
   * covers every caller. Reading it here costs one context lookup that has
   * already happened; reading it on the server cost the whole page its cache.
   */
  isAuthenticated?: boolean;
  /** Open on the empty box: "Log it with words" on an episode was the ask to write. */
  startWriting?: boolean;
}) {
  // `comments` is keyed on its own id space, and a season or an episode needs a
  // composite id so two seasons of one show don't share a thread.
  const commentsItemType = scope === "title" ? itemType : scope;
  const commentsItemId =
    scope === "title"
      ? itemId
      : scope === "season"
        ? `${itemId}-s${seasonNumber}`
        : `${itemId}-s${seasonNumber}-e${episodeNumber}`;

  const { user } = useAuth();
  const viewerId = user?.id ?? null;
  // The words stay folded behind one button until someone wants to write;
  // an empty box on every page asks a question nobody came to answer.
  const [wantsToWrite, setWriting] = useState(false);
  const writing = wantsToWrite || startWriting;

  /**
   * The identity of the thing being talked about, in the shape `takes` stores.
   *
   * `NA` is -1 and means "not applicable at this scope" — not 0, because season
   * 0 is specials. It matches the `takes_scope_shape` constraint, so building
   * it here rather than serialising into a query string means a malformed
   * identity is a type error instead of a 400 at runtime.
   */
  const identity = useMemo<TakeIdentity>(
    () => ({
      itemId: String(itemId),
      itemType,
      scope,
      seasonNumber: scope === "title" ? NA : (seasonNumber ?? NA),
      episodeNumber: scope === "episode" ? (episodeNumber ?? NA) : NA,
    }),
    [itemId, itemType, scope, seasonNumber, episodeNumber],
  );

  const takesKey = buildTakesKey(
    identity.itemId,
    identity.itemType,
    identity.scope,
    identity.seasonNumber,
    identity.episodeNumber,
    viewerId,
  );
  const commentsKey = buildCommentsKey(commentsItemId, commentsItemType, viewerId);

  /**
   * Nothing is fetched until this section is approached.
   *
   * The composer and the thread sit below the synopsis, the cast row and the
   * trailers on every detail page. Two queries each, on every page view,
   * whether or not anyone scrolls that far — and the answer for most titles is
   * an empty thread and no take, which is a round trip to be told nothing has
   * happened.
   */
  const { ref, inView } = useInView<HTMLElement>();

  const {
    data: takes,
    mutate: mutateTakes,
    isLoading,
  } = useSWR(inView ? takesKey : null, () => fetchTakesForTitle(identity, viewerId));
  const { data: comments, mutate: mutateComments } = useSWR<CommentRow[]>(
    inView ? commentsKey : null,
    () => fetchComments(commentsItemId, commentsItemType, viewerId),
  );

  /**
   * ── When a thread earns a websocket ───────────────────────────────────────
   * The first version of this subscribed on mount, which meant a realtime
   * channel per visitor per title page — thousands of sockets held open to
   * watch threads that are empty and will stay empty for the length of the
   * visit. Realtime is metered by concurrent connections, so that is a bill for
   * watching nothing happen, and it is exactly the resource this app should not
   * be spending by default.
   *
   * A live thread is worth it when there is a conversation to be live *about*:
   * somebody has already written something, or the viewer just did and is
   * plausibly waiting for an answer. Otherwise the thread refreshes when this
   * section is scrolled to, when the viewer posts, and when the tab is focused,
   * which is what SWR already does for free.
   *
   * `comments` is in the publication as of migration 087.
   */
  const [participating, setParticipating] = useState(false);
  const conversationLive = inView && !!viewerId && ((comments?.length ?? 0) > 0 || participating);

  useEffect(() => {
    if (!conversationLive) return;
    const channel = supabase
      .channel(`thread-${commentsItemType}-${commentsItemId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "comments",
          filter: `item_id=eq.${commentsItemId}`,
        },
        () => void mutateComments(),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [conversationLive, commentsItemId, commentsItemType, mutateComments]);

  const { refresh: refreshInteractions, isAuthenticated: isAuthenticatedFromContext } =
    useMediaInteraction();
  // The prop wins when a caller passes one — see the note on it above.
  const isAuthenticated = isAuthenticatedProp ?? isAuthenticatedFromContext;

  /**
   * TheRoom sits directly below this composer on the movie and TV pages and is
   * fed by a completely separate SWR key, so rating a title here left the panel
   * eight hundred pixels down still showing the old average, the old "N people
   * rated this", and `viewerScore: null` — its audience sentence even subtracts
   * the viewer's own vote, so the arithmetic was wrong too. The key is
   * reconstructible from props, and mutating it when TheRoom is not mounted
   * (season and episode scopes) is a harmless no-op.
   *
   * The provider refresh is the other half: the star widgets on cards read
   * their score from MediaInteractionProvider, which this path never touched.
   */
  const refreshRoom = async () => {
    await Promise.all([
      globalMutate(roomKey(itemId, itemType)),
      refreshInteractions(),
    ]).catch(() => {});
  };

  const mine = takes?.mine ?? null;

  /**
   * The draft outlives the page now.
   *
   * It used to be `useState(null)` and nothing else, so tapping a cast member
   * — from inside a thread full of links, on the page whose entire purpose is
   * to get someone to write — discarded the writing with no warning and no way
   * back. The key carries the viewer as well as the title, because a shared
   * browser must not hand one person's unsent sentence to the next.
   */
  const draftKey = viewerId
    ? `letsee:draft:${viewerId}:${identity.itemType}:${identity.itemId}:${identity.scope}:${identity.seasonNumber}:${identity.episodeNumber}`
    : null;
  const {
    value: draft,
    set: setDraft,
    clear: clearDraft,
    restored: draftRestored,
  } = useDraft(draftKey, mine?.body ?? "", !isLoading);
  /**
   * In-flight score only — `undefined` means "nothing pending, read the server".
   *
   * It cannot be `number | null` with null meaning "not editing", because null
   * is also a real value now: it is what clearing a rating sends.
   */
  const [pending, setPending] = useState<number | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [replyError, setReplyError] = useState<string | null>(null);

  // `null` means "not editing" — fall back to whatever is saved.
  const text = draft ?? mine?.body ?? "";
  const rating = pending !== undefined ? pending : (mine?.score ?? null);
  /**
   * Prose only. The score is no longer a draft — it commits on tap — so
   * counting it here would leave a card that has finished saving looking like
   * it still had unsaved work in it.
   */
  const dirty = draft !== null;

  /**
   * What the diary knows about this title: how many times, and whether the
   * latest was a rewatch. `LogViewing` owns the data and reports up.
   */
  const [viewingState, setViewingState] = useState<{ count: number; lastIsRewatch: boolean }>({
    count: 0,
    lastIsRewatch: false,
  });

  const prompt = useMemo(() => {
    /**
     * A rewatch gets Russell & Levy's question. Reconsumption is how people
     * measure their own change against a fixed text — the prompt should ask
     * about the change, not about the film.
     */
    if (viewingState.lastIsRewatch) return "What did you notice this time that you didn't before?";
    const seed = Math.abs(Number(itemId) || 0) + (seasonNumber ?? 0) * 7 + (episodeNumber ?? 0);
    return PROMPTS[seed % PROMPTS.length];
  }, [itemId, seasonNumber, episodeNumber, viewingState.lastIsRewatch]);

  /**
   * `forUs` is passed when the button says who it's for: *Keep private* means
   * only you, so it must not leave words readable by the people who were
   * there just because the take was "us" before. Left undefined (the shelf
   * toggle), the stored audience is kept.
   */
  const save = async (isPublic: boolean, forUs?: boolean) => {
    if (!text.trim() && rating == null) return;
    if (!viewerId) return;
    setBusy(true);
    setError(null);
    try {
      /**
       * Straight to Postgres, through the same `saveTake` the route called.
       *
       * The rules that make this hard — a visibility change has to MOVE the
       * take rather than insert a second row beside it, the legacy mirror onto
       * `user_ratings` and `watched_items`, the diary note going through
       * `set_my_diary_notes` because 076 revoked SELECT on `review_text` — all
       * live in `@/utils/takes` and are called, not re-implemented. What is
       * gone is the Vercel function that used to sit in front of them holding
       * a Supabase client of a different type.
       */
      const message = await saveMyTake(viewerId, identity, {
        score: rating,
        body: text,
        isPublic,
        forUs,
        itemName,
        imageUrl,
        genres,
      });
      if (message) throw new Error(message);
      clearDraft();
      setPending(undefined);
      await mutateTakes();
      await refreshRoom();
    } catch (e) {
      setError(readable(e));
    } finally {
      setBusy(false);
    }
  };

  /**
   * A rating commits on tap. One gesture is the whole act.
   *
   * It deliberately sends `mine?.body`, never the live `draft`: tapping a star
   * must not quietly commit prose the writer has not decided about yet. The two
   * controls in this card do genuinely different things, and this is the line
   * between them.
   *
   * `isPublic` echoes whatever the existing take already is, so rating never
   * changes the visibility of writing that is already there.
   */
  const saveScore = async (next: number | null) => {
    if (!viewerId) return;
    setPending(next);
    setBusy(true);
    setError(null);
    try {
      /**
       * Clearing the last rating is a delete, not a save.
       *
       * `saveTake` rejects a take with no score and no body — it is the
       * `takes_not_empty` constraint stated in a message — so the PUT route
       * routed that case to the delete handler instead. That routing was in the
       * route, which meant it disappeared the moment the client called
       * `saveTake` directly: clearing the only star on a title with no writing
       * would have surfaced "Nothing to save." to somebody who had just asked
       * for exactly that.
       */
      const body = mine?.body ?? "";
      const isPublic = mine?.isPublic ?? false;
      const message =
        next === null && !body.trim()
          ? await deleteMyTake(viewerId, identity, isPublic)
          : await saveMyTake(viewerId, identity, {
              score: next,
              body,
              isPublic,
              itemName,
              imageUrl,
              genres,
            });
      if (message) throw new Error(message);
      await mutateTakes();
      await refreshRoom();
    } catch (e) {
      setError(readable(e));
    } finally {
      // Either way, stop overriding the server — on success it now agrees, and
      // on failure the stars must snap back rather than lie about being saved.
      setPending(undefined);
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!viewerId) return;
    setBusy(true);
    setError(null);
    try {
      const message = await deleteMyTake(viewerId, identity, mine?.isPublic ?? false);
      if (message) {
        setError(message);
        return;
      }
      clearDraft();
      setPending(undefined);
      await mutateTakes();
      await refreshRoom();
    } finally {
      setBusy(false);
    }
  };

  const postReply = async () => {
    const body = reply.trim();
    if (!body || !viewerId) return;
    setBusy(true);
    setReplyError(null);
    try {
      const message = await postComment(viewerId, commentsItemId, commentsItemType, body);
      if (message) {
        // A failed reply used to say nothing at all: the input kept its text,
        // nothing appeared in the thread, and the only way to find out why was
        // the network tab. The rate-limit trigger writes a sentence meant to be
        // read — this is where it gets read.
        setReplyError(message);
        return;
      }
      setReply("");
      setParticipating(true);
      await mutateComments();
    } finally {
      setBusy(false);
    }
  };

  /** Remove one of the viewer's own replies. */
  const removeReply = useCallback(
    async (id: number) => {
      if (!viewerId) return;
      setBusy(true);
      setReplyError(null);
      try {
        const message = await deleteComment(viewerId, id);
        if (message) setReplyError(message);
        await mutateComments();
      } finally {
        setBusy(false);
      }
    },
    [viewerId, mutateComments],
  );

  /**
   * Who wrote what they thought, your people first. The people list is the one
   * People and the rooms already hold (same key), and it's only asked for when
   * there is a take to place.
   */
  const others = useMemo(() => takes?.others ?? [], [takes]);
  const { data: rooms } = useSWR(viewerId && others.length > 0 ? ["rooms", viewerId] : null, () => fetchRoomList(viewerId!), { revalidateOnFocus: false });
  const yours = useMemo(() => new Set((rooms?.people ?? []).map((p) => p.person.username)), [rooms]);
  const fromYours = others.filter((o) => yours.has(o.username));
  const quotes = [
    { label: "From your people", rows: fromYours },
    { label: fromYours.length > 0 ? "From others here" : "From people here", rows: others.filter((o) => !yours.has(o.username)) },
  ].filter((g) => g.rows.length > 0);

  /**
   * The conversation, newest first. A flat thread, so a comment whose author
   * has deleted their account simply leaves it: it used to stay as "someone",
   * linking to the profile of whoever registers that name.
   */
  const replies = (comments ?? []).filter((c) => c.users?.username).sort((a, b) => b.created_at.localeCompare(a.created_at));

  // The one box: your viewings, your rating, and your words about it.
  const composer = !isAuthenticated ? (
    <p className="text-sm text-ink-400">
      <Link href="/login" className="font-medium text-accent underline decoration-line-input underline-offset-4 hover:text-accent-soft">
        Sign in
      </Link>{" "}
      to write about this.
    </p>
  ) : isLoading ? (
    // The shape of what's coming, still: the rating strip, then Write about it.
    <div role="status" className="space-y-3">
      <span className="sr-only">Loading your rating</span>
      <div aria-hidden className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-card border border-line-strong px-4 py-3.5">
        <span className="h-3 w-20 rounded-full bg-hover" />
        <span className="h-9 w-52 max-w-full rounded-full bg-hover" />
      </div>
      <span aria-hidden className="block h-11 w-40 rounded-full bg-hover" />
    </div>
  ) : (
    <>
    {/* When, where, and who was there — the dated half of the diary.
        Title scope only: a season or an episode is dated by its own
        watched_episodes rows, and a viewing belongs to the whole thing. */}
    {scope === "title" && (
      <LogViewing
        itemId={identity.itemId}
        itemType={itemType}
        itemName={itemName}
        imageUrl={imageUrl}
        genres={genres}
        viewerId={viewerId}
        onChange={setViewingState}
        onLogged={refreshRoom}
        withLogButton={false}
      />
    )}
    {/* Its own strip, outside the card below.
        The card's boundary is what says the buttons inside it act on what
        is inside it. Stacking a control that commits on tap above a control
        that commits on a named button, inside one border, would re-create
        the "which box does this go in" fork this component exists to
        remove — you would not be able to tell by looking whether a filled
        star was saved or still a draft. */}
    <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-card border border-line-strong px-4 py-3.5">
      <span className="text-sm text-ink-400">Your rating</span>
      <StarRating
        value={rating}
        onChange={saveScore}
        size="xl"
        allowClear
        disabled={busy}
        label={itemName}
      />
      {/* Appears only once a rating is actually stored, so the card
          acknowledges the act with an available action rather than with a
          sentence about it. It is also the undo for a mis-tap. */}
      {rating != null && (
        <button
          type="button"
          disabled={busy}
          onClick={() => saveScore(null)}
          aria-label="Clear rating"
          className="grid size-9 place-items-center rounded-full text-ink-500 transition-colors hover:bg-hover hover:text-danger disabled:opacity-50"
        >
          <X className="size-4" aria-hidden />
        </button>
      )}
    </div>

    {!writing && !text.trim() && !mine?.body ? (
      <button
        type="button"
        onClick={() => setWriting(true)}
        className="inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-medium text-ink-200 ring-1 ring-inset ring-line-input transition-colors hover:bg-hover hover:text-ink-0"
      >
        <PenLine className="size-4" aria-hidden />
        Write about it
      </button>
    ) : (
    <div className="rounded-card border border-line-strong p-4 sm:p-5">
      <textarea
        autoFocus={writing && !mine?.body}
        value={text}
        onChange={(e) => setDraft(e.target.value)}
        rows={3}
        maxLength={5000}
        // The prompt IS the label. There is no heading above this box
        // telling you what kind of writing belongs in it, because that is
        // the question that stops people.
        placeholder={prompt}
        className="w-full resize-y rounded-control bg-raised px-3.5 py-3 font-display text-lg leading-relaxed text-ink-0 ring-1 ring-inset ring-line-input placeholder:font-sans placeholder:text-base placeholder:text-ink-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
      />

      {/* Said out loud, once.
          Text appearing in a box the author does not remember filling is
          unsettling if it is unexplained — and the explanation is also the
          reassurance: nothing was posted, nothing was lost. It clears the
          moment they touch the keyboard, because from then on it is not a
          recovered draft, it is what they are writing. */}
      {draftRestored && (
        <p className="mt-2 text-xs text-ink-500">
          Picked up where you left off. Still only visible to you.
        </p>
      )}

      {/* Absent, not disabled.
          These buttons govern the writing and nothing else now, so with no
          writing there is nothing for them to govern. A greyed-out pair
          makes a claim about the person looking at it — it says the thing
          they just did was not enough. An absent pair makes no claim, which
          is what lets a rating on its own read as a finished act rather
          than an abandoned draft. */}
      {(text.trim() || mine?.body) && (
        <div className="mt-3 flex flex-wrap items-center justify-end gap-x-3 gap-y-3">
          {mine?.body && !dirty ? (
            <>
              <span className="text-xs text-ink-500">
                {mine.isPublic ? "Posted" : mine.forUs ? "You and the people who were there" : "Only you can see this"}
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() => save(!mine.isPublic)}
                className="btn-secondary min-h-9 disabled:opacity-50"
              >
                {mine.isPublic ? "Make private" : "Post it"}
              </button>
            </>
          ) : (
            <>
              {/* Two named actions rather than a toggle plus one Save. The
                  toggle made publishing a thing you might do by accident,
                  and its label had to describe an audience — which is
                  exactly what makes a blank box feel watched. */}
              <button
                type="button"
                disabled={busy || !text.trim()}
                onClick={() => save(false, false)}
                className="btn-secondary min-h-9 disabled:opacity-40"
              >
                <Lock className="size-3.5" aria-hidden /> Keep private
              </button>
              {/* Only where the take is already for the people who were
                  there: keeping it that way is then an explicit choice. */}
              {mine?.forUs && (
                <button
                  type="button"
                  disabled={busy || !text.trim()}
                  onClick={() => save(false, true)}
                  className="btn-secondary min-h-9 disabled:opacity-40"
                >
                  Keep for us
                </button>
              )}
              <button
                type="button"
                disabled={busy || !text.trim()}
                onClick={() => save(true)}
                className="btn-primary min-h-9 disabled:opacity-40"
              >
                Post it
              </button>
            </>
          )}
          {/* Outside the branch on purpose. Emptying the textarea moves you
              into the draft branch, where both buttons are correctly dead —
              and without this there would be no live control left to commit
              the deletion with. */}
          {mine?.body && (
            <button
              type="button"
              disabled={busy}
              onClick={remove}
              aria-label="Delete"
              className="grid size-9 place-items-center rounded-full text-ink-500 transition-colors hover:bg-hover hover:text-danger disabled:opacity-50"
            >
              <Trash2 className="size-4" aria-hidden />
            </button>
          )}
        </div>
      )}

      {error && <p className="mt-2 text-xs text-danger">{error}</p>}
    </div>
    )}
    </>
  );

  const said = (
    <div className="space-y-3.5">
      {quotes.length === 0 && takes ? (
        <p className="text-sm text-ink-400">Nobody here has written about {scope === "episode" ? "this episode" : "it"} yet.</p>
      ) : (
        quotes.map((group) => (
          <div key={group.label} className="space-y-3.5">
            <h3 className="font-mono text-xs font-medium uppercase tracking-wider text-ink-500">{group.label}</h3>
            {group.rows.map((o) => (
              <Quote key={`${o.username}:${o.updatedAt}`} take={o} />
            ))}
          </div>
        ))
      )}
    </div>
  );

  return (
    <section ref={ref} className="space-y-6">
      {/* On a title you came to read what people said, and your own tools are in
          the hero too; on an episode you've just finished it, so yours come first. */}
      {scope === "episode" ? (
        <>
          {composer}
          {said}
        </>
      ) : (
        <>
          {said}
          <div>{composer}</div>
        </>
      )}

      {/* ── The one thread ──────────────────────────────────────────────── */}
      {/* Its own heading and a rule above it: sitting straight under your
          rating, the reply box read as part of your entry — a third place to
          write — when it is the conversation everyone on this page shares. */}
      {(replies.length > 0 || isAuthenticated) && (
        <div className="space-y-3 border-t border-line pt-5">
          <div>
            <h3 className="text-sm font-semibold text-ink-0">Talk about it</h3>
            {replies.length === 0 && <p className="mt-0.5 text-sm text-ink-500">Anyone who opens this page can read what you say here.</p>}
          </div>
          {replies.map((c) => (
            <article key={c.id} className="flex gap-3">
              <Link href={`/app/profile/${c.users!.username}`} className="shrink-0">
                <Avatar src={c.users!.avatar_url ?? null} name={c.users!.username!} size={28} />
              </Link>
              <div className="min-w-0 flex-1">
                <p className="text-sm text-ink-500">
                  <Link href={`/app/profile/${c.users!.username}`} className="font-semibold text-ink-0 hover:underline">
                    {c.users!.username}
                  </Link>{" "}
                  · {when(c.created_at)}
                </p>
                <p className="mt-0.5 whitespace-pre-line text-sm leading-relaxed text-ink-300">{c.body}</p>
              </div>
              {/* Yours to take back: a reply posted by mistake doesn't have to
                  stay. A take is removed from its own card, which also clears
                  the mirror rows. */}
              {c.user_id === viewerId && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => removeReply(c.id)}
                  aria-label="Delete reply"
                  className="-mt-2 grid size-11 shrink-0 place-items-center self-start rounded-full text-ink-600 transition-colors hover:bg-hover hover:text-danger disabled:opacity-50"
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              )}
            </article>
          ))}
          {isAuthenticated && (
            <div className="flex gap-2">
              <input
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && postReply()}
                maxLength={2000}
                placeholder={replies.length > 0 ? "Say something back…" : "Start the conversation…"}
                aria-label={replies.length > 0 ? "Reply" : "Start the conversation"}
                className="min-h-11 min-w-0 flex-1 rounded-control border border-line-input bg-raised px-3 text-base text-ink-0 placeholder:text-ink-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              />
              <button
                type="button"
                onClick={postReply}
                disabled={busy || !reply.trim()}
                aria-label="Send"
                className="grid size-11 shrink-0 place-items-center rounded-full bg-inverse text-ink-900 transition-colors hover:bg-inverse-2 disabled:opacity-40"
              >
                <Send className="size-4" aria-hidden />
              </button>
            </div>
          )}
          {replyError && <p className="text-xs text-danger">{replyError}</p>}
        </div>
      )}
    </section>
  );
}

/** Past this many characters a take folds to its first lines, so one long one doesn't take the column. */
const LONG_TAKE = 320;

/** What one person wrote, as a quote (Main board): their words in the serif on a white card, then who and their stars. */
function Quote({ take }: { take: Other }) {
  const [open, setOpen] = useState(false);
  const long = take.body.length > LONG_TAKE;
  const facts = [
    typeof take.score === "number" && take.score > 0 ? `${formatStars(take.score)} ${formatStars(take.score) === "1" || formatStars(take.score) === "½" ? "star" : "stars"}` : null,
    when(take.updatedAt),
    take.forUs ? "to the people who were there" : null,
  ].filter(Boolean);
  return (
    <figure className="rounded-card bg-raised p-4 ring-1 ring-inset ring-line sm:p-5">
      <blockquote className={`whitespace-pre-line font-display text-lg leading-snug text-ink-0 sm:text-2xl sm:leading-snug ${long && !open ? "line-clamp-6" : ""}`}>“{take.body.trim()}”</blockquote>
      {long && (
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="mt-1 inline-flex min-h-11 items-center text-sm font-medium text-accent underline-offset-4 hover:underline">
          {open ? "Show less" : `Read ${take.username}’s take in full`}
        </button>
      )}
      <figcaption className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm">
        <Link href={`/app/profile/${take.username}`} className="flex items-center gap-2.5 font-semibold text-ink-0 hover:underline">
          <span aria-hidden className="flex shrink-0">
            <Avatar src={take.avatarUrl} name={take.username} size={28} />
          </span>
          {take.username}
        </Link>
        <span className="text-ink-500">{facts.join(" · ")}</span>
      </figcaption>
    </figure>
  );
}

/** A thrown save error in words the reader can act on: our own messages pass through, the network's don't. */
function readable(e: unknown): string {
  if (e instanceof TypeError) return "That didn't save. Check your connection and try again.";
  const message = e instanceof Error ? e.message : "";
  return message && !/violates|constraint|column|relation|syntax|JWT|PGRST/i.test(message) ? message : "That didn't save. Try again.";
}
