"use client";

import { useEffect, useState, useCallback } from "react";
import { Heart } from "lucide-react";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { fetchReactionState, toggleReaction } from "@/lib/db/reactions";

type LikeButtonProps = {
  targetType: string;
  targetId: number;
  initialCount?: number;
  initialLiked?: boolean;
  /** `sm` for dense rows (a comment's actions); `md`, the default, beside other 44px controls. */
  size?: "sm" | "md";
  onToggle?: (liked: boolean, count: number) => void;
};

/**
 * A like: a quiet ink heart, filled when it's yours. Not red — red means
 * something went wrong or can't be undone — and the count stays a small mono
 * label beside it, never the headline (docs/design/PHILOSOPHY.md §9).
 */
export default function LikeButton({
  targetType,
  targetId,
  initialCount: initialCountProp,
  initialLiked: initialLikedProp,
  size = "md",
  onToggle,
}: LikeButtonProps) {
  const hasInitialState = initialCountProp !== undefined || initialLikedProp !== undefined;
  const [liked, setLiked] = useState(initialLikedProp ?? false);
  const [count, setCount] = useState(initialCountProp ?? 0);
  const [loading, setLoading] = useState(false);
  const [initDone, setInitDone] = useState(hasInitialState);
  const { user } = useAuth();
  const userId = user?.id ?? null;

  /**
   * Read on mount — skipped entirely when the caller already provided
   * `initialCount`/`initialLiked` (the comment thread batches them alongside
   * its own query), so a page rendering many of these does not fire one read
   * per button.
   *
   * Both this and the toggle below went through `/api/reactions/toggle`. A like
   * is the cheapest possible write and it was costing a function invocation;
   * `reactions_select_all` and the two `_self` policies make it something the
   * viewer's own token can do.
   */
  const fetchState = useCallback(async () => {
    try {
      const state = await fetchReactionState(userId, targetType, targetId);
      setLiked(state.liked);
      setCount(state.count);
    } catch {
      // A like count that fails to load is not worth an error state.
    } finally {
      setInitDone(true);
    }
  }, [targetType, targetId, userId]);

  useEffect(() => {
    if (hasInitialState) return;
    fetchState();
  }, [fetchState, hasInitialState]);

  const toggle = async () => {
    if (loading || !userId) return;
    setLoading(true);

    // Optimistic update
    const prevLiked = liked;
    const prevCount = count;
    setLiked(!liked);
    setCount(liked ? count - 1 : count + 1);

    try {
      const result = await toggleReaction(userId, targetType, targetId);
      setLiked(result.liked);
      setCount(result.count);
      onToggle?.(result.liked, result.count);
    } catch {
      setLiked(prevLiked);
      setCount(prevCount);
    } finally {
      setLoading(false);
    }
  };

  const shape = size === "sm" ? "min-h-9 min-w-9 gap-1 px-2" : "min-h-11 min-w-11 gap-1.5 px-3";
  const icon = size === "sm" ? "size-4" : "size-5";

  return (
    <button
      type="button"
      onClick={toggle}
      // Disabled only until we know whether it's yours. While a toggle is in
      // flight `toggle` ignores taps, so the button doesn't flash faded on
      // every like.
      disabled={!initDone}
      aria-busy={loading || undefined}
      aria-pressed={liked}
      aria-label={count > 0 ? `Like · ${count} ${count === 1 ? "like" : "likes"}` : "Like"}
      className={`inline-flex items-center justify-center rounded-full ${shape} transition-colors hover:bg-hover disabled:cursor-default disabled:hover:bg-transparent ${
        liked ? "text-ink-0" : "text-ink-500 hover:text-ink-0"
      }`}
    >
      <Heart className={`${icon} ${liked ? "fill-current" : ""}`} aria-hidden />
      {count > 0 && (
        <span aria-hidden className="font-mono text-xs tabular-nums text-ink-500">
          {count}
        </span>
      )}
    </button>
  );
}
