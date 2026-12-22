"use client";

import useSWR from "swr";
import { Lock } from "lucide-react";
import Link from "@components/ui/AppLink";
import { supabase } from "@/utils/supabase/client";
import { getPosterUrl } from "@/utils/imageUrl";
import { reviewPath, titlePath } from "@/utils/urls";
import { starGlyphs } from "@/lib/people/stub";
import { formatStars } from "@/utils/ratingScale";
import ProfileSection from "./ProfileSection";
import { useTitleFacts, yearLine } from "./titleFacts";

type Shown = { key: string; itemId: string; itemType: "movie" | "tv"; itemName: string; imageUrl: string | null; body: string; score: number | null; at: string; reviewId: number | null };

const SHOWN = 6;
export const takesKey = (userId: string) => ["profile-takes", userId] as const;

/**
 * Someone's published takes, newest first: the take on the shelf (`takes`,
 * visibility `shelf`, the same rows `takes_public_read` lets a visitor read)
 * and the title's name and poster from their library. Two reads in the
 * browser, no server route — what used to be the folded Reviews section,
 * which went through `/api/profile/public-reviews`.
 */
export async function fetchShelf(userId: string): Promise<Shown[]> {
  const { data: takes, error } = await supabase
    .from("takes")
    .select("item_id, item_type, body, score, updated_at")
    .eq("user_id", userId)
    .eq("scope", "title")
    .eq("visibility", "shelf")
    .not("body", "is", null)
    .order("updated_at", { ascending: false })
    .limit(SHOWN * 2);
  if (error) throw error;
  const rows = (takes ?? []).filter((t) => String(t.body ?? "").trim());
  if (!rows.length) return [];
  const { data: titles } = await supabase
    .from("watched_items")
    .select("id, item_id, item_type, item_name, image_url")
    .eq("user_id", userId)
    .in("item_id", [...new Set(rows.map((r) => String(r.item_id)))]);
  const byKey = new Map((titles ?? []).map((t) => [`${t.item_type}:${t.item_id}`, t]));
  const seen = new Set<string>();
  const out: Shown[] = [];
  for (const r of rows) {
    const key = `${r.item_type}:${r.item_id}`;
    const t = byKey.get(key);
    if (seen.has(key) || !t?.item_name) continue;
    seen.add(key);
    out.push({
      key,
      itemId: String(r.item_id),
      itemType: r.item_type === "tv" ? "tv" : "movie",
      itemName: t.item_name as string,
      imageUrl: (t.image_url as string | null) ?? null,
      body: String(r.body).trim(),
      score: (r.score as number | null) ?? null,
      at: r.updated_at as string,
      reviewId: (t.id as number | null) ?? null,
    });
  }
  return out.slice(0, SHOWN);
}

/** Your takes nobody else can read: a head-only count of your own rows. */
async function fetchPrivateCount(me: string): Promise<number> {
  const { count } = await supabase
    .from("takes")
    .select("item_id", { count: "exact", head: true })
    .eq("user_id", me)
    .neq("visibility", "shelf")
    .not("body", "is", null)
    .neq("body", "");
  return count ?? 0;
}

function day(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GB", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
}

const GRID = "grid gap-4 md:grid-cols-2 xl:grid-cols-3";

export default function ProfileTakes({
  userId,
  username,
  mine,
  shown,
  everyone,
  next = null,
}: {
  userId: string;
  username: string;
  mine: boolean;
  /** Whether takes are shown to this viewer (`profile_show_public_reviews`). */
  shown: boolean;
  /** Whether the profile is open to anyone, for what the owner's own cards say about who can read them. */
  everyone: boolean;
  /** Yours only: what you're part-way through, for "Write one for …". */
  next?: { itemId: string; itemType: "movie" | "tv"; itemName: string; imageUrl: string | null } | null;
}) {
  const { data, error, isLoading, mutate } = useSWR(shown ? takesKey(userId) : null, () => fetchShelf(userId), { revalidateOnFocus: false });
  const { data: hidden } = useSWR(mine ? ["private-takes", userId] : null, () => fetchPrivateCount(userId), { revalidateOnFocus: false });
  const takes = data ?? [];
  const facts = useTitleFacts(takes.map((t) => ({ type: t.itemType, id: t.itemId })));

  if (!shown) return null;
  if (!mine && !isLoading && !error && !takes.length) return null;

  return (
    <ProfileSection id="takes" title="Takes" description="Written after watching">
      {isLoading && !takes.length ? (
        <div className={GRID} aria-hidden>
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-44 rounded-card bg-raised" />
          ))}
        </div>
      ) : error && !takes.length ? (
        <p className="text-sm text-ink-400">
          Takes didn&apos;t load.{" "}
          <button type="button" onClick={() => void mutate()} className="min-h-11 font-medium text-ink-0 underline decoration-line-input underline-offset-4">
            Try again
          </button>
        </p>
      ) : (
        <ul className={GRID}>
          {takes.map((t) => (
            <li key={t.key} className="min-w-0">
              <Link
                href={t.reviewId ? reviewPath(t.reviewId, t.itemName) : titlePath(t.itemType, t.itemId, t.itemName)}
                className="flex h-full flex-col gap-3.5 rounded-card border border-line bg-raised p-5 transition-colors hover:bg-hover"
              >
                <span className="flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={getPosterUrl(t.imageUrl, "w92")} alt="" loading="lazy" decoding="async" className="aspect-2/3 w-10 shrink-0 rounded-sm bg-hover object-cover" />
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <strong className="truncate text-base font-semibold text-ink-0">{t.itemName}</strong>
                    <span className="flex flex-wrap items-center gap-x-2 text-sm text-ink-500">
                      {t.score != null && (
                        <span role="img" aria-label={`${formatStars(t.score)} stars`} className="tracking-wider text-accent">
                          {starGlyphs(t.score)}
                        </span>
                      )}
                      {yearLine({ type: t.itemType, id: t.itemId }, facts)}
                    </span>
                  </span>
                </span>
                <span className="line-clamp-4 font-display text-2xl leading-tight text-ink-0">“{t.body}”</span>
                <span className="mt-auto flex flex-wrap items-center gap-x-2.5 text-xs text-ink-500 sm:text-sm">
                  <span className="font-mono text-xs uppercase tracking-wider">{day(t.at)}</span>
                  {mine && <span>{everyone ? "Anyone can read it" : "The people you accept can read it"}</span>}
                  {!mine && <span className="sr-only">by {username}</span>}
                </span>
              </Link>
            </li>
          ))}
          {mine && (hidden ?? 0) > 0 && (
            <li className="flex min-w-0 flex-col gap-3 rounded-card bg-hover p-5">
              <span className="grid size-10 place-items-center rounded-full bg-raised text-ink-0">
                <Lock className="size-4.5" aria-hidden />
              </span>
              <strong className="text-base font-semibold text-ink-0">
                {takes.length ? `${hidden} more ${hidden === 1 ? "is" : "are"} just for you` : `${hidden} ${hidden === 1 ? "take is" : "takes are"} just for you`}
              </strong>
              <span className="text-sm leading-relaxed text-ink-400">Takes start private. Open one on its title and choose who can read it, one take at a time.</span>
            </li>
          )}
          {mine && next && (
            <li className="min-w-0">
              <Link
                href={titlePath(next.itemType, next.itemId, next.itemName)}
                className="flex h-full flex-col gap-3 rounded-card border border-dashed border-line-strong p-5 transition-colors hover:bg-hover"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={getPosterUrl(next.imageUrl, "w92")} alt="" loading="lazy" decoding="async" className="aspect-2/3 w-10 rounded-sm bg-hover object-cover" />
                <strong className="text-base font-semibold text-ink-0">Write one for {next.itemName}</strong>
                <span className="text-sm text-ink-400">When you finish it. A line is enough.</span>
              </Link>
            </li>
          )}
          {mine && !takes.length && !(hidden ?? 0) && !next && (
            <li className="rounded-card border border-dashed border-line-strong p-5 text-sm leading-relaxed text-ink-400 md:col-span-2">
              Nothing written yet. After you watch something, a line on its page is enough. Takes start private.
            </li>
          )}
        </ul>
      )}
    </ProfileSection>
  );
}
