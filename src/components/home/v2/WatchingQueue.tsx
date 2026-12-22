"use client";

import { useContext, useState } from "react";
import useSWR, { type KeyedMutator } from "swr";
import toast from "react-hot-toast";
import { Check, ChevronRight, LoaderCircle, Play } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import Faces from "@components/ds/Faces";
import { useLogIt } from "@components/ds/LogItButton";
import { markToast } from "@components/ds/markToast";
import { stillUrl, useTitleBrief } from "@components/search/v2/browseData";
import UserPrefrenceContext from "@/app/contextAPI/userPrefrence";
import { supabase } from "@/utils/supabase/client";
import { swrFetcher } from "@/utils/swrFetcher";
import { getPosterUrl } from "@/utils/imageUrl";
import { episodePath, titlePath } from "@/utils/urls";
import { todayIso } from "@/utils/viewings";
import { epKey, returnLabel, seasonsOf, type Ep } from "@/lib/logging/episodes";
import { laneOf, whenLabel, type Save } from "@/lib/people/lanes";
import { names } from "@/lib/people/home";
import { runtimeLabel } from "@/lib/rooms/events";
import type { WatchingItem } from "@/lib/db/home";
import type { RoomPerson } from "@/lib/db/rooms";
import type { PersonWatching } from "@/lib/db/peopleActivity";
import type { ShowNext } from "@/app/api/show-next/route";
import type { TitleBrief } from "@/app/api/title-brief/route";
import { card, darkPill, outlinePill } from "./parts";
import { nextAfterPosition } from "./picks";
import type { TitleFacts } from "./reads";

/**
 * What you're watching (Home and HomePhone boards) — where Up next went.
 * The show or film you're on as a large still, with its next episode and one
 * tap to tick it; three more of what you're part-way through beside it; then
 * your Watch later, newest first, with "See all in You". On a phone the cards
 * are one row that scrolls sideways, and Watch later is a single line.
 *
 * No server work of its own: your episodes of these shows are one read under
 * RLS, each show's seasons come from `/api/show-next` and each still from
 * `/api/title-brief` (both edge-cached for everyone), and the saves are the
 * Log it sheet's own cache entry. The next episode's name shows, never its
 * picture: the spoiler shield keeps that folded until you've watched it
 * (utils/title/spoilers), so the still is the show's own.
 */
type Watched = Map<string, Set<string>>;

const SHELF = 8;
/** Beside the large card. The rest are in You, under Watching now. */
const BESIDE = 3;

export default function WatchingQueue({
  me,
  username,
  watching,
  saves,
  facts,
  friendsWatching,
  people,
}: {
  me: string;
  username: string | null;
  watching: WatchingItem[] | undefined;
  saves: Save[] | undefined;
  /** Year and length of what you've saved (./reads.ts). */
  facts: Map<string, TitleFacts> | undefined;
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
    [...new Set(friendsWatching.filter((f) => f.itemId === String(w.item_id) && f.itemType === (w.item_type === "tv" ? "tv" : "movie")).map((f) => f.userId))]
      .map((id) => people.get(id))
      .filter((p): p is RoomPerson => !!p);

  const [lead, ...rest] = items;
  const loading = !watching || !saves;

  return (
    <section id="watching" aria-labelledby="watching-h" className="scroll-mt-24">
      <div className="mb-3 flex flex-wrap items-baseline gap-x-4 gap-y-1 md:mb-5">
        <h2 id="watching-h" className="text-2xl text-ink-0 md:text-3xl">
          What you&apos;re watching
        </h2>
        {lead && <span className="font-mono text-xs uppercase tracking-wider text-ink-500 max-md:hidden">Where you left off</span>}
        {username && rest.length > BESIDE && (
          <Link href={`/app/profile/${encodeURIComponent(username)}#watching`} className="ml-auto inline-flex min-h-11 items-center gap-1 text-sm font-medium text-accent hover:underline hover:underline-offset-4 md:min-h-0">
            All {items.length} in You
            <ChevronRight className="size-3.5" aria-hidden />
          </Link>
        )}
      </div>

      {loading ? (
        <div className="h-56 rounded-card bg-hover md:h-120" aria-hidden />
      ) : !lead && !saves.length ? (
        <div className={`${card} px-5 py-6`}>
          <p className="font-display text-xl text-ink-0">Nothing on the go.</p>
          <p className="mt-1 text-sm text-ink-400">Save a film from its page and it waits here. When someone passes you one, it&apos;s under Waiting on you, with their name on it.</p>
          <Link href="/app/search" className={`${darkPill} mt-4`}>
            Find something
          </Link>
        </div>
      ) : (
        <div className="flex flex-col gap-3 md:gap-8">
          {lead ? (
            <div className="no-scrollbar -mx-gutter flex snap-x scroll-px-gutter gap-3 overflow-x-auto px-gutter md:mx-0 md:flex-wrap md:items-stretch md:gap-6 md:overflow-visible md:px-0">
              <LeadCard item={lead} watched={watched} mutate={mutate} alongside={withYou(lead)} />
              {rest.length > 0 && (
                <ul className="contents md:flex md:min-w-0 md:grow md:basis-110 md:flex-col md:gap-3">
                  {rest.slice(0, BESIDE).map((w) => (
                    <QueueCard key={`${w.item_type}:${w.item_id}`} item={w} watched={watched} mutate={mutate} />
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <p className="text-sm text-ink-400">Nothing on the go. When you start a film or a series, it&apos;s here with your place in it.</p>
          )}
          {saves.length > 0 && <WatchLater saves={saves} facts={facts} username={username} />}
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

/* ── Where you are ──────────────────────────────────────────────────────── */

const sinceLabel = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

/** Your place in one title, from the reads above and the show's own shape. */
function usePlace(item: WatchingItem, watched: Watched | undefined) {
  const type: "movie" | "tv" = item.item_type === "tv" ? "tv" : "movie";
  const { data: show, error } = useSWR<ShowNext>(type === "tv" ? `/api/show-next?id=${item.item_id}` : null, swrFetcher, { revalidateOnFocus: false });
  const mine = watched?.get(String(item.item_id));
  // The read came back without this show: nothing of it is ticked.
  const none = type === "tv" && !!watched && !mine;
  const next = type === "tv" && show && mine ? nextAfterPosition(show.seasons, mine, show.lastAired) : null;
  return { type, show, mine, none, next, settled: type === "movie" || !!error || (!!show && !!watched), href: titlePath(type, item.item_id, item.item_name) };
}

/** The still, or the poster standing in for one; dark while neither is known. */
function Still({ brief, poster, eager = false }: { brief: TitleBrief | null | undefined; poster: string | null; eager?: boolean }) {
  if (brief === undefined) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={brief?.backdrop ? stillUrl(brief.backdrop, eager ? "w1280" : "w780") : getPosterUrl(poster, "w342")}
      srcSet={eager && brief?.backdrop ? `${stillUrl(brief.backdrop, "w780")} 780w, ${stillUrl(brief.backdrop, "w1280")} 1280w` : undefined}
      sizes={eager ? "(min-width: 48rem) 60vw, 18rem" : undefined}
      alt=""
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      className="img-fade absolute inset-0 h-full w-full object-cover object-[50%_35%]"
    />
  );
}

/* ── The one you're on ──────────────────────────────────────────────────── */

function LeadCard({ item, watched, mutate, alongside }: { item: WatchingItem; watched: Watched | undefined; mutate: KeyedMutator<Watched>; alongside: RoomPerson[] }) {
  const { type, show, mine, none, next, settled, href } = usePlace(item, watched);
  const brief = useTitleBrief(settled ? { itemType: type, itemId: String(item.item_id) } : null, next?.s);
  const season = next && show && mine ? seasonsOf(show.seasons, mine, show.lastAired).find((s) => s.s === next.s) : null;
  const ticker = useMarkEpisode(String(item.item_id), item.item_name, mutate);

  const episode = next ? brief?.season?.find((e) => e.e === next.e) : undefined;
  const long = runtimeLabel(next ? episode?.runtime ?? null : type === "movie" ? brief?.runtime ?? null : null);
  const left = season ? runtimeLabel((brief?.season ?? []).filter((e) => e.e <= season.aired && !mine?.has(epKey(season.s, e.e))).reduce((sum, e) => sum + (e.runtime ?? 0), 0)) : null;
  const on = brief?.service ? `on ${brief.service}` : null;
  const since = sinceLabel(item.started_at);
  const caughtUp = show && mine ? returnLabel(show, todayIso()) ?? "You're caught up" : null;

  const headline = episode?.name ?? (next ? `Episode ${next.e}` : item.item_name);
  const eyebrow = type === "movie" ? ["Film", long].filter(Boolean).join(" · ") : next ? [`Next up · Season ${next.s}, episode ${next.e}`, long].filter(Boolean).join(" · ") : caughtUp ?? "Series · pick up where you left off";
  const chip = type === "movie" ? ["Film", long] : next ? ["Next", `S${next.s} E${next.e}`, long] : [caughtUp ?? "Series"];
  const under = [type === "movie" ? `Part-way through since ${since}` : next ? item.item_name : null, on].filter(Boolean).join(" · ");
  const open = next ? episodePath(item.item_id, next.s, next.e, item.item_name) : href;

  return (
    <article className={`flex w-71 shrink-0 snap-start flex-col overflow-hidden ${card} md:w-auto md:min-w-0 md:shrink md:grow-999 md:basis-150`}>
      <Link href={open} data-theme="dark" className="relative block shrink-0 overflow-hidden bg-page max-md:aspect-video md:aspect-2/1 md:grow" aria-label={next ? `Open season ${next.s}, episode ${next.e} of ${item.item_name}` : `Open ${item.item_name}`}>
        <Still brief={brief} poster={item.image_url} eager />
        <span aria-hidden className="absolute inset-0 bg-linear-to-t from-page/92 via-page/40 via-42% to-transparent to-70% max-md:hidden" />
        <span aria-hidden className="absolute left-2.5 top-2.5 grid size-10 place-items-center rounded-full bg-ink-0 text-page md:left-6 md:top-5 md:size-13">
          <Play className="size-4 fill-current md:size-5" />
        </span>
        <span className="absolute bottom-2.5 left-2.5 rounded-full bg-page/85 px-2 py-1 font-mono text-xs uppercase leading-none tracking-wider text-ink-0 md:hidden">{chip.filter(Boolean).join(" · ")}</span>
        <span className="absolute inset-x-7 bottom-6 flex flex-col gap-1.5 max-md:hidden">
          <span className="font-mono text-xs uppercase tracking-wider text-ink-400">{eyebrow}</span>
          <span className="font-display text-4xl font-medium leading-none tracking-tight text-ink-0">{headline}</span>
          {under && <span className="text-base text-ink-400">{under}</span>}
        </span>
      </Link>

      {/* Phone: the words sit under the still. */}
      <div className="flex flex-1 flex-col gap-1 px-3.5 pb-3.5 pt-3 md:hidden">
        <span className="line-clamp-2 font-display text-xl font-medium leading-tight text-ink-0">{headline}</span>
        <span className="text-sm text-ink-400">{[under, season ? `${season.seen} of ${season.aired} in season ${season.s}` : null].filter(Boolean).join(" · ")}</span>
        <Alongside people={alongside} />
        {next && <Tick next={next} name={item.item_name} ticker={ticker} className="mt-auto" />}
      </div>

      <div className="hidden shrink-0 flex-wrap items-center gap-x-7 gap-y-4 px-6 pb-5 pt-4.5 md:flex">
        {season ? (
          <div className="flex min-w-0 grow basis-66 flex-col gap-2">
            <span className="text-sm text-ink-400">
              <strong className="font-semibold text-ink-0">Season {season.s}</strong> · {season.seen} of {season.aired} watched{left ? ` · ${left} left` : ""}
            </span>
            <span aria-hidden className="flex gap-1">
              {Array.from({ length: Math.min(season.aired, 26) }, (_, i) => (
                <span key={i} className={`h-1.5 flex-1 rounded-full ${mine?.has(epKey(season.s, i + 1)) ? "bg-action" : next?.e === i + 1 ? "bg-inverse" : "bg-active"}`} />
              ))}
            </span>
          </div>
        ) : (
          <p className="min-w-0 grow basis-55 text-sm text-ink-400">
            {type === "movie" ? "Finished it? Log it and it's in your diary for today." : none ? "Nothing ticked yet. Say which episode you're on and it keeps your place." : caughtUp ? `${caughtUp}.` : ""}
          </p>
        )}
        <Alongside people={alongside} className="min-w-0 grow basis-50" />
        <div className="flex flex-wrap gap-2">
          {next ? (
            <Tick next={next} name={item.item_name} ticker={ticker} />
          ) : type === "movie" ? (
            <Link href={href} className={darkPill}>
              <Play className="size-3.5 fill-current" aria-hidden />
              Resume
            </Link>
          ) : null}
          {type === "movie" ? (
            <Finished item={item} />
          ) : (
            <Link href={href} className={outlinePill}>
              {none ? "Which episode are you on?" : "The show"}
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}

/** "priya is watching it too": only what they've said themselves. */
function Alongside({ people, className = "" }: { people: RoomPerson[]; className?: string }) {
  if (!people.length) return null;
  return (
    <span className={`flex items-center gap-2.5 text-sm text-ink-400 max-md:mt-1 ${className}`}>
      <Faces people={people} size={28} max={2} />
      <span>
        <strong className="font-semibold text-ink-0">{names(people.map((p) => p.username))}</strong> {people.length > 1 ? "are" : "is"} watching it too.
      </span>
    </span>
  );
}

function Tick({ next, name, ticker, small = false, className = "" }: { next: Ep; name: string; ticker: ReturnType<typeof useMarkEpisode>; small?: boolean; className?: string }) {
  return (
    <button
      type="button"
      onClick={() => void ticker.mark(next)}
      disabled={ticker.busy}
      aria-label={`Mark season ${next.s} episode ${next.e} of ${name} watched`}
      className={`${darkPill} ${small ? "md:min-h-9 md:px-3" : ""} ${className}`}
    >
      {ticker.busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}
      Watched S{next.s} E{next.e}
    </button>
  );
}

/** Logs the film for today in one tap, with Undo; after that it opens the entry (ds/LogItButton). */
function Finished({ item, className = "" }: { item: WatchingItem; className?: string }) {
  const { busy, logged, log, openDetails, sheet } = useLogIt({ itemId: String(item.item_id), itemType: "movie", itemName: item.item_name, imageUrl: item.image_url, genres: item.genres });
  return (
    <>
      <button type="button" onClick={logged ? openDetails : () => void log()} disabled={busy} className={`${outlinePill} ${className}`}>
        {logged ? "In your diary" : "Finished? Log it"}
      </button>
      {sheet}
    </>
  );
}

/* ── The rest of the queue ──────────────────────────────────────────────── */

function QueueCard({ item, watched, mutate }: { item: WatchingItem; watched: Watched | undefined; mutate: KeyedMutator<Watched> }) {
  const { type, show, mine, none, next, href } = usePlace(item, watched);
  const brief = useTitleBrief({ itemType: type, itemId: String(item.item_id) });
  const ticker = useMarkEpisode(String(item.item_id), item.item_name, mutate);
  const on = brief?.service ? ` On ${brief.service}.` : "";
  const kind =
    type === "movie"
      ? ["Film", runtimeLabel(brief?.runtime ?? null)]
      : ["Series", brief?.episodes ? `${brief.episodes} episode${brief.episodes === 1 ? "" : "s"}` : null, brief?.year];
  const line =
    type === "movie"
      ? `Part-way through since ${sinceLabel(item.started_at)}.`
      : next
        ? `Season ${next.s}, episode ${next.e} is next.`
        : show && mine
          ? `${returnLabel(show, todayIso()) ?? "You're caught up"}.`
          : `Pick up where you left off. Last marked ${sinceLabel(item.started_at)}.`;

  return (
    <li className={`flex w-52 shrink-0 snap-start flex-col overflow-hidden ${card} md:w-auto md:shrink md:grow md:flex-row md:items-center md:gap-4 md:p-3`}>
      <Link href={href} tabIndex={-1} aria-hidden data-theme="dark" className="relative block shrink-0 overflow-hidden bg-page max-md:aspect-video md:aspect-3/2 md:w-37.5 md:rounded-media">
        <Still brief={brief} poster={item.image_url} />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 max-md:px-3.5 max-md:pb-3.5 max-md:pt-3">
        <span className="truncate font-mono text-xs uppercase tracking-wide text-ink-500">{kind.filter(Boolean).join(" · ")}</span>
        <Link href={href} className="line-clamp-2 font-semibold leading-snug text-ink-0 hover:underline">
          {item.item_name}
        </Link>
        <span className="text-sm leading-snug text-ink-400">
          {line}
          {on}
        </span>
        <div className="flex flex-wrap gap-1.5 max-md:mt-auto max-md:pt-2.5 md:mt-2">
          {next ? (
            <>
              <Tick next={next} name={item.item_name} ticker={ticker} small />
              <Link href={href} className={`${outlinePill} max-md:hidden md:min-h-9 md:px-3`}>
                The show
              </Link>
            </>
          ) : type === "movie" ? (
            <>
              <Link href={href} className={`${darkPill} md:min-h-9 md:px-3`}>
                <Play className="size-3 fill-current" aria-hidden />
                Resume
              </Link>
              <Finished item={item} className="max-md:hidden md:min-h-9 md:px-3" />
            </>
          ) : (
            <Link href={href} className={`${outlinePill} max-md:hidden md:min-h-9 md:px-3`}>
              {none ? "Which episode are you on?" : "The show"}
            </Link>
          )}
        </div>
      </div>
    </li>
  );
}

/* ── Watch later ────────────────────────────────────────────────────────── */

function WatchLater({ saves, facts, username }: { saves: Save[]; facts: Map<string, TitleFacts> | undefined; username: string | null }) {
  const today = todayIso();
  // Lined up first (tonight, a date, the weekend), then newest: the order they arrive in.
  const soon = saves.filter((s) => laneOf(s, today) !== "someday");
  const shelf = [...soon, ...saves.filter((s) => !soon.includes(s))].slice(0, SHELF);
  const all = username ? `/app/profile/${encodeURIComponent(username)}#later` : "/app/search";
  const newest = saves[0];
  const from = newest.withPerson?.username ?? newest.withName;

  return (
    <div>
      {/* Phone: one line that opens the whole shelf (HomePhone board). */}
      <Link href={all} className={`flex items-center gap-3 px-3 py-2.5 md:hidden ${card}`}>
        <span aria-hidden className="flex shrink-0">
          {shelf.slice(0, 3).map((s, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={`${s.itemType}:${s.itemId}`} src={getPosterUrl(s.imageUrl, "w92")} alt="" loading="lazy" className={`aspect-2/3 w-8.5 rounded-sm border-2 border-raised bg-hover object-cover ${i ? "-ml-3.5" : ""}`} />
          ))}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <strong className="font-semibold text-ink-0">Watch later</strong>
          <span className="truncate text-sm text-ink-400">
            {saves.length} saved · newest is {newest.itemName}
            {from ? `, from ${from}` : ""}
          </span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-ink-500" aria-hidden />
      </Link>

      <div className="max-md:hidden">
        <div className="mb-3.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h3 className="text-xl font-semibold text-ink-0">Watch later</h3>
          <span className="text-sm text-ink-500">{saves.length} saved · newest first</span>
          {username && (
            <Link href={all} className="ml-auto inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline hover:underline-offset-4">
              See all in You
              <ChevronRight className="size-3.5" aria-hidden />
            </Link>
          )}
        </div>
        <ul className="grid grid-cols-4 gap-4 lg:grid-cols-8">
          {shelf.map((s) => {
            const who = s.withPerson ?? (s.withName ? { username: s.withName, avatarUrl: null } : null);
            const when = whenLabel(s, today);
            const f = facts?.get(`${s.itemType}:${s.itemId}`);
            const line = [f?.year, s.itemType === "tv" ? "Series" : runtimeLabel(f?.runtime ?? null)].filter(Boolean).join(" · ");
            return (
              <li key={`${s.itemType}:${s.itemId}`} className="min-w-0">
                <Link href={titlePath(s.itemType, s.itemId, s.itemName)} className="group flex flex-col gap-1.5">
                  <span className="relative block">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={getPosterUrl(s.imageUrl, "w342")} alt="" loading="lazy" className="aspect-2/3 w-full rounded-media bg-hover object-cover transition-opacity group-hover:opacity-90" />
                    {(who || when) && (
                      <span className={`absolute bottom-2 left-2 flex max-w-9/10 items-center gap-1.5 rounded-full bg-raised py-0.5 pr-2.5 text-xs font-medium text-ink-0 ${who ? "pl-0.5" : "pl-2.5"}`}>
                        {who ? <Avatar src={who.avatarUrl} name={who.username} size={20} /> : null}
                        <span className="truncate">{when ?? `from ${who!.username}`}</span>
                      </span>
                    )}
                  </span>
                  <strong className="line-clamp-2 text-sm font-semibold leading-snug text-ink-0">{s.itemName}</strong>
                  {line && <span className="text-sm leading-tight text-ink-500">{line}</span>}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
