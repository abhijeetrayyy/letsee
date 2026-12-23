"use client";

import Link from "@components/ui/AppLink";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Check } from "lucide-react";
import toast from "react-hot-toast";
import { mutate as mutateSWR } from "swr";
import type { RoomList } from "@/lib/db/rooms";
import { supabase } from "@/utils/supabase/client";
import { followUser } from "@/utils/followerAction";

export type FollowStatus = "following" | "pending" | "follow";

export type FollowButtonProps = {
  targetUserId: string;
  /** Null when signed out — the button becomes a link to /login. */
  currentUserId: string | null;
  /** Target profile's visibility; "public" follows connect instantly, others queue a request. */
  targetVisibility?: string;
  /**
   * Known status from the caller (e.g. `isFollowing` off a list API). When
   * omitted the component resolves it itself on mount.
   */
  initialStatus?: FollowStatus;
  /** Subscribe to follow-request changes. Only worth it on a profile page — a
   *  grid of cards would open one channel per card. */
  watchRequests?: boolean;
  size?: "sm" | "md";
  /**
   * "solid" is the brand fill, right when this is the one action on screen —
   * a profile header, a modal. "quiet" is for lists: a directory of six cards
   * carrying six saturated fills reads as a template, and the fill is doing
   * emphasis work that nothing on the page is competing for.
   */
  emphasis?: "solid" | "quiet";
  /** They follow you already, so following is following back. */
  followsYou?: boolean;
  className?: string;
  onStatusChange?: (status: FollowStatus) => void;
};

const LABEL: Record<FollowStatus, string> = {
  following: "Following",
  pending: "Requested",
  follow: "Follow",
};

/**
 * The single follow control for the whole app. Renders nothing for your own
 * profile, and links signed-out visitors to /login rather than blocking them
 * behind a modal.
 */
export default function FollowButton({
  targetUserId,
  currentUserId,
  targetVisibility = "public",
  initialStatus,
  watchRequests = false,
  size = "md",
  emphasis = "solid",
  followsYou = false,
  className = "",
  onStatusChange,
}: FollowButtonProps) {
  const [status, setStatus] = useState<FollowStatus>(initialStatus ?? "follow");
  const [isLoading, setIsLoading] = useState(false);
  const [hovering, setHovering] = useState(false);
  // Until it knows, it says nothing: a "Follow" that turns into "Following" a
  // moment later invites a tap that does the opposite of what it said.
  const [known, setKnown] = useState(initialStatus !== undefined);
  const pathname = usePathname() ?? "/app/people";

  const isSelf = !!currentUserId && currentUserId === targetUserId;

  const sizeClass = size === "sm" ? "min-h-9 px-4 py-0 text-xs" : "min-h-11 px-5 py-0 text-sm";

  const resolveStatus = useCallback(async () => {
    if (!currentUserId || isSelf) return;
    try {
      const { data: connection } = await supabase
        .from("user_connections")
        .select("id")
        .eq("follower_id", currentUserId)
        .eq("followed_id", targetUserId)
        .limit(1);

      if (connection?.length) {
        setStatus("following");
        return;
      }

      const { data: request } = await supabase
        .from("user_follow_requests")
        .select("id")
        .eq("sender_id", currentUserId)
        .eq("receiver_id", targetUserId)
        .eq("status", "pending")
        .limit(1);

      setStatus(request?.length ? "pending" : "follow");
    } catch (error) {
      console.error("FollowButton: failed to resolve status", error);
    } finally {
      setKnown(true);
    }
  }, [currentUserId, targetUserId, isSelf]);

  useEffect(() => {
    // Only self-resolve when the caller didn't already tell us the status.
    if (initialStatus === undefined) void resolveStatus();
  }, [initialStatus, resolveStatus]);

  useEffect(() => {
    if (!watchRequests || !currentUserId || isSelf) return;
    const channel = supabase
      .channel(`follow-requests-${targetUserId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "user_follow_requests" },
        () => void resolveStatus(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [watchRequests, currentUserId, targetUserId, isSelf, resolveStatus]);

  const apply = (next: FollowStatus) => {
    setStatus(next);
    // The pointer is still resting on it: say what just happened, not how to undo it.
    setHovering(false);
    onStatusChange?.(next);
    // Everything that already knows who you follow (Home, People, Find) hears about it, without another read.
    void mutateSWR(
      ["rooms", currentUserId],
      (list: RoomList | undefined) => {
        if (!list) return list;
        const others = list.following.filter((id) => id !== targetUserId);
        return { ...list, following: next === "following" ? [targetUserId, ...others] : others };
      },
      { revalidate: false },
    );
  };
  const failed = () => toast.error("That didn't save. Check your connection and try again.");

  const handleClick = async () => {
    if (isLoading || !currentUserId) return;
    setIsLoading(true);
    try {
      if (status === "following") {
        const { error } = await supabase
          .from("user_connections")
          .delete()
          .eq("follower_id", currentUserId)
          .eq("followed_id", targetUserId);
        if (error) failed();
        else apply("follow");
      } else if (status === "pending") {
        const { error } = await supabase
          .from("user_follow_requests")
          .delete()
          .eq("sender_id", currentUserId)
          .eq("receiver_id", targetUserId);
        if (error) failed();
        else apply("follow");
      } else {
        const { error, instant } = await followUser(
          currentUserId,
          targetUserId,
          targetVisibility,
        );
        if (error) {
          console.error("FollowButton: follow failed", error);
          failed();
        } else {
          apply(instant ? "following" : "pending");
        }
      }
    } catch (error) {
      console.error("FollowButton: action failed", error);
      failed();
    } finally {
      setIsLoading(false);
    }
  };

  if (isSelf) return null;

  // The system's own buttons (globals.css): the brand fill when this is the
  // one action on screen, the outline in a list. Once followed, a list shows it
  // filled with a tick (board FindPeople) and a profile settles to the outline;
  // only a pointer coming back to it offers "Unfollow".
  const base = `touch-manipulation disabled:cursor-not-allowed disabled:opacity-60 ${sizeClass}`;

  // Signed out: send them to log in rather than dead-ending in a modal.
  if (!currentUserId) {
    return (
      <Link href={`/login?next=${encodeURIComponent(pathname)}`} className={`${emphasis === "quiet" ? "btn-secondary" : "btn-primary"} ${base} ${className}`}>
        Follow
      </Link>
    );
  }

  const unfollow = status === "following" && hovering && !isLoading;
  const tone =
    status === "follow"
      ? emphasis === "quiet"
        ? "btn-secondary bg-raised hover:bg-hover"
        : "btn-primary"
      : emphasis === "solid"
        ? `btn-secondary ${unfollow ? "text-danger" : "text-ink-400"}`
        : unfollow
          ? "btn-secondary bg-raised text-danger"
          : status === "following"
            ? "btn-secondary bg-inverse text-ink-900 hover:bg-inverse"
            : "btn-secondary bg-raised text-ink-400";
  const label = unfollow ? "Unfollow" : status === "follow" && followsYou ? "Follow back" : LABEL[status];

  return (
    <button
      type="button"
      onClick={handleClick}
      onPointerEnter={(e) => e.pointerType === "mouse" && setHovering(true)}
      onPointerLeave={() => setHovering(false)}
      disabled={isLoading || !known}
      aria-busy={isLoading || !known}
      className={`${tone} ${base} ${className}`}
    >
      {known ? (
        <>
          {status === "following" && !unfollow && <Check className="size-4" aria-hidden />}
          {label}
        </>
      ) : (
        <>
          <span className="invisible">Following</span>
          <span className="sr-only">Checking whether you follow them</span>
        </>
      )}
    </button>
  );
}
