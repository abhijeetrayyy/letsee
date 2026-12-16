"use client";

import { useContext, useState } from "react";
import useSWR, { type KeyedMutator } from "swr";
import toast from "react-hot-toast";
import { ArrowRight, Check, LoaderCircle } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import FilmLight from "@components/ds/FilmLight";
import LogItButton from "@components/ds/LogItButton";
import { markToast } from "@components/ds/markToast";
import UserPrefrenceContext from "@/app/contextAPI/userPrefrence";
import { supabase } from "@/utils/supabase/client";
import { swrFetcher } from "@/utils/swrFetcher";
import { getPosterUrl } from "@/utils/imageUrl";
import { titlePath } from "@/utils/urls";
import { todayIso } from "@/utils/viewings";
import { epKey, returnLabel, seasonsOf, type Ep } from "@/lib/logging/episodes";
import { laneOf, whenLabel, type Save } from "@/lib/people/lanes";
import { names } from "@/lib/people/home";
import type { WatchingItem } from "@/lib/db/home";
import type { RoomPerson } from "@/lib/db/rooms";
import type { PersonWatching } from "@/lib/db/peopleActivity";
import type { ShowNext } from "@/app/api/show-next/route";
import { nextAfterPosition } from "./picks";

/**
 * What you're watching (Home and HomePhone boards) — where Up next went.
 * The show or film you're on, large, with its next episode and one tap to
 * tick it; the rest of what you're part-way through; then your Watch later,
 * newest first, with "See all in You".
 *
 * No server work of its own: your episodes of these shows are one read under
 * RLS, each show's seasons come from `/api/show-next` (edge-cached for
 * everyone), and the saves are the Log it sheet's own cache entry.
 */
type Watched = Map<string, Set<string>>;

const SHELF = 8;

export default function WatchingQueue({
  me,
  username,
  watching,
  saves,
  friendsWatching,
  people,
}: {
  me: string;
  username: string | null;
  watching: WatchingItem[] | undefined;
  saves: Save[] | undefined;
  /** What your people are part-way through (Home's activity read). */
  friendsWatching: PersonWatching[];
  people: Map<string, RoomPerson>;
}) {
  const items = watching ?? [];
  const shows = items.filter((w) => w.item_type === "tv").map((w) => String(w.item_id));
  const { data: watched, mutate } = useSWR<Watched>(
    shows.length ? ["rail-episodes", me, shows.join(",")] : null,
    async () => {
      const { data, error } = await supabase.from("watched_episodes").select("show_id, season_number, episode_number").eq("user_id", me).in("show_id", shows).gt("season_number", 0).limit(20000);
      // Unknown isn't "nothing watched": say nothing rather than the wrong episode.
      if (error) throw error;
      const byShow: Watched = new Map();
      for (const r of data ?? []) {
        const set = byShow.get(String(r.show_id)) ?? new Set<string>();
        set.add(epKey(r.season_number, r.episode_number));
        byShow.set(String(r.show_id), set);
      }
      return byShow;
    },
    { revalidateOnFocus: false },
  );

  const withYou = (w: WatchingItem) =>
    names(
      [...new Set(friendsWatching.filter((f) => f.itemId === String(w.item_id) && f.itemType === (w.item_type === "tv" ? "tv" : "movie")).map((f) => f.userId))]
        .map((id) => people.get(id)?.username)
        .filter((n): n is string => !!n),
    );

  const [lead, ...rest] = items;
  const loading = !watching || !saves;

  return (
    <section id="watching" aria-labelledby="watching-h" className="scroll-mt-24">
      <div className="mb-5 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 id="watching-h" className="font-display text-3xl text-ink-0">
          What you&apos;re watching
        </h2>
        {lead && <span className="font-mono text-xs uppercase tracking-wider text-ink-500">Where you left off</span>}
      </div>

      {loading ? (
        <div className="h-56 rounded-card bg-hover" aria-hidden />
      ) : !lead && !saves.length ? (
        <div className="rounded-card border border-line-strong bg-raised px-5 py-6">
          <p className="font-display text-xl text-ink-0">Nothing on the go.</p>
          <p className="mt-1 text-sm text-ink-400">Save a film from its page and it waits here. When someone passes you one, it&apos;s under Waiting on you, with their name on it.</p>
          <Link href="/app/search" className="btn-secondary mt-4 min-h-11">
            Find something
          </Link>
        </div>
      ) : (
        <div className="flex flex-col gap-8">
          {lead && (
            <div className="flex flex-wrap items-stretch gap-6">
              <div className="min-w-0 grow-999 basis-150">
                <LeadCard item={lead} watched={watched} mutate={mutate} alongside={withYou(lead)} />
              </div>
              {rest.length > 0 && (
                <ul className="flex min-w-0 grow basis-80 flex-col gap-3">
                  {rest.slice(0, 5).map((w) => (
                    <QueueRow key={`${w.item_type}:${w.item_id}`} item={w} watched={watched} mutate={mutate} />
                  ))}
                </ul>
              )}
            </div>
          )}
          {saves.length > 0 && <WatchLater saves={saves} username={username} />}
        </div>
      )}
    </section>
  );
}

/* ── Ticking an episode ─────────────────────────────────────────────────── */

/**
 * Marks one episode, with Undo. Through the bulk route, which upserts, so a
 * double tap can never un-mark it; the place moves on at once and the read
 * is refreshed after the write lands.
 */
function useMarkEpisode(showId: string, showName: string, mutate: KeyedMutator<Watched>) {
  const { refreshPreferences } = useContext(UserPrefrenceContext);
  const [busy, setBusy] = useState(false);
  const send = (ep: Ep, action: "mark" | "unmark") =>
    fetch("/api/watched-episodes-bulk", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ showId, episodes: [{ season_number: ep.s, episode_number: ep.e }], action }),
    }).then((r) => r.ok, () => false);
  const shift = (ep: Ep, on: boolean) =>
    mutate((cur) => {
      const next: Watched = new Map(cur ?? []);
      const set = new Set(next.get(showId) ?? []);
      if (on) set.add(epKey(ep.s, ep.e));
      else set.delete(epKey(ep.s, ep.e));
      next.set(showId, set);
      return next;
    }, { revalidate: false });

  const mark = async (ep: Ep) => {
    if (busy) return;
    setBusy(true);
    void shift(ep, true);
    const ok = await send(ep, "mark");
    setBusy(false);
    if (!ok) {
      void shift(ep, false);
      toast.error("That didn't save. Check your connection.");
      return;
    }
    void mutate();
    // The last episode finishes the series: the marks everywhere follow.
    void refreshPreferences();
    markToast({
      text: `Marked ${showName} S${ep.s} E${ep.e}`,
      undo: async () => {
        void shift(ep, false);
        if (!(await send(ep, "unmark"))) toast.error("Couldn't undo that.");
        void mutate();
        void refreshPreferences();
      },
    });
  };
  return { busy, mark };
}

/* ── The one you're on ──────────────────────────────────────────────────── */

function LeadCard({ item, watched, mutate, alongside }: { item: WatchingItem; watched: Watched | undefined; mutate: KeyedMutator<Watched>; alongside: string }) {
  const type = item.item_type === "tv" ? "tv" : "movie";
  const href = titlePath(type, item.item_id, item.item_name);
  const poster = getPosterUrl(item.image_url, "w342");
  const show = useSWR<ShowNext>(type === "tv" ? `/api/show-next?id=${item.item_id}` : null, swrFetcher, { revalidateOnFocus: false }).data;
  const mine = watched?.get(String(item.item_id));
  const next = type === "tv" && show && mine ? nextAfterPosition(show.seasons, mine, show.lastAired) : null;
  const season = next && show && mine ? seasonsOf(show.seasons, mine, show.lastAired).find((s) => s.s === next.s) : null;
  const ticker = useMarkEpisode(String(item.item_id), item.item_name, mutate);
  const since = new Date(item.started_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

  const eyebrow =
    type === "movie"
      ? `Film · part-way through since ${since}`
      : next
        ? `Next up · Season ${next.s}, episode ${next.e}`
        : show && mine && mine.size > 0
          ? returnLabel(show, todayIso()) ?? "You're caught up"
          : "Series · pick up where you left off";

  return (
    <article className="flex h-full flex-col overflow-hidden rounded-card border border-line bg-raised">
      <Link href={href} data-theme="dark" className="relative isolate flex flex-1 items-end gap-5 overflow-hidden bg-page p-5 sm:p-7">
        <FilmLight src={poster} strength={0.55} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={poster} alt="" className="relative aspect-2/3 w-24 shrink-0 rounded-media object-cover shadow-2xl ring-1 ring-inset ring-line-strong sm:w-32" />
        <span className="relative flex min-w-0 flex-col gap-1.5 pb-1">
          <span className="font-mono text-xs uppercase tracking-wider text-ink-400">{eyebrow}</span>
          <span className="font-display text-3xl leading-tight text-ink-0 sm:text-4xl">{item.item_name}</span>
        </span>
      </Link>
      <div className="flex shrink-0 flex-wrap items-center gap-x-7 gap-y-4 px-5 py-4 sm:px-6">
        <div className="flex min-w-0 flex-1 basis-56 flex-col gap-2">
          {season ? (
            <>
              <span className="text-sm text-ink-400">
                <strong className="font-semibold text-ink-0">Season {season.s}</strong> · {season.seen} of {season.aired} watched
              </span>
              <span aria-hidden className="flex gap-1">
                {Array.from({ length: Math.min(season.aired, 26) }, (_, i) => (
                  <span key={i} className={`h-1.5 flex-1 rounded-full ${mine?.has(epKey(season.s, i + 1)) ? "bg-action" : "bg-hover"}`} />
                ))}
              </span>
            </>
          ) : type === "tv" && mine && mine.size === 0 ? (
            <span className="text-sm text-ink-400">Nothing ticked yet. Tell it which episode you&apos;re on and it keeps your place.</span>
          ) : type === "movie" ? (
            <span className="text-sm text-ink-400">Finished it? Log it and it&apos;s in your diary for today.</span>
          ) : null}
          {alongside && (
            <span className="text-sm text-ink-400">
              <strong className="font-semibold text-ink-0">{alongside}</strong> {alongside.includes(" and ") ? "are" : "is"} watching it too.
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {next ? (
            <button type="button" onClick={() => void ticker.mark(next)} disabled={ticker.busy} className="btn-primary min-h-11 disabled:opacity-60">
              {ticker.busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}
              Watched S{next.s} E{next.e}
            </button>
          ) : type === "movie" ? (
            <LogItButton itemId={String(item.item_id)} itemType="movie" itemName={item.item_name} imageUrl={item.image_url} genres={item.genres} size="sm" label="Finished? Log it" className="min-h-11" />
          ) : null}
          <Link href={href} className="btn-secondary min-h-11">
            {type === "tv" ? (mine && mine.size === 0 ? "Which episode are you on?" : "The show") : "Where to watch"}
          </Link>
        </div>
      </div>
    </article>
  );
}

/* ── The rest of the queue ──────────────────────────────────────────────── */

function QueueRow({ item, watched, mutate }: { item: WatchingItem; watched: Watched | undefined; mutate: KeyedMutator<Watched> }) {
  const type = item.item_type === "tv" ? "tv" : "movie";
  const href = titlePath(type, item.item_id, item.item_name);
  const show = useSWR<ShowNext>(type === "tv" ? `/api/show-next?id=${item.item_id}` : null, swrFetcher, { revalidateOnFocus: false }).data;
  const mine = watched?.get(String(item.item_id));
  const next = type === "tv" && show && mine ? nextAfterPosition(show.seasons, mine, show.lastAired) : null;
  const ticker = useMarkEpisode(String(item.item_id), item.item_name, mutate);
  const since = new Date(item.started_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const line =
    type === "movie"
      ? `Part-way through since ${since}.`
      : next
        ? `S${next.s} E${next.e} is next.`
        : show && mine && mine.size > 0
          ? `${returnLabel(show, todayIso()) ?? "You're caught up"}.`
          : "Pick up where you left off.";

  return (
    <li className="flex items-center gap-3.5 rounded-card border border-line bg-raised p-3">
      <Link href={href} aria-label={`Open ${item.item_name}`} className="shrink-0">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={getPosterUrl(item.image_url, "w154")} alt="" loading="lazy" className="aspect-2/3 w-14 rounded-media bg-hover object-cover" />
      </Link>
      <div className="min-w-0 flex-1">
        <span className="block font-mono text-xs uppercase tracking-wide text-ink-500">{type === "tv" ? "Series" : "Film"}</span>
        <Link href={href} className="block truncate font-medium text-ink-0 hover:underline">
          {item.item_name}
        </Link>
        <span className="block truncate text-sm text-ink-400">{line}</span>
      </div>
      {next ? (
        <button
          type="button"
          onClick={() => void ticker.mark(next)}
          disabled={ticker.busy}
          aria-label={`Mark season ${next.s} episode ${next.e} of ${item.item_name} watched`}
          className="flex size-11 shrink-0 items-center justify-center rounded-full text-ink-0 ring-1 ring-inset ring-line-input transition-colors hover:bg-hover disabled:opacity-60"
        >
          {ticker.busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}
        </button>
      ) : (
        <Link href={href} aria-label={type === "tv" ? `Which episode of ${item.item_name} are you on?` : `Open ${item.item_name}`} className="flex size-11 shrink-0 items-center justify-center rounded-full text-ink-400 hover:bg-hover hover:text-ink-0">
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      )}
    </li>
  );
}

/* ── Watch later ────────────────────────────────────────────────────────── */

function WatchLater({ saves, username }: { saves: Save[]; username: string | null }) {
  const today = todayIso();
  // Lined up first (tonight, a date, the weekend), then newest: the order they arrive in.
  const soon = saves.filter((s) => laneOf(s, today) !== "someday");
  const shelf = [...soon, ...saves.filter((s) => !soon.includes(s))].slice(0, SHELF);
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 className="text-lg font-semibold text-ink-0">Watch later</h3>
        <span className="font-mono text-xs uppercase tracking-wide text-ink-500">{saves.length} saved · newest first</span>
        {username && (
          <Link href={`/app/profile/${encodeURIComponent(username)}#later`} className="ml-auto inline-flex min-h-11 items-center gap-1 text-sm font-medium text-ink-400 hover:text-ink-0">
            See all in You
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        )}
      </div>
      <ul className="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 lg:grid-cols-8">
        {shelf.map((s) => {
          const who = s.withPerson ?? (s.withName ? { username: s.withName, avatarUrl: null } : null);
          const when = whenLabel(s, today);
          return (
            <li key={`${s.itemType}:${s.itemId}`} className="min-w-0">
              <Link href={titlePath(s.itemType, s.itemId, s.itemName)} className="group block">
                <span className="relative block">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={getPosterUrl(s.imageUrl, "w342")} alt="" loading="lazy" className="aspect-2/3 w-full rounded-media bg-hover object-cover ring-1 ring-inset ring-line transition-opacity group-hover:opacity-90" />
                  {(who || when) && (
                    <span className="absolute inset-x-1.5 bottom-1.5 flex items-center gap-1.5 rounded-full bg-page/90 py-0.5 pl-0.5 pr-2 text-xs text-ink-0">
                      {who ? <Avatar src={who.avatarUrl} name={who.username} size={18} /> : null}
                      <span className="truncate">{when ?? `from ${who!.username}`}</span>
                    </span>
                  )}
                </span>
                <span className="mt-1.5 block truncate text-sm font-medium text-ink-0">{s.itemName}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
