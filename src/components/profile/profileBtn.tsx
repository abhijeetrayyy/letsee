"use client";

import FollowButton from "./FollowButton";

interface FollowerBtnClientProps {
  profileId: string;
  currentUserId: string | null;
  initialStatus: "following" | "pending" | "follow";
  profileVisibility: string;
  /** They follow you already: the button says Follow back. */
  followsYou?: boolean;
}

/** Profile-page follow control. Thin wrapper over the shared FollowButton. */
export function FollowerBtnClient({
  profileId,
  currentUserId,
  profileVisibility,
  followsYou = false,
}: FollowerBtnClientProps) {
  return (
    <FollowButton
      targetUserId={profileId}
      currentUserId={currentUserId}
      targetVisibility={profileVisibility}
      followsYou={followsYou}
      watchRequests
    />
  );
}
