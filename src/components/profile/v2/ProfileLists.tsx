"use client";

import { useState } from "react";
import useSWR from "swr";
import { Plus } from "lucide-react";
import Link from "@components/ui/AppLink";
import Faces from "@components/ds/Faces";
import Mosaic from "@components/ds/Mosaic";
import CreateListModal from "@components/profile/CreateListModal";
import { fetchListsBy, type ListCard } from "@/lib/db/lists";
import { supabase } from "@/utils/supabase/client";
import { listPath } from "@/utils/urls";
import ProfileSection, { sectionAction } from "./ProfileSection";
import { andList } from "./profileLogic";

type Keeper = { username: string; avatarUrl: string | null };
type WithKeepers = ListCard & { keepers: Keeper[] };

/**
 * Someone's lists, each with the people who keep it (board Profile): "Made by
 * ray and priya". The lists under RLS (050: their own private ones only to
 * them), and everyone who helps keep them in one more read
 * (`user_list_collaborators` is readable by anyone who can see the list).
 */
export async function fetchProfileLists(userId: string): Promise<WithKeepers[]> {
  const lists = await fetchListsBy([userId], 60);
  if (!lists.length) return [];
  const { data } = await supabase
    .from("user_list_collaborators")
    .select("list_id, users:user_id(username, avatar_url)")
    .in(
      "list_id",
      lists.map((l) => l.id),
    );
  const by = new Map<number, Keeper[]>();
  for (const r of data ?? []) {
    const u = (Array.isArray(r.users) ? r.users[0] : r.users) as { username?: string | null; avatar_url?: string | null } | null;
    if (!u?.username) continue;
    by.set(r.list_id as number, [...(by.get(r.list_id as number) ?? []), { username: u.username, avatarUrl: u.avatar_url ?? null }]);
  }
  return lists.map((l) => ({ ...l, keepers: by.get(l.id) ?? [] }));
}
export const profileListsKey = (userId: string) => ["profile-lists", userId] as const;

function reach(visibility: string): string {
  return visibility === "private" ? "only its keepers can see it" : visibility === "followers" ? "followers can see it" : "anyone can see it";
}

export default function ProfileLists({ userId, username, isOwner }: { userId: string; username: string; isOwner: boolean }) {
  const { data, isLoading, error, mutate } = useSWR(profileListsKey(userId), () => fetchProfileLists(userId), { revalidateOnFocus: false });
  const [creating, setCreating] = useState(false);
  const lists = data ?? [];
  if (!isOwner && !isLoading && !lists.length) return null;

  return (
    <ProfileSection
      id="lists"
      title="Lists"
      action={
        isOwner ? (
          <button type="button" onClick={() => setCreating(true)} className={sectionAction}>
            <Plus className="size-4" aria-hidden />
            New list
          </button>
        ) : null
      }
    >
      {isOwner && <CreateListModal open={creating} onClose={() => setCreating(false)} onSuccess={() => void mutate()} />}
      {isLoading && !lists.length ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" aria-hidden>
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-36 rounded-card bg-raised" />
          ))}
        </div>
      ) : error && !lists.length ? (
        <p className="text-sm text-ink-400">
          Lists didn&apos;t load.{" "}
          <button type="button" onClick={() => void mutate()} className="min-h-11 font-medium text-ink-0 underline decoration-line-input underline-offset-4">
            Try again
          </button>
        </p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {lists.map((l) => {
            const owner = l.owner ? [{ username: l.owner.username, avatarUrl: l.owner.avatarUrl }] : [];
            const keepers = [...owner, ...l.keepers];
            const by = l.keepers.length ? `Made by ${andList(keepers.map((k) => k.username))}` : isOwner ? `Yours · ${reach(l.visibility)}` : `${username}'s · ${reach(l.visibility)}`;
            return (
              <li key={l.id} className="min-w-0">
                <Link href={listPath(l.id, l.name)} className="flex h-full gap-4 rounded-card border border-line bg-raised p-4 transition-colors hover:bg-hover">
                  <Mosaic posters={l.posters} className="w-20 shrink-0 self-start" />
                  <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <strong className="line-clamp-2 text-base font-semibold leading-snug text-ink-0">{l.name}</strong>
                    <span className="text-sm text-ink-500">
                      {l.count} {l.count === 1 ? "title" : "titles"}
                    </span>
                    <span className="mt-auto flex min-w-0 items-center gap-2 text-xs text-ink-500">
                      <Faces people={keepers} size={22} max={4} />
                      <span className="truncate">{by}</span>
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
          {isOwner && (
            <li className="min-w-0">
              <button
                type="button"
                onClick={() => setCreating(true)}
                className="flex h-full min-h-28 w-full flex-col items-start justify-center gap-1 rounded-card border border-dashed border-line-input px-5 py-4 text-left transition-colors hover:bg-hover"
              >
                <strong className="flex items-center gap-2 text-base font-semibold text-ink-0">
                  <Plus className="size-4" aria-hidden />
                  Start a list
                </strong>
                <span className="text-sm text-ink-500">Make it alone, or invite someone to add with you.</span>
              </button>
            </li>
          )}
        </ul>
      )}
    </ProfileSection>
  );
}
