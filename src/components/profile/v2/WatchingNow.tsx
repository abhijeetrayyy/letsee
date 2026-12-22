"use client";

import { useState } from "react";
import useSWR from "swr";
import { ArrowRight } from "lucide-react";
import Link from "@components/ui/AppLink";
import { QuickMarkButton } from "@components/ds/QuickMarks";
import type { ShowNext } from "@/app/api/show-next/route";
import { useToday } from "@/hooks/useToday";
import { formatRuntime } from "@/utils/title/logo";
import { supabase } from "@/utils/supabase/client";
import { swrFetcher } from "@/utils/swrFetcher";
import { getPosterUrl } from "@/utils/imageUrl";
import { titlePath } from "@/utils/urls";
import ProfileSection, { sectionLink } from "./ProfileSection";
import { seasonProgress, seriesPlace, type EpisodeRow } from "./profileLogic";
import { refKey, useTitleFacts, type Facts } from "./titleFacts";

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
 * (the same rule as the profile). How many episodes the season has comes from
 * the show itself, a card at a time (WatchCard).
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

/** Four cards across (board Profile); the rest are a link or a tap away. */
const SHOWN = 4;
/** The dashed row holds what fits in one line. */
const ROW = 6;
/** Untouched for four weeks: paused, whatever its status says. */
const WHILE_DAYS = 28;

type Place = ReturnType<typeof seriesPlace>;
const typeOf = (i: Started) => (i.item_type === "tv" ? ("tv" as const) : ("movie" as const));

/**
 * Watching now (board Profile): a card for each thing on the go — a series
 * says how far through its season you are and what's next, a film that it's
 * part-way — and one dashed row of what's been paused a while. Nothing goes
 * stale.
 */
export default function WatchingNow({ items, userId, username, mine, quick, places: showPlaces }: {
  items: Started[];
  userId: string;
  username: string;
  mine: boolean;
  quick: boolean;
  /** Whether this viewer may see which episodes and which days: with the diary closed, only that it's on the go. */
  places: boolean;
}) {
  const [all, setAll] = useState(false);
  const today = useToday();
  const watching = items.filter((i) => (i.status ?? "watching") === "watching");
  const cards = all ? watching : watching.slice(0, SHOWN);
  // The reader's day, after mount: "a while" is about now.
  const before = today ? new Date(today.y, today.m - 1, today.d - WHILE_DAYS).getTime() : null;
  const quietly = before === null || all ? [] : watching.slice(SHOWN).filter((w) => w.updated_at && new Date(w.updated_at).getTime() < before);
  const paused = [...quietly, ...items.filter((i) => i.status === "on_hold"), ...items.filter((i) => i.status === "dropped")].slice(0, ROW);
  const showIds = [...new Set([...cards, ...paused].filter((w) => w.item_type === "tv").map((w) => String(w.item_id)))].sort();
  const { data: known } = useSWR(showPlaces && showIds.length ? ["profile-places", userId, showIds.join(",")] : null, () => fetchPlaces(userId, showIds), { revalidateOnFocus: false, keepPreviousData: true });
  // Previewing your own as others keeps what your view read; it isn't theirs to see.
  const places = showPlaces ? known : undefined;
  const facts = useTitleFacts(cards.filter((c) => c.item_type !== "tv").map((c) => ({ type: "movie" as const, id: String(c.item_id) })));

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
      description={mine ? "Where you are in each" : showPlaces ? `Where ${username} is in each` : `What ${username} has on the go`}
      action={
        watching.length <= SHOWN ? null : mine ? (
          <Link href="/app" className={sectionLink}>
            All you&apos;re watching
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        ) : (
          <button type="button" aria-expanded={all} onClick={() => setAll((a) => !a)} className={sectionLink}>
            {all ? "Show fewer" : `All ${username} is watching`}
          </button>
        )
      }
    >
      {cards.length > 0 && (
        // A row to swipe on a phone (board ProfilePhone), four across on a wide screen.
        <ul className="no-scrollbar grid gap-4 max-sm:-mx-gutter max-sm:flex max-sm:snap-x max-sm:scroll-px-gutter max-sm:gap-3 max-sm:overflow-x-auto max-sm:px-gutter sm:grid-cols-2 xl:grid-cols-4">
          {cards.map((w, n) => (
            <WatchCard
              key={`${w.item_type}:${w.item_id}`}
              item={w}
              place={w.item_type === "tv" ? places?.get(String(w.item_id)) ?? null : null}
              facts={facts?.get(refKey({ type: typeOf(w), id: String(w.item_id) }))}
              mine={mine}
              quick={quick}
              open={showPlaces}
              eager={n < 4}
            />
          ))}
        </ul>
      )}

      {paused.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-card border border-dashed border-line-strong px-4 py-3.5 sm:px-4.5 lg:flex-nowrap">
          <span className="shrink-0 font-mono text-xs uppercase tracking-wider text-ink-500 max-lg:basis-full">Paused a while</span>
          <ul className="grid min-w-0 grow basis-0 grid-cols-2 gap-x-4 gap-y-3 max-lg:basis-full sm:grid-cols-4 xl:grid-cols-6 max-xl:[&>li:nth-child(n+5)]:hidden">
            {paused.map((p) => {
              const type = typeOf(p);
              const place = type === "tv" ? places?.get(String(p.item_id)) : null;
              return (
                <li key={`${p.item_type}:${p.item_id}`} className="min-w-0">
                  <Link href={titlePath(type, p.item_id, p.item_name)} className="group flex min-h-12 items-center gap-2.5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={getPosterUrl(p.image_url, "w92")} alt="" loading="lazy" decoding="async" className="aspect-2/3 w-8 shrink-0 rounded-sm bg-hover object-cover" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium leading-snug text-ink-0 group-hover:underline">{p.item_name}</span>
                      <span className="block truncate text-xs text-ink-500">{place ? `S${place.season} E${place.next.e - 1}` : p.status === "dropped" ? "Set down" : type === "tv" ? "Series" : "Film"}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          {mine && <span className="shrink-0 text-sm leading-snug text-ink-500 lg:max-w-40">Nothing goes stale. Pick one up when you like.</span>}
        </div>
      )}
    </ProfileSection>
  );
}

/** One thing on the go. A series asks for its own seasons (`/api/show-next`, one edge-cached answer per show, the one Home uses). */
function WatchCard({ item: w, place, facts, mine, quick, open, eager }: { item: Started; place: Place; facts: Facts | undefined; mine: boolean; quick: boolean; open: boolean; eager: boolean }) {
  const type = typeOf(w);
  const { data: show } = useSWR<ShowNext>(place ? `/api/show-next?id=${w.item_id}` : null, swrFetcher, { revalidateOnFocus: false });
  const progress = place && show ? seasonProgress(place, show.seasons) : null;
  const next = progress ? progress.next : place?.next ?? null;
  const lines =
    type === "tv"
      ? {
          kind: place ? `Series · season ${place.season}` : "Series",
          where: !open ? "Watching" : progress ? `${progress.seen} of ${progress.of} episodes` : place ? `${place.seen} ${place.seen === 1 ? "episode" : "episodes"} in` : "Just started",
          next: !open ? null : !place ? "Pick a first episode" : next ? `Next: ${next.s === place.season ? "" : `S${next.s} `}E${next.e}` : `Season ${place.season} finished`,
          when: place?.last ? `Last watched ${day(place.last)}` : null,
        }
      : {
          kind: ["Film", facts?.year, formatRuntime(facts?.runtime)].filter(Boolean).join(" · "),
          where: "Part-way through",
          next: !open ? null : w.updated_at ? `Started ${day(w.updated_at, true)}` : "Started",
          when: mine ? "Finish it and log it" : null,
        };
  return (
    <li className="relative min-w-0 max-sm:w-66 max-sm:shrink-0 max-sm:snap-start">
      <Link href={titlePath(type, w.item_id, w.item_name)} className="flex h-full min-w-0 gap-3 rounded-card border border-line bg-raised p-3 transition-colors hover:bg-hover sm:gap-4 sm:p-3.5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={getPosterUrl(w.image_url, "w154")} alt="" loading={eager ? "eager" : "lazy"} decoding="async" className="aspect-2/3 w-16 shrink-0 self-start rounded-media bg-hover object-cover sm:w-23" />
        <span className="flex min-w-0 flex-1 flex-col gap-1 sm:gap-1.5">
          <span className={`truncate font-mono text-xs uppercase tracking-wider text-ink-500 ${quick ? "pr-8" : ""}`}>{lines.kind}</span>
          <strong className="truncate text-base font-semibold leading-snug text-ink-0 sm:line-clamp-2 sm:whitespace-normal">{w.item_name}</strong>
          <span className="text-sm leading-snug text-ink-400">{lines.where}</span>
          {type === "movie" ? (
            <span aria-hidden className="h-0 border-t-4 border-dashed border-line-strong" />
          ) : progress ? (
            <span aria-hidden className="h-1 overflow-hidden rounded-full bg-line">
              <span className="block h-full rounded-full bg-accent" style={{ width: `${(progress.seen / progress.of) * 100}%` }} />
            </span>
          ) : null}
          <span className="flex-1" />
          {lines.next && <span className="truncate text-sm font-semibold leading-snug text-ink-0">{lines.next}</span>}
          {lines.when && <span className="text-xs text-ink-500 max-sm:hidden">{lines.when}</span>}
        </span>
      </Link>
      {quick && (
        <QuickMarkButton title={{ itemId: String(w.item_id), itemType: type, itemName: w.item_name, imageUrl: w.image_url }} className="absolute right-2.5 top-2.5" />
      )}
    </li>
  );
}
