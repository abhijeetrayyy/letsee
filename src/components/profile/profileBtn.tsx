"use client";

import FollowButton from "./FollowButton";

interface FollowerBtnClientProps {
  profileId: string;
  currentUserId: string | null;
  initialStatus: "following" | "pending" | "follow";
  profileVisibility: string;
}

/** Profile-page follow control. Thin wrapper over the shared FollowButton. */
export function FollowerBtnClient({
  profileId,
  currentUserId,
  profileVisibility,
}: FollowerBtnClientProps) {
  return (
    <FollowButton
      targetUserId={profileId}
      currentUserId={currentUserId}
      targetVisibility={profileVisibility}
      watchRequests
    />
  );
}
