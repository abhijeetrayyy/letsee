"use client";

import { useContext, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import useSWR, { mutate as mutateSWR } from "swr";
import toast from "react-hot-toast";
import { Ban, Check, ChevronDown, Link2, ListChecks, LoaderCircle, MapPin, MessageCircle, MoreHorizontal, NotebookPen, Pause, PenLine, Play, Plus, Repeat, Send } from "lucide-react";
import Link from "@components/ui/AppLink";
import { useDetails, type LogTitle } from "@components/ds/LogItButton";
import { markToast } from "@components/ds/markToast";
import { dayLabel } from "@components/ds/DayChip";
import ReactSheet from "@components/ds/ReactSheet";
import MarkSheet from "@components/ds/MarkSheet";
import { useMarks } from "@components/ds/MarkTiles";
import PassSheet from "@components/ds/PassSheet";
import { offerLink } from "@components/ds/offerLink";
import { rememberKey } from "@components/buttons/SaveContext";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import UserPrefrenceContext from "@/app/contextAPI/userPrefrence";
import { fetchMyViewings } from "@/lib/db/viewings";
import { viewingsKey } from "@/lib/db/keys";
import { statusWord, type Status } from "@/lib/logging/titleState";
import { swrFetcher } from "@/utils/swrFetcher";
import { epKey, leadsWithEpisode, nextEpisode, positionOf, type Ep, type SeasonInfo } from "@/lib/logging/episodes";
import { getPosterUrl } from "@/utils/imageUrl";
import { titlePath } from "@/utils/urls";
import type { PassTitle } from "@/lib/db/passes";

/** "S1 E4", as the boards write it. */
export const shortEp = (ep: Ep) => `S${ep.s} E${ep.e}`;

/** The row's quiet buttons: outlined, on their own dark ground over the still; three equal ones across a phone. */
export const heroButton =
  "inline-flex h-11.5 min-w-0 flex-1 basis-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-raised px-2 text-sm font-medium text-ink-0 ring-1 ring-inset ring-line-strong transition-colors hover:bg-hover disabled:opacity-60 md:flex-none md:basis-auto md:gap-2 md:bg-raised/60 md:px-4.5 md:text-base md:ring-line-input";
/** The last one, the trailer: a button like the others on a phone, only its words on a wide screen. */
export const heroButtonBare = `${heroButton} md:bg-transparent md:px-4 md:ring-0`;

const green = "inline-flex items-center justify-center gap-2 bg-action font-semibold text-on-action transition-colors hover:bg-action-hover disabled:opacity-60 h-12.5 text-base md:h-11.5";

/**
 * A title's controls, one row (Main and Series boards), with exactly one green
 * button in it.
 *
 * **A film**: *Watch later* saves it in one tap, and its arrow opens the mark
 * sheet (ds/MarkSheet: Watching, Watched, Favourite, who it's for and when).
 * Once it's marked, the green button says how it stands — Watched, Watching,
 * On Watch later — and all of it opens the sheet. Beside it: Log it (a dated
 * viewing), Pass to…, the trailer.
 *
 * **A series you've started** leads with the episode: *I watched S1 E4*. How
 * it stands is a quiet button beside it, opening the same sheet. Before you've
 * started, it leads like a film, with the first episode where Log it would be.
 *
 * Everything else is in ⋯: the diary entry, watched without a date, on hold
 * and dropped, where you are in a series and its episodes, reacting to one,
 * and a link to share. What the save is for, and why, is the Remember card
 * (buttons/SaveContext) in the page's rail.
 *
 * The page's HTML is the same for everyone, so until this device knows your
 * marks the green button's place is held by a plain shape, never by a guess.
 */
export default function TitleActions({
  itemId,
  itemType,
  itemName,
  posterPath,
  genres,
  adult,
  onPass,
  trailer,
  onPlace,
  onEpisodes,
  series,
}: {
  itemId: string;
  itemType: "movie" | "tv";
  itemName: string;
  posterPath: string | null;
  genres: string[];
  adult?: boolean;
  /** Pass to…: the page owns the sheet (`useTitleShare` below), so the bar's button opens the same one. */
  onPass: () => void;
  /** The trailer's button, already in the row's look (`heroButtonBare`). */
  trailer?: React.ReactNode;
  /** A series: set where you are (tv/PlaceSheet). */
  onPlace?: () => void;
  /** A series: open the episode tracker. */
  onEpisodes?: () => void;
  /** A series: its seasons and the last aired episode, for the next-episode action. */
  series?: { seasons: SeasonInfo[]; lastAired: Ep | null };
}) {
  const { user, status: authStatus } = useAuth();
  const me = authStatus === "ok" ? user?.id ?? null : null;
  const pathname = usePathname() ?? "/app";
  const login = `/login?next=${encodeURIComponent(pathname)}`;
  const { refreshPreferences } = useContext(UserPrefrenceContext);
  // The same cache entry as the viewings list in Takes, so a log here refreshes it there.
  const { data: viewings, mutate } = useSWR(me ? viewingsKey(itemId, itemType, me) : null, () => fetchMyViewings(me!, itemId, itemType), {
    revalidateOnFocus: false,
  });
  // Same cache entry as the season map, the episodes and the Up next card.
  const {
    data: episodes,
    error: episodesError,
    mutate: refreshEpisodes,
  } = useSWR<{ episodes?: { season_number: number; episode_number: number }[] }>(me && series ? `/api/watched-episodes?showId=${itemId}` : null, swrFetcher);
  const watchedEps = new Set((episodes?.episodes ?? []).map((r) => epKey(r.season_number, r.episode_number)));
  const next = series ? nextEpisode(series.seasons, watchedEps, series.lastAired) : null;
  /** Where you are, for "React to S1 E3" (ds/ReactSheet). */
  const position = series && episodes ? positionOf(series.seasons, watchedEps, series.lastAired) : null;

  const [marking, setMarking] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [reacting, setReacting] = useState(false);

  const imageUrl = posterPath ? getPosterUrl(posterPath, "w342") : null;
  const title: LogTitle = { itemId, itemType, itemName, imageUrl, genres, adult };
  // When, who, stars and words (ds/LogSheet). The list in Takes refreshes from the same key.
  const details = useDetails(title, { onChanged: () => void mutate() });
  const latest = viewings?.[0] ?? null;
  const logged = (viewings?.length ?? 0) > 0;
  const { tap, busy, status, stages, tapStage, loading } = useMarks(title, { logged, onLoggedTap: () => details.open(latest), where: "here" });

  /** Not known yet: signed in or not, your marks, or where you are in the series. */
  const settling = authStatus === "loading" || (!!me && (loading || (!!series && !episodes && !episodesError)));
  const seen = status === "watched" || (itemType === "movie" && logged);
  const episodeLeads = !!me && !!series && leadsWithEpisode(watchedEps, status, next);

  /** POST toggles an episode; the route also moves the show to Watching (or Watched on the last). */
  const toggleEpisode = async (ep: Ep) =>
    fetch("/api/watched-episode", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ showId: itemId, seasonNumber: ep.s, episodeNumber: ep.e }),
    }).then((r) => r.ok, () => false);

  /**
   * Marks, never toggles: the episode route flips whatever it's given, so a
   * button still showing an episode that was marked meanwhile (Finished, the
   * tracker, another tab) un-marked it while the toast said "Marked".
   */
  const markEpisode = async (ep: Ep) =>
    fetch("/api/watched-episodes-bulk", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ showId: itemId, episodes: [{ season_number: ep.s, episode_number: ep.e }], action: "mark" }),
    }).then((r) => r.ok, () => false);

  const markNext = async () => {
    if (!next || marking) return;
    const ep = next;
    // Undo only takes back what this tap added.
    const already = watchedEps.has(epKey(ep.s, ep.e));
    setMarking(true);
    const ok = await markEpisode(ep);
    if (!ok) {
      setMarking(false);
      toast.error("That didn't save. Check your connection.");
      return;
    }
    // Stay busy until the next episode is known: the route toggles, so a
    // second tap on the old label would unmark what was just marked.
    await Promise.all([refreshEpisodes(), refreshPreferences()]).catch(() => {});
    setMarking(false);
    markToast({
      text: `Marked ${shortEp(ep)}`,
      undo: already
        ? undefined
        : async () => {
            if (await toggleEpisode(ep)) await Promise.all([refreshEpisodes(), refreshPreferences()]).catch(() => {});
            else toast.error("Couldn't undo that.");
          },
    });
  };

  const openSheet = () => setSheet(true);
  const closeSheet = () => {
    setSheet(false);
    // The sheet writes the save's plan too; the Remember card reads it again.
    if (me) void mutateSWR(rememberKey(me, itemType, itemId));
  };

  const caughtUp = !!series && !next && watchedEps.size > 0;
  const stand = standing(status, seen, itemType, caughtUp);

  /* ── The green button ── */
  let lead: React.ReactNode;
  if (settling) {
    lead = <span aria-hidden className="block h-12.5 w-full rounded-full bg-raised md:h-11.5 md:w-46" />;
  } else if (!me) {
    lead = (
      <Split
        first={
          <Link href={login} className={`${green} flex-1 rounded-l-full pl-4 pr-4.5 md:flex-none`}>
            <Plus className="size-4.5" aria-hidden />
            Watch later
          </Link>
        }
        second={
          <Link href={login} aria-label="Other marks: Watched, Watching, Favourite" className={`${green} w-13 rounded-r-full md:w-10.5`}>
            <ChevronDown className="size-4" aria-hidden />
          </Link>
        }
      />
    );
  } else if (episodeLeads && next) {
    lead = (
      <button type="button" onClick={() => void markNext()} disabled={marking} aria-busy={marking} className={`${green} w-full rounded-full pl-4 pr-5 md:w-auto`}>
        {marking ? <LoaderCircle className="size-4.5 animate-spin motion-reduce:animate-none" aria-hidden /> : <Check className="size-4.5" aria-hidden />}
        I watched {shortEp(next)}
      </button>
    );
  } else {
    const Icon = busy === "later" ? LoaderCircle : stand.icon;
    lead = (
      <Split
        first={
          <button
            type="button"
            onClick={() => (stand.marked ? openSheet() : void tap("later"))}
            disabled={!!busy}
            aria-haspopup={stand.marked ? "dialog" : undefined}
            className={`${green} flex-1 rounded-l-full pl-4 pr-4.5 md:flex-none`}
          >
            <Icon className={`size-4.5 ${busy === "later" ? "animate-spin motion-reduce:animate-none" : ""}`} aria-hidden />
            {stand.label}
          </button>
        }
        second={
          <button type="button" onClick={openSheet} aria-haspopup="dialog" aria-label={stand.marked ? "Change how it's marked" : "Other marks: Watched, Watching, Favourite"} className={`${green} w-13 rounded-r-full md:w-10.5`}>
            <ChevronDown className="size-4" aria-hidden />
          </button>
        }
      />
    );
  }

  /* ── The one beside it ── */
  let second: React.ReactNode;
  if (settling && series) {
    second = <span aria-hidden className="block h-11.5 min-w-0 flex-1 basis-0 rounded-full bg-raised md:w-34 md:flex-none md:basis-auto" />;
  } else if (episodeLeads) {
    second = (
      <button type="button" onClick={openSheet} aria-haspopup="dialog" className={heroButton}>
        {status === "watching" && <span aria-hidden className="size-2 shrink-0 rounded-full bg-accent" />}
        {statusWord(status) ?? "Mark it"}
        <ChevronDown className="hidden size-3.5 md:block" aria-hidden />
      </button>
    );
  } else if (series && next && !seen) {
    const inside = (
      <>
        <Check className="size-4 shrink-0" aria-hidden />
        <span>
          <span className="hidden md:inline">I watched </span>
          {shortEp(next)}
        </span>
      </>
    );
    second = me ? (
      <button type="button" onClick={() => void markNext()} disabled={marking} aria-busy={marking} aria-label={`I watched ${shortEp(next)}`} className={heroButton}>
        {inside}
      </button>
    ) : (
      <Link href={login} aria-label={`I watched ${shortEp(next)}`} className={heroButton}>
        {inside}
      </Link>
    );
  } else {
    const inside = (
      <>
        <PenLine className="size-4 shrink-0" aria-hidden />
        {me && logged ? "Log again" : "Log it"}
      </>
    );
    second = me ? (
      <button type="button" onClick={() => details.open(null, logged ? { again: true } : undefined)} className={heroButton}>
        {inside}
      </button>
    ) : (
      <Link href={login} className={heroButton}>
        {inside}
      </Link>
    );
  }

  const shareLink = () => void offerLink({ title: itemName, url: `${window.location.origin}${titlePath(itemType, itemId, itemName)}` }, "Link copied");

  const items: (MenuItem | null)[] =
    me && !settling
      ? [
          latest ? { key: "entry", icon: NotebookPen, label: `Your diary entry · ${dayLabel(latest.watchedOn)}`, run: () => details.open(latest) } : null,
          series && latest ? { key: "again", icon: Repeat, label: "Watched it all again", run: () => details.open(null, { again: true }) } : null,
          series && !latest ? { key: "log", icon: NotebookPen, label: "Log the whole series", run: () => details.open(null) } : null,
          !series && !seen ? { key: "seen", icon: Check, label: "Watched it, no date", run: () => void tap("watched") } : null,
          onPlace ? { key: "place", icon: MapPin, label: "Set where you are", run: onPlace } : null,
          onEpisodes ? { key: "episodes", icon: ListChecks, label: "Mark episodes", run: onEpisodes } : null,
          position ? { key: "react", icon: MessageCircle, label: `React to ${shortEp(position)}`, run: () => setReacting(true) } : null,
          ...(stages ?? []).map((st) => ({ key: st.key, icon: STAGE_ICONS[st.key], label: st.label, on: st.on, run: () => void tapStage(st.key) })),
          { key: "link", icon: Link2, label: "Share a link", run: shareLink },
        ]
      : [];

  return (
    // The target of the hero's skip link (TitleChrome): focusable by script
    // only, so the next Tab lands on the first action.
    <div id="title-actions" tabIndex={-1} className="flex scroll-mt-24 flex-wrap gap-2 focus:outline-none md:gap-2.5">
      <div className="w-full md:w-auto">{lead}</div>
      <div className="flex w-full gap-2 md:w-auto md:flex-wrap md:gap-2.5">
        {second}
        <button type="button" onClick={onPass} className={heroButton}>
          <Send className="size-4 shrink-0" aria-hidden />
          <span className="md:hidden">Pass</span>
          <span className="hidden md:inline">Pass to…</span>
        </button>
        {trailer}
        {me && <MoreMenu items={items.filter((i): i is MenuItem => !!i)} />}
      </div>
      {details.sheet}
      {sheet && <MarkSheet title={title} onClose={closeSheet} />}
      {position && (
        <ReactSheet open={reacting} onClose={() => setReacting(false)} episode={{ show_id: itemId, show_name: itemName, show_image: posterPath, s: position.s, e: position.e }} />
      )}
    </div>
  );
}

const STAGE_ICONS = { watching: Play, on_hold: Pause, dropped: Ban } as const;

/** What the green button says once it's marked, or the save it offers when it isn't. */
function standing(status: Status, seen: boolean, kind: "movie" | "tv", caughtUp: boolean): { label: string; icon: typeof Check; marked: boolean } {
  if (seen) return { label: kind === "tv" ? "Finished" : "Watched", icon: Check, marked: true };
  if (status === "on_hold") return { label: "On hold", icon: Pause, marked: true };
  if (status === "dropped") return { label: "Dropped", icon: Ban, marked: true };
  if (caughtUp) return { label: "Caught up", icon: Check, marked: true };
  if (status === "watching") return { label: "Watching", icon: Play, marked: true };
  if (status === "watchlist") return { label: "On Watch later", icon: Check, marked: true };
  return { label: "Watch later", icon: Plus, marked: false };
}

/** Two halves of one green pill, a hairline between them. */
function Split({ first, second }: { first: React.ReactNode; second: React.ReactNode }) {
  return (
    <div className="flex gap-px rounded-full bg-action-press">
      {first}
      {second}
    </div>
  );
}

/**
 * Passing a title on, one way: signed in, the pass sheet — your people, your
 * groups, or **Copy a link** for someone not on letsee (ds/PassSheet). Signed
 * out, the title's own address through the device's share sheet, or copied.
 *
 * The page calls it and hands `share` to the row's Pass to… and to the phone
 * bar's button, and renders `sheet` once.
 */
export function useTitleShare(title: PassTitle): { share: () => void; sheet: React.ReactNode } {
  const { user, status } = useAuth();
  const me = status === "ok" ? user?.id ?? null : null;
  const [open, setOpen] = useState(false);
  const share = () => {
    if (me) {
      setOpen(true);
      return;
    }
    // The canonical address, the one with the name in it — not whatever the
    // address bar holds (an old `/app/movie/550`, a `?cast=` that means
    // nothing to whoever opens it).
    const url = `${window.location.origin}${titlePath(title.itemType, title.itemId, title.itemName)}`;
    void offerLink({ title: title.itemName, url }, "Link copied");
  };
  return { share, sheet: me ? <PassSheet open={open} onClose={() => setOpen(false)} me={me} title={title} /> : null };
}

type MenuItem = { key: string; icon: typeof Check; label: string; run: () => void; /** One of a set, and whether it's the one. */ on?: boolean };

/** The menu's width, w-64. */
const MENU_WIDTH = 256;

function MoreMenu({ items }: { items: MenuItem[] }) {
  const [open, setOpen] = useState(false);
  /**
   * Which way the menu opens, decided when it opens: toward whichever side of
   * the button has room. The row wraps on a phone, so the button sits at the
   * left edge on one title and the right on another — a fixed side ran off one
   * edge or the other.
   */
  const [align, setAlign] = useState<"left" | "right">("left");
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => root.current && !root.current.contains(e.target as Node) && setOpen(false);
    const escape = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div ref={root} className="relative shrink-0">
      <button
        type="button"
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setAlign(r.left + MENU_WIDTH + 8 <= window.innerWidth ? "left" : "right");
          setOpen((v) => !v);
        }}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="More: your diary entry, on hold, dropped, sharing"
        className="flex size-11.5 items-center justify-center rounded-full bg-raised text-ink-0 ring-1 ring-inset ring-line-strong transition-colors hover:bg-hover md:bg-raised/60 md:ring-line-input"
      >
        <MoreHorizontal className="size-5" aria-hidden />
      </button>
      {open && (
        <div role="menu" className={`absolute top-full z-30 mt-2 w-64 rounded-card border border-line-strong bg-overlay p-1.5 shadow-lg ${align === "left" ? "left-0" : "right-0"}`}>
          {items.map(({ key, icon: Icon, label, run, on }) => (
            <button
              key={key}
              type="button"
              role={on === undefined ? "menuitem" : "menuitemradio"}
              aria-checked={on}
              onClick={() => {
                setOpen(false);
                run();
              }}
              className="flex min-h-11 w-full items-center gap-3 rounded-control px-3 py-2 text-left text-sm text-ink-200 hover:bg-hover hover:text-ink-0"
            >
              <Icon className="size-4 shrink-0" aria-hidden />
              <span className="min-w-0 flex-1">{label}</span>
              {on && <Check className="size-4 shrink-0 text-accent" aria-hidden />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
