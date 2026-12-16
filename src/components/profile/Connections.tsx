"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import Sheet from "@components/ds/Sheet";
import FollowButton, { type FollowStatus } from "./FollowButton";
import { fetchConnections, type Connection } from "@/lib/db/social";
import { supabase } from "@/utils/supabase/client";
import { useAuth } from "@/app/contextAPI/AuthProvider";

type Side = "followers" | "following";

type Loaded = { people: Connection[]; status: Map<string, FollowStatus> } | { error: "private" | "failed" };

/**
 * Who follows someone and whom they follow (Profile board, the footer).
 *
 * Two quiet links at the end of a profile, never a headline, each opening one
 * sheet with both lists a tap apart. Every row is a face, a name and a follow
 * button, so the list is somewhere to meet people, not a tally. The reader's
 * own follow state for everyone on the list comes from two reads, not one per
 * row, and a list is read only when someone opens it.
 */
export default function Connections({
  userId,
  username,
  followers,
  following,
  mine,
}: {
  userId: string;
  username: string;
  followers: number;
  following: number;
  mine: boolean;
}) {
  const { user } = useAuth();
  const viewerId = user?.id ?? null;
  const [side, setSide] = useState<Side | null>(null);
  const [lists, setLists] = useState<Partial<Record<Side, Loaded>>>({});

  const load = useCallback(
    async (which: Side) => {
      try {
        const people = await fetchConnections(userId, viewerId, which);
        const status = await statusesFor(viewerId, people.map((p) => p.id));
        // People the reader already follows first, then by name: the faces they know lead.
        people.sort(
          (a, b) =>
            Number(status.get(b.id) === "following") - Number(status.get(a.id) === "following") ||
            (a.username ?? "").localeCompare(b.username ?? ""),
        );
        setLists((l) => ({ ...l, [which]: { people, status } }));
      } catch (e) {
        setLists((l) => ({ ...l, [which]: { error: (e as Error).message === "Forbidden" ? "private" : "failed" } }));
      }
    },
    [userId, viewerId],
  );

  useEffect(() => {
    if (side && !lists[side]) void load(side);
  }, [side, lists, load]);

  if (followers === 0 && following === 0) return null;

  const who = mine ? "You" : `@${username}`;
  const link = "inline-flex min-h-11 items-center rounded-full px-3 text-sm text-ink-400 transition-colors hover:bg-hover hover:text-ink-0";

  return (
    <>
      <div className="flex flex-wrap justify-center gap-x-2">
        {followers > 0 && (
          <button type="button" className={link} onClick={() => setSide("followers")}>
            Followed by <span className="ml-1 font-mono tabular-nums text-ink-0">{followers.toLocaleString()}</span>
          </button>
        )}
        {following > 0 && (
          <button type="button" className={link} onClick={() => setSide("following")}>
            {mine ? "You follow" : "Follows"} <span className="ml-1 font-mono tabular-nums text-ink-0">{following.toLocaleString()}</span>
          </button>
        )}
      </div>

      <Sheet open={side !== null} onClose={() => setSide(null)} title={mine ? "Your people" : `@${username}`}>
        {side && (
          <>
            <div role="tablist" aria-label="Which list" className="mb-4 grid grid-cols-2 gap-1 rounded-full bg-hover p-1">
              {(["followers", "following"] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  role="tab"
                  aria-selected={side === s}
                  onClick={() => setSide(s)}
                  className={`min-h-9 rounded-full text-sm font-medium transition-colors ${
                    side === s ? "bg-overlay text-ink-0 shadow-sm" : "text-ink-400 hover:text-ink-0"
                  }`}
                >
                  {s === "followers" ? "Followers" : "Following"}
                  <span className="ml-1.5 font-mono text-xs tabular-nums text-ink-500">
                    {(s === "followers" ? followers : following).toLocaleString()}
                  </span>
                </button>
              ))}
            </div>
            <div role="tabpanel" aria-label={side === "followers" ? "Followers" : "Following"}>
              <List
                loaded={lists[side]}
                side={side}
                who={who}
                viewerId={viewerId}
                onRetry={() => {
                  setLists((l) => ({ ...l, [side]: undefined }));
                }}
                onPick={() => setSide(null)}
              />
            </div>
          </>
        )}
      </Sheet>
    </>
  );
}

function List({
  loaded,
  side,
  who,
  viewerId,
  onRetry,
  onPick,
}: {
  loaded: Loaded | undefined;
  side: Side;
  who: string;
  viewerId: string | null;
  onRetry: () => void;
  onPick: () => void;
}) {
  if (!loaded) {
    return (
      <ul aria-busy="true" aria-label="Loading" className="space-y-1">
        {[0, 1, 2].map((i) => (
          <li key={i} className="flex min-h-14 items-center gap-3 py-2">
            <span className="size-10 shrink-0 rounded-full bg-hover" />
            <span className="h-3 w-32 rounded-full bg-hover" />
          </li>
        ))}
      </ul>
    );
  }

  if ("error" in loaded) {
    return loaded.error === "private" ? (
      <p className="py-6 text-sm text-ink-400">{who === "You" ? "This list is private." : `${who} shares this list only with people they've approved.`}</p>
    ) : (
      <div className="flex items-center justify-between gap-4 py-6">
        <p className="text-sm text-ink-400">This list didn&apos;t load.</p>
        <button type="button" className="btn-secondary min-h-11" onClick={onRetry}>
          Try again
        </button>
      </div>
    );
  }

  if (loaded.people.length === 0) {
    return (
      <p className="py-6 text-sm text-ink-400">
        {side === "followers"
          ? `No one follows ${who === "You" ? "you" : who} yet.`
          : `${who} ${who === "You" ? "don't" : "doesn't"} follow anyone yet.`}
      </p>
    );
  }

  return (
    <ul className="-mx-2">
      {loaded.people.map((p) => (
        <li key={p.id} className="flex min-h-14 items-center gap-3 px-2">
          <Link
            href={`/app/profile/${encodeURIComponent(p.username ?? "")}`}
            onClick={onPick}
            className="-ml-2 flex min-w-0 flex-1 items-center gap-3 rounded-card py-2 pl-2 transition-colors hover:bg-hover"
          >
            <Avatar src={p.avatarUrl} name={p.username ?? "?"} size="md" />
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium text-ink-0">@{p.username}</span>
              {p.tagline && <span className="block truncate text-xs text-ink-500">{p.tagline}</span>}
            </span>
          </Link>
          {p.id === viewerId ? (
            <span className="shrink-0 px-3 text-xs text-ink-500">You</span>
          ) : (
            <FollowButton
              targetUserId={p.id}
              currentUserId={viewerId}
              targetVisibility={p.visibility}
              initialStatus={loaded.status.get(p.id) ?? "follow"}
              size="sm"
              emphasis="quiet"
              className="shrink-0"
            />
          )}
        </li>
      ))}
    </ul>
  );
}

/** The reader's follow state for everyone on a list, in two reads. */
async function statusesFor(viewerId: string | null, ids: string[]): Promise<Map<string, FollowStatus>> {
  const out = new Map<string, FollowStatus>();
  if (!viewerId || ids.length === 0) return out;
  const [follows, asks] = await Promise.all([
    supabase.from("user_connections").select("followed_id").eq("follower_id", viewerId).in("followed_id", ids),
    supabase.from("user_follow_requests").select("receiver_id").eq("sender_id", viewerId).eq("status", "pending").in("receiver_id", ids),
  ]);
  for (const r of asks.data ?? []) out.set(String(r.receiver_id), "pending");
  for (const r of follows.data ?? []) out.set(String(r.followed_id), "following");
  return out;
}
