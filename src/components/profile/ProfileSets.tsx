"use client";

import useSWR from "swr";
import { ArrowRight, Check } from "lucide-react";
import Link from "@components/ui/AppLink";
import type { PersonWorkResponse } from "@/app/api/person-work/route";
import { fetchSets } from "@/lib/db/sets";
import { personSetItems, setKey, type SetItem, type SetRow } from "@/lib/people/sets";
import { supabase } from "@/utils/supabase/client";
import { getPosterUrl } from "@/utils/imageUrl";
import { listPath, personPath } from "@/utils/urls";
import ProfileSection, { cardLink } from "@components/profile/v2/ProfileSection";
import { setPicks, setWords } from "@components/profile/v2/profileLogic";

/**
 * The sets someone is working through (docs/IDEAS_2026-10.md §2.1; board
 * Profile): whose work it is and how far they are, the titles themselves as
 * posters — seen ones ticked, the rest waiting in grey — and what's done and
 * what's ahead in one line. Nothing when there are none. One read for the
 * sets; each card reads its titles (a list's items, or the person's cached
 * work) and their own marks for them.
 */
export const setsKey = (userId: string) => ["sets", userId] as const;

/** Below this many TMDB votes a credit is a short or student work, not one of their films (as on the person page, sets/PersonSet). */
const MIN_VOTES = 10;

type Work = SetItem & { name: string; poster: string | null };

async function fetchWork(set: SetRow): Promise<Work[]> {
  if (set.kind === "list") {
    const { data } = await supabase.from("user_list_items").select("item_id, item_type, item_name, image_url").eq("list_id", Number(set.refId)).order("position", { ascending: true }).limit(1000);
    return (data ?? []).map((r) => ({ id: String(r.item_id), type: r.item_type === "tv" ? "tv" : "movie", name: r.item_name as string, poster: (r.image_url as string | null) ?? null }));
  }
  const res = await fetch(`/api/person-work?id=${encodeURIComponent(set.refId)}`).catch(() => null);
  if (!res?.ok) return [];
  const work = (await res.json()) as PersonWorkResponse;
  const role = set.role ?? "actor";
  const all = role === "director" ? work.directed : role === "creator" ? work.created : work.acted;
  const facts = new Map(all.map((w) => [`${w.type}:${w.id}`, w]));
  return personSetItems(role, work)
    .flatMap((i) => {
      const w = facts.get(`${i.type}:${i.id}`);
      return w && (w.votes ?? MIN_VOTES) >= MIN_VOTES ? [{ ...i, name: w.title, poster: w.posterPath, year: w.year ?? "9999" }] : [];
    })
    .sort((a, b) => a.year.localeCompare(b.year));
}

type Marks = { seen: Set<string>; later: Set<string>; thisYear: number };

async function fetchMarks(userId: string, work: Work[]): Promise<Marks> {
  const ids = [...new Set(work.map((w) => w.id))].slice(0, 500);
  const { data } = await supabase.from("user_media_status").select("item_id, item_type, status, updated_at").eq("user_id", userId).in("status", ["watched", "watchlist"]).in("item_id", ids);
  const want = new Set(work.map((w) => `${w.type}:${w.id}`));
  const year = String(new Date().getFullYear());
  const out: Marks = { seen: new Set(), later: new Set(), thisYear: 0 };
  for (const r of data ?? []) {
    const key = `${r.item_type}:${r.item_id}`;
    if (!want.has(key)) continue;
    if (r.status === "watchlist") out.later.add(key);
    else {
      out.seen.add(key);
      if (String(r.updated_at).slice(0, 4) === year) out.thisYear += 1;
    }
  }
  return out;
}

export default function ProfileSets({ userId, username, isOwner }: { userId: string; username: string; isOwner: boolean }) {
  const { data: sets } = useSWR(setsKey(userId), () => fetchSets(userId), { revalidateOnFocus: false });
  if (!sets?.length) return null;
  return (
    <ProfileSection id="sets" title="Sets" description={isOwner ? "People's work you are working through" : `People's work ${username} is working through`}>
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {sets.slice(0, 6).map((s) => (
          <SetCard key={s.id} set={s} userId={userId} mine={isOwner} />
        ))}
      </ul>
    </ProfileSection>
  );
}

const ROLE = { director: "Director", creator: "Creator", actor: "Actor" } as const;

function SetCard({ set, userId, mine }: { set: SetRow; userId: string; mine: boolean }) {
  const { data: work } = useSWR(["set-work", setKey(set)], () => fetchWork(set), { revalidateOnFocus: false });
  const { data: marks } = useSWR(work?.length ? ["set-marks", userId, setKey(set), work.length] : null, () => fetchMarks(userId, work!), { revalidateOnFocus: false });
  const href = set.kind === "list" ? listPath(set.refId, set.name) : personPath(set.refId, set.name);
  const total = work?.length ?? 0;
  const seenIt = (w: Work) => !!marks?.seen.has(`${w.type}:${w.id}`);
  const seen = (work ?? []).filter(seenIt);
  const ahead = (work ?? []).filter((w) => !seenIt(w));
  const picks = setPicks(work ?? [], seenIt);
  // A handful is shown large, each one named by where it stands (a saga); more than that, a strip.
  const few = total > 0 && total <= 4;
  const next = marks ? ahead[0] : undefined;
  const sub = [
    set.kind === "list" ? "A list" : ROLE[set.role ?? "actor"],
    marks ? `${seen.length} of ${total} seen` : null,
    marks?.thisYear ? `${marks.thisYear} this year` : null,
    mine && marks?.later.size ? `${marks.later.size} in Later` : null,
  ].filter(Boolean);

  return (
    <li className="min-w-0">
      <Link href={href} className="flex h-full flex-col gap-4 rounded-card border border-line bg-raised p-5 transition-colors hover:bg-hover">
        <span className="flex items-center gap-3.5">
          {set.kind === "person" ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={getPosterUrl(set.imageUrl, "w185")} alt="" loading="lazy" decoding="async" className="size-14 shrink-0 rounded-full bg-hover object-cover" />
          ) : (
            <span aria-hidden className="flex shrink-0">
              {(work ?? []).slice(0, 2).map((w, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={`${w.type}:${w.id}`} src={getPosterUrl(w.poster, "w92")} alt="" loading="lazy" decoding="async" className={`aspect-2/3 w-9.5 rounded-sm bg-hover object-cover ring-2 ring-raised ${i ? "-ml-5" : ""}`} />
              ))}
            </span>
          )}
          <span className="flex min-w-0 flex-col gap-0.5">
            <strong className="truncate text-lg font-semibold leading-snug text-ink-0">{set.name}</strong>
            <span className="text-sm text-ink-400">{sub.join(" · ")}</span>
          </span>
        </span>
        {!work ? (
          <span aria-hidden className="h-16 rounded-media bg-hover" />
        ) : few ? (
          <span aria-hidden className="grid grid-cols-4 gap-2.5">
            {work.map((w) => {
              const on = seenIt(w);
              return (
                <span key={`${w.type}:${w.id}`} className="flex min-w-0 flex-col gap-1.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={getPosterUrl(w.poster, "w185")} alt="" loading="lazy" decoding="async" className={`aspect-2/3 w-full rounded-media bg-hover object-cover ${w === next ? "ring-2 ring-ink-0 ring-offset-2 ring-offset-raised" : on || !marks ? "" : "opacity-55"}`} />
                  <span className={`truncate font-mono text-xs uppercase tracking-wider ${on ? "text-accent" : w === next ? "text-ink-0" : "text-ink-500"}`}>{on ? "Seen" : w === next ? "Next" : ""}</span>
                </span>
              );
            })}
          </span>
        ) : (
          <span aria-hidden className="grid grid-cols-8 gap-1.5">
            {picks.map((w) => {
              const on = seenIt(w);
              return (
                <span key={`${w.type}:${w.id}`} className="relative block">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={getPosterUrl(w.poster, "w92")} alt="" loading="lazy" decoding="async" className={`aspect-2/3 w-full rounded-sm bg-hover object-cover ${on || !marks ? "" : "opacity-40 grayscale"}`} />
                  {on && (
                    <span className="absolute -bottom-1 -right-1 grid size-4.5 place-items-center rounded-full bg-inverse text-ink-900 ring-2 ring-raised">
                      <Check className="size-2.5" strokeWidth={3} />
                    </span>
                  )}
                </span>
              );
            })}
          </span>
        )}
        {marks && <span className="text-sm leading-relaxed text-ink-400">{setWords(seen.map((w) => w.name), ahead.map((w) => w.name))}</span>}
        <span className="flex-1" />
        <span className={cardLink}>
          {set.kind === "person" ? `Open ${set.name}` : "See the whole set"}
          <ArrowRight className="size-4" aria-hidden />
        </span>
      </Link>
    </li>
  );
}
