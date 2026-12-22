"use client";

import { useState } from "react";
import useSWR from "swr";
import { ArrowRight, Plus } from "lucide-react";
import CreateListModal from "@components/profile/CreateListModal";
import { fetchListsBy, type ListCard } from "@/lib/db/lists";
import { supabase } from "@/utils/supabase/client";
import ListTile, { listGrid } from "./ListTile";
import ProfileSection, { sectionAction, sectionLink } from "./ProfileSection";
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

/** Two rows of four on a wide screen, with "Start a list" as the last of them. */
const FIRST = 7;

export default function ProfileLists({ userId, username, isOwner }: { userId: string; username: string; isOwner: boolean }) {
  const { data, isLoading, error, mutate } = useSWR(profileListsKey(userId), () => fetchProfileLists(userId), { revalidateOnFocus: false });
  const [creating, setCreating] = useState(false);
  const [all, setAll] = useState(false);
  const lists = data ?? [];
  if (!isOwner && !isLoading && !lists.length) return null;

  return (
    <ProfileSection
      id="lists"
      title="Lists"
      action={
        isOwner ? (
          <button type="button" onClick={() => setCreating(true)} className={sectionLink}>
            New list
            <ArrowRight className="size-4" aria-hidden />
          </button>
        ) : null
      }
    >
      {isOwner && <CreateListModal open={creating} onClose={() => setCreating(false)} onSuccess={() => void mutate()} />}
      {isLoading && !lists.length ? (
        <div className={listGrid} aria-hidden>
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-24 rounded-card bg-raised sm:h-68" />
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
        <>
          <ul className={listGrid}>
            {(all ? lists : lists.slice(0, FIRST)).map((l) => {
              const owner = l.owner ? [{ username: l.owner.username, avatarUrl: l.owner.avatarUrl }] : [];
              const keepers = [...owner, ...l.keepers];
              const by = l.keepers.length ? `Made by ${andList(keepers.map((k) => k.username))}` : isOwner ? `Yours · ${reach(l.visibility)}` : `${username}'s · ${reach(l.visibility)}`;
              return (
                <li key={l.id} className="min-w-0">
                  <ListTile list={l} keepers={keepers} by={by} />
                </li>
              );
            })}
            {isOwner && (
              // On a phone "New list" beside the title says the same thing.
              <li className={`min-w-0 ${lists.length ? "max-sm:hidden" : ""}`}>
                <button
                  type="button"
                  onClick={() => setCreating(true)}
                  className="flex h-full w-full flex-col items-center justify-center gap-2.5 rounded-card border border-dashed border-line-strong p-4 text-center transition-colors hover:bg-hover sm:min-h-60"
                >
                  <span className="grid size-11 place-items-center rounded-full bg-hover text-ink-0">
                    <Plus className="size-5" aria-hidden />
                  </span>
                  <strong className="text-base font-semibold text-ink-0">Start a list</strong>
                  <span className="max-w-55 text-sm leading-relaxed text-ink-500">Make it alone, or invite someone to add with you.</span>
                </button>
              </li>
            )}
          </ul>
          {lists.length > FIRST && (
            <button type="button" aria-expanded={all} onClick={() => setAll((a) => !a)} className={`${sectionAction} self-start`}>
              {all ? "Show fewer" : `See all ${lists.length}`}
            </button>
          )}
        </>
      )}
    </ProfileSection>
  );
}
