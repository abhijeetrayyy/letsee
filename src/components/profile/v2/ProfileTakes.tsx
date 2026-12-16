"use client";

import useSWR from "swr";
import { Lock } from "lucide-react";
import Link from "@components/ui/AppLink";
import { supabase } from "@/utils/supabase/client";
import { getPosterUrl } from "@/utils/imageUrl";
import { reviewPath, titlePath } from "@/utils/urls";
import ProfileSection from "./ProfileSection";

type Shown = { key: string; itemId: string; itemType: "movie" | "tv"; itemName: string; imageUrl: string | null; body: string; at: string; reviewId: number | null };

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
    .select("item_id, item_type, body, updated_at")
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

export default function ProfileTakes({ userId, username, mine, shown }: { userId: string; username: string; mine: boolean; /** Whether takes are shown to this viewer (`profile_show_public_reviews`). */ shown: boolean }) {
  const { data, error, isLoading, mutate } = useSWR(shown ? takesKey(userId) : null, () => fetchShelf(userId), { revalidateOnFocus: false });
  const { data: hidden } = useSWR(mine ? ["private-takes", userId] : null, () => fetchPrivateCount(userId), { revalidateOnFocus: false });
  const takes = data ?? [];

  if (!shown) return null;
  if (!mine && !isLoading && !error && !takes.length) return null;

  return (
    <ProfileSection id="takes" title="Takes" description="Written after watching">
      {isLoading && !takes.length ? (
        <div className="grid gap-3 md:grid-cols-2" aria-hidden>
          {[0, 1].map((i) => (
            <div key={i} className="h-32 rounded-card bg-raised" />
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
        <ul className="grid gap-3 md:grid-cols-2">
          {takes.map((t) => (
            <li key={t.key} className="min-w-0">
              <Link
                href={t.reviewId ? reviewPath(t.reviewId, t.itemName) : titlePath(t.itemType, t.itemId, t.itemName)}
                className="flex h-full gap-4 rounded-card border border-line bg-raised p-4 transition-colors hover:bg-hover"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={getPosterUrl(t.imageUrl, "w154")} alt="" loading="lazy" decoding="async" className="aspect-2/3 w-16 shrink-0 self-start rounded-media bg-hover object-cover" />
                <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <strong className="truncate text-base font-semibold text-ink-0">{t.itemName}</strong>
                  <span className="font-mono text-xs uppercase tracking-wider text-ink-500">{t.itemType === "tv" ? "Series" : "Film"}</span>
                  <span className="line-clamp-3 font-display text-lg leading-snug text-ink-300">“{t.body}”</span>
                  <span className="mt-auto text-xs text-ink-500">
                    {day(t.at)} · Anyone who can see {mine ? "your" : `${username}'s`} profile can read it
                  </span>
                </span>
              </Link>
            </li>
          ))}
          {mine && (hidden ?? 0) > 0 && (
            <li className="flex gap-3.5 rounded-card border border-dashed border-line-strong p-4">
              <Lock className="mt-0.5 size-5 shrink-0 text-ink-500" aria-hidden />
              <span className="text-sm leading-relaxed text-ink-400">
                <strong className="block text-base font-semibold text-ink-0">
                  {takes.length ? `${hidden} more ${hidden === 1 ? "is" : "are"} just for you` : `${hidden} ${hidden === 1 ? "take is" : "takes are"} just for you`}
                </strong>
                Takes start private. Open one on its title and choose who can read it, one take at a time.
              </span>
            </li>
          )}
          {mine && !takes.length && !(hidden ?? 0) && (
            <li className="rounded-card border border-dashed border-line-strong p-4 text-sm leading-relaxed text-ink-400 md:col-span-2">
              Nothing written yet. After you watch something, a line on its page is enough. Takes start private.
            </li>
          )}
        </ul>
      )}
    </ProfileSection>
  );
}
