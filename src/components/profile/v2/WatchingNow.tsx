"use client";

import useSWR from "swr";
import { ArrowRight } from "lucide-react";
import Link from "@components/ui/AppLink";
import { QuickMarkButton } from "@components/ds/QuickMarks";
import { supabase } from "@/utils/supabase/client";
import { getPosterUrl } from "@/utils/imageUrl";
import { titlePath } from "@/utils/urls";
import ProfileSection, { sectionLink } from "./ProfileSection";
import { seriesPlace, type EpisodeRow } from "./profileLogic";

export type Started = { item_id: string; item_type: string; item_name: string; image_url: string | null; status?: string | null; updated_at?: string | null };

/** "Mon 7 Dec", in UTC so the server and the browser print the same day. */
function day(iso: string | null | undefined, weekday = false): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-GB", { timeZone: "UTC", day: "numeric", month: "short", ...(weekday ? { weekday: "short" as const } : {}) });
}

/**
 * Where someone is in each series, from the episodes they ticked: one read
 * of `watched_episodes` for the shows on the shelf, under the viewer's RLS
 * (the same rule as the profile). No TMDB here, so no episode counts — what
 * the person did, not what the show has.
 */
async function fetchPlaces(userId: string, showIds: string[]): Promise<Map<string, ReturnType<typeof seriesPlace>>> {
  const out = new Map<string, ReturnType<typeof seriesPlace>>();
  if (!showIds.length) return out;
  const { data } = await supabase
    .from("watched_episodes")
    .select("show_id, season_number, episode_number, watched_at")
    .eq("user_id", userId)
    .in("show_id", showIds)
    .limit(5000);
  const by = new Map<string, EpisodeRow[]>();
  for (const r of data ?? []) {
    const k = String(r.show_id);
    by.set(k, [...(by.get(k) ?? []), { season: Number(r.season_number), episode: Number(r.episode_number), watchedAt: (r.watched_at as string | null) ?? null }]);
  }
  for (const [k, rows] of by) out.set(k, seriesPlace(rows));
  return out;
}

const SHOWN = 6;

/**
 * Watching now (board Profile): a card for each thing on the go — a series
 * says where you are and what's next, a film that it's part-way — and a
 * dashed strip of what's paused or set down. Nothing goes stale.
 */
export default function WatchingNow({ items, userId, username, mine, quick }: { items: Started[]; userId: string; username: string; mine: boolean; quick: boolean }) {
  const watching = items.filter((i) => (i.status ?? "watching") === "watching");
  const paused = items.filter((i) => i.status === "on_hold" || i.status === "dropped");
  const showIds = watching.filter((w) => w.item_type === "tv").slice(0, SHOWN).map((w) => String(w.item_id));
  const { data: places } = useSWR(showIds.length ? ["profile-places", userId, showIds.join(",")] : null, () => fetchPlaces(userId, showIds), { revalidateOnFocus: false });

  if (!watching.length && !paused.length) {
    if (!mine) return null;
    return (
      <ProfileSection id="watching" title="Watching now">
        <p className="rounded-card border border-dashed border-line-strong px-5 py-5 text-sm leading-relaxed text-ink-400">
          Nothing on the go. Start a series or a film and mark it Watching; it waits here, and on Home, until you finish it.
        </p>
      </ProfileSection>
    );
  }

  return (
    <ProfileSection
      id="watching"
      title="Watching now"
      description={mine ? "Where you are in each" : `Where ${username} is in each`}
      action={
        mine && watching.length > SHOWN ? (
          <Link href="/app" className={sectionLink}>
            All you&apos;re watching
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        ) : null
      }
    >
      {watching.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {watching.slice(0, SHOWN).map((w, n) => {
            const type = w.item_type === "tv" ? "tv" : "movie";
            const place = type === "tv" ? places?.get(String(w.item_id)) ?? null : null;
            const lines =
              type === "tv"
                ? {
                    kind: place ? `Series · season ${place.season}` : "Series",
                    where: place ? `${place.seen} ${place.seen === 1 ? "episode" : "episodes"} of season ${place.season} seen` : "Just started",
                    next: place ? `Next: S${place.next.s} E${place.next.e}` : "Pick a first episode",
                    when: place?.last ? `Last watched ${day(place.last)}` : null,
                  }
                : {
                    kind: "Film",
                    where: "Part-way through",
                    next: w.updated_at ? `Started ${day(w.updated_at, true)}` : "Started",
                    when: mine ? "Finish it and log it" : null,
                  };
            return (
              <li key={`${w.item_type}:${w.item_id}`} className="relative min-w-0">
                <Link
                  href={titlePath(type, w.item_id, w.item_name)}
                  className="flex h-full min-w-0 gap-4 rounded-card border border-line bg-raised p-3.5 transition-colors hover:bg-hover"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={getPosterUrl(w.image_url, "w154")}
                    alt=""
                    loading={n < 3 ? "eager" : "lazy"}
                    decoding="async"
                    className="aspect-2/3 w-20 shrink-0 self-start rounded-media bg-hover object-cover sm:w-24"
                  />
                  <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <span className="font-mono text-xs uppercase tracking-wider text-ink-500">{lines.kind}</span>
                    <strong className="text-base font-semibold leading-snug text-ink-0">{w.item_name}</strong>
                    <span className="text-sm text-ink-400">{lines.where}</span>
                    <span className="flex-1" />
                    <span className="truncate text-sm font-semibold text-ink-0">{lines.next}</span>
                    {lines.when && <span className="text-xs text-ink-500">{lines.when}</span>}
                  </span>
                </Link>
                {quick && (
                  <QuickMarkButton
                    title={{ itemId: String(w.item_id), itemType: type, itemName: w.item_name, imageUrl: w.image_url }}
                    className="absolute right-2.5 top-2.5"
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}

      {paused.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-card border border-dashed border-line-strong px-4 py-3.5 sm:px-5">
          <span className="font-mono text-xs uppercase tracking-wider text-ink-500">Paused a while</span>
          <ul className="flex min-w-0 flex-wrap gap-x-5 gap-y-3">
            {paused.slice(0, 8).map((p) => {
              const type = p.item_type === "tv" ? "tv" : "movie";
              return (
                <li key={`${p.item_type}:${p.item_id}`} className="min-w-0">
                  <Link href={titlePath(type, p.item_id, p.item_name)} className="group flex min-h-11 items-center gap-2.5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={getPosterUrl(p.image_url, "w92")}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className={`aspect-2/3 w-9 shrink-0 rounded-media bg-hover object-cover ${p.status === "dropped" ? "grayscale transition group-hover:grayscale-0 motion-reduce:transition-none" : ""}`}
                    />
                    <span className="min-w-0">
                      <span className="block max-w-40 truncate text-sm font-medium text-ink-0 group-hover:underline">{p.item_name}</span>
                      <span className="block text-xs text-ink-500">{p.status === "dropped" ? "Set down" : "On hold"}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          {mine && <span className="text-sm text-ink-500">Nothing goes stale. Pick one up when you like.</span>}
        </div>
      )}
    </ProfileSection>
  );
}
