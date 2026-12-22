"use client";

import { useMemo, useState, type ReactNode } from "react";
import useSWR from "swr";
import { Check, Circle, LoaderCircle } from "lucide-react";
import Link from "@components/ui/AppLink";
import Faces from "@components/ds/Faces";
import { swrFetcher } from "@/utils/swrFetcher";
import { formatLongDate, parseTmdbDate, toIso } from "@/utils/person/dates";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { useToday } from "@/hooks/useToday";
import { fetchRoomList, type RoomPerson } from "@/lib/db/rooms";
import { peopleOnEpisodes } from "@/lib/db/episodes";
import { epKey, isOut, type Ep, type SeasonInfo } from "@/lib/logging/episodes";
import { useEpisodeMarks } from "@components/tv/useEpisodeMarks";
import { episodePath } from "@/utils/urls";
import { formatMinutes } from "@/utils/title/seasonMap";
import type { SpoilerLevel } from "@/utils/title/spoilers";

export type SeasonEpisode = {
  id: number;
  episode_number: number;
  name?: string | null;
  air_date?: string | null;
  overview?: string | null;
  runtime?: number | null;
  episode_type?: string | null;
  still_path?: string | null;
  vote_average?: number | null;
  vote_count?: number | null;
};

type SeasonSummary = { season_number: number; name?: string | null; episode_count?: number | null; air_date?: string | null };

/** Rows already watched that stay in sight above the first one you haven't, and how many more it takes to fold the rest. */
const BEFORE = 3;
/** First render shows this many rows of a season; the rest one tap away. */
const WINDOW = 8;
const STEP = 24;

/**
 * Episodes, with season tabs (Series board). This replaces the season page:
 * `/app/tv/[id]/season/[n]` redirects here with `?season=n`. The page hands in
 * its heading, so the seasons sit on the heading's own line.
 *
 * Every row goes through the spoiler shield: what you've watched (or skipped
 * past) shows its still, title, synopsis and rating; the next one shows its
 * still and title and keeps its synopsis folded; anything further has no title, no
 * still, no synopsis and no rating in the DOM at all. Marking goes through
 * `useEpisodeMarks`, as everywhere: one tap, Undo, and "Mark E01–E04 too?" when
 * you tick past a gap.
 */
export default function SeriesEpisodes({
  showId,
  showName,
  seasons,
  lastAired,
  season,
  onSeason,
  levelOf,
  watchedAt,
  shield,
  signedIn,
  heading,
}: {
  showId: string;
  showName: string;
  seasons: SeasonSummary[];
  lastAired: Ep | null;
  season: number;
  onSeason: (s: number) => void;
  levelOf: (s: number, e: number) => SpoilerLevel;
  watchedAt: (s: number, e: number) => string | null;
  shield: boolean;
  signedIn: boolean;
  /** The section's heading: the season tabs go on its line (Series board). */
  heading?: ReactNode;
}) {
  const infos: SeasonInfo[] = useMemo(() => seasons.map((s) => ({ season_number: s.season_number, episode_count: s.episode_count ?? 0 })), [seasons]);
  const marks = useEpisodeMarks(showId, { seasons: infos, lastAired, enabled: signedIn });
  const today = useToday();
  const { user } = useAuth();
  const me = user?.id ?? null;
  const { data: rooms } = useSWR(me ? ["rooms", me] : null, () => fetchRoomList(me!), { revalidateOnFocus: false });
  const yourPeople = useMemo<RoomPerson[]>(() => (rooms?.people ?? []).slice(0, 24).map((p) => p.person), [rooms]);
  const { data: theirs } = useSWR(yourPeople.length ? ["episode-people", showId, "all", yourPeople.map((p) => p.id).join(",")] : null, () => peopleOnEpisodes(yourPeople, showId), {
    revalidateOnFocus: false,
  });

  const { data, isLoading, error } = useSWR<{ episodes?: SeasonEpisode[] }>(`/api/tv-season-episodes?showId=${encodeURIComponent(showId)}&season=${season}`, swrFetcher, {
    revalidateOnFocus: false,
  });
  const episodes = useMemo(() => data?.episodes ?? [], [data]);

  // Open the list where you are: the last few you've seen, then the first you
  // haven't; a longer run behind them folds into a line. Decided once per
  // season, so ticking a row doesn't slide the list out from under your finger.
  const [win, setWin] = useState<{ season: number; start: number; n: number } | null>(null);
  if (episodes.length > 0 && (marks.ready || !signedIn) && win?.season !== season) {
    const firstUnseen = signedIn ? episodes.findIndex((e) => !marks.isWatched(season, e.episode_number)) : -1;
    setWin({ season, start: firstUnseen > BEFORE * 2 ? firstUnseen - BEFORE : 0, n: WINDOW });
  }
  const start = win?.season === season ? win.start : 0;
  const n = win?.season === season ? win.n : WINDOW;
  const shown = episodes.slice(start, start + n);
  const remaining = episodes.length - start - shown.length;

  const summary = seasons.find((s) => s.season_number === season);
  const year = parseTmdbDate(summary?.air_date)?.y ?? null;
  const totalMin = episodes.reduce((m, e) => m + (e.runtime ?? 0), 0);
  const leftMin = signedIn ? episodes.filter((e) => !marks.isWatched(season, e.episode_number)).reduce((m, e) => m + (e.runtime ?? 0), 0) : 0;
  const started = signedIn && episodes.some((e) => marks.isWatched(season, e.episode_number));
  const anyHidden = shield && episodes.some((e) => levelOf(season, e.episode_number) === "hidden");
  const count = episodes.length || summary?.episode_count || 0;
  const note = [
    summary?.name?.trim() || `Season ${season}`,
    year,
    `${count} episode${count === 1 ? "" : "s"}`,
    totalMin > 0 ? formatMinutes(totalMin) : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const tail = started && leftMin > 0 ? ` You have ${formatMinutes(leftMin)} left in it.` : anyHidden ? " Titles and pictures stay hidden until you get there." : "";

  const ordered = seasons.filter((s) => (s.episode_count ?? 0) > 0);

  const tabs = ordered.length > 1 && (
    <div role="tablist" aria-label="Seasons" className="no-scrollbar -mx-gutter flex min-w-0 gap-2 overflow-x-auto px-gutter sm:mx-0 sm:flex-wrap sm:gap-1.5 sm:overflow-visible sm:px-0">
      {ordered.map((s) => {
        const on = s.season_number === season;
        return (
          <button
            key={s.season_number}
            type="button"
            role="tab"
            aria-selected={on}
            aria-controls="season-episodes"
            onClick={() => onSeason(s.season_number)}
            className={`inline-flex h-11 min-w-12 shrink-0 items-center justify-center rounded-full px-3.5 text-sm font-medium transition-colors sm:h-10 sm:min-w-11 ${
              on ? "bg-inverse text-ink-900" : "bg-raised text-ink-0 ring-1 ring-inset ring-line-strong hover:bg-hover"
            }`}
          >
            {s.season_number === 0 ? "Specials" : `S${s.season_number}`}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="grid gap-3 sm:gap-4">
      {heading ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div className="shrink-0">{heading}</div>
          {tabs}
        </div>
      ) : (
        tabs
      )}

      <p className="text-sm text-ink-400">
        {note}.{tail}
      </p>

      <div id="season-episodes" role="tabpanel" aria-label={summary?.name?.trim() || `Season ${season}`}>
        {isLoading ? (
          <div className="grid gap-2 sm:gap-2.5" aria-hidden>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-19 rounded-card bg-raised sm:h-31" />
            ))}
          </div>
        ) : error ? (
          <p className="py-4 text-sm text-ink-500">This season&apos;s episodes didn&apos;t load. Try again in a moment.</p>
        ) : episodes.length === 0 ? (
          <p className="py-4 text-sm text-ink-500">TMDB lists no episodes for this season yet.</p>
        ) : (
          <ol className="grid gap-2 sm:gap-2.5">
            {start > 0 && (
              <li>
                <button
                  type="button"
                  onClick={() => setWin({ season, start: 0, n: start + n })}
                  className="flex min-h-11 w-full items-center gap-2 rounded-card bg-raised px-3 text-left text-sm text-ink-400 ring-1 ring-inset ring-line transition-colors hover:bg-hover hover:text-ink-0"
                >
                  <span className="font-mono text-xs tabular-nums text-ink-500">
                    E{episodes[0].episode_number}
                    {start > 1 ? `–E${episodes[start - 1].episode_number}` : ""}
                  </span>
                  {signedIn ? "Watched" : "Earlier"} · show
                </button>
              </li>
            )}
            {shown.map((ep) => (
              <Row
                key={ep.id}
                showId={showId}
                showName={showName}
                season={season}
                ep={ep}
                level={levelOf(season, ep.episode_number)}
                shield={shield}
                watched={signedIn && marks.isWatched(season, ep.episode_number)}
                watchedAt={watchedAt(season, ep.episode_number)}
                busy={epKey(season, ep.episode_number) in marks.pending}
                signedIn={signedIn}
                notOut={today ? !isOut({ s: season, e: ep.episode_number }, ep.air_date, lastAired, today) : false}
                people={(theirs?.get(epKey(season, ep.episode_number)) ?? []).map((p) => ({ username: p.username, avatarUrl: p.avatarUrl }))}
                onToggle={() => void marks.toggle({ s: season, e: ep.episode_number })}
              />
            ))}
          </ol>
        )}
        {remaining > 0 && (
          <button
            type="button"
            onClick={() => setWin({ season, start, n: n + STEP })}
            className="btn-secondary mt-4"
          >
            Show {Math.min(remaining, STEP)} more
          </button>
        )}
      </div>
    </div>
  );
}

const shortDate = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
};

function Row({
  showId,
  showName,
  season,
  ep,
  level,
  shield,
  watched,
  watchedAt,
  busy,
  signedIn,
  notOut,
  people,
  onToggle,
}: {
  showId: string;
  showName: string;
  season: number;
  ep: SeasonEpisode;
  level: SpoilerLevel;
  shield: boolean;
  watched: boolean;
  watchedAt: string | null;
  busy: boolean;
  signedIn: boolean;
  notOut: boolean;
  people: { username: string; avatarUrl: string | null }[];
  onToggle: () => void;
}) {
  const code = `S${season} E${ep.episode_number}`;
  const date = parseTmdbDate(ep.air_date);
  const open = level === "open";
  const isNext = level === "next";
  const title = level === "hidden" ? null : ep.name?.trim() || `Episode ${ep.episode_number}`;
  const finale = ep.episode_type === "finale";
  const meta = [date ? formatLongDate(date) : "Date to come", ep.runtime ? `${ep.runtime}m` : null, finale ? "season finale" : null].filter(Boolean).join(" · ");
  const rating = open && (ep.vote_count ?? 0) >= 3 && ep.vote_average ? ep.vote_average.toFixed(1) : null;
  const seenOn = watched && watchedAt ? shortDate(watchedAt) : null;

  const hidden = level === "hidden";
  const mark = `${code}${title ? `, ${title}` : ""}`;

  return (
    <li className={`flex items-center gap-3 rounded-control bg-raised p-2 sm:items-start sm:gap-4 sm:rounded-card sm:p-3 ${isNext ? "ring-2 ring-inset ring-ink-0" : "ring-1 ring-inset ring-line"}`}>
      {/* The still is shown on a screen, so its ground is dark in either
          palette. Past your place no picture is asked for at all. */}
      <div data-theme="dark" className="relative aspect-video w-26 shrink-0 overflow-hidden rounded-media bg-raised sm:w-44">
        {!hidden && ep.still_path ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={`https://image.tmdb.org/t/p/w300${ep.still_path}`} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
        ) : (
          <span className={`grid size-full place-items-center px-1 text-center text-xs ${hidden ? "bg-linear-to-b from-hover to-raised font-medium text-ink-0" : "font-mono tabular-nums text-ink-500"}`}>
            {hidden ? "Hidden for now" : code}
          </span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
          <span className="hidden font-mono tabular-nums text-ink-500 sm:inline">{code}</span>
          {isNext && <span className="hidden rounded-sm bg-action px-1.5 py-1 font-bold uppercase leading-none tracking-wide text-on-action sm:inline-block">Up next</span>}
          {watched && (
            <span className="hidden items-center gap-1 font-medium text-accent sm:inline-flex">
              <Check className="size-3.5" aria-hidden />
              {seenOn ? `Watched ${seenOn}` : "Watched"}
            </span>
          )}
          {/* A phone says it in one line (SeriesPhone board). */}
          <span className={`sm:hidden ${watched ? "font-medium text-accent" : isNext ? "font-semibold text-ink-0" : "text-ink-500"}`}>
            {[`E${ep.episode_number}`, watched ? (seenOn ? `Watched ${seenOn}` : "Watched") : isNext ? "Up next" : null, !watched && ep.runtime ? `${ep.runtime}m` : null, !watched && finale ? "season finale" : null]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </p>
        <Link
          href={episodePath(showId, season, ep.episode_number, showName)}
          className={`mt-0.5 block text-sm leading-snug hover:underline hover:decoration-line-input hover:underline-offset-4 sm:mt-1 sm:text-lg ${title ? "font-semibold text-ink-0" : "italic text-ink-500 sm:font-medium"}`}
        >
          {title ?? "Title hidden until you get there"}
        </Link>
        <p className="mt-0.5 hidden text-sm text-ink-500 sm:block">{date ? <time dateTime={toIso(date)}>{meta}</time> : meta}</p>
        {open && ep.overview?.trim() && <p className="mt-1.5 hidden text-sm text-ink-400 sm:line-clamp-2">{ep.overview}</p>}
        {isNext && shield && ep.overview?.trim() && <p className="mt-1.5 hidden text-sm text-ink-400 sm:block">Synopsis hidden until you press play.</p>}
        {people.length > 0 && (
          <span className="mt-1 flex items-center gap-2 text-xs text-ink-500 sm:mt-2">
            <Faces people={people} size={20} />
            <span className="truncate">{`${people.map((p) => p.username).join(", ")} watched it`}</span>
          </span>
        )}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1 sm:gap-2">
        {rating && <span className="hidden font-mono text-sm tabular-nums text-ink-0 sm:block">{rating}</span>}
        {notOut ? (
          <span className="text-xs text-ink-500">Not out yet</span>
        ) : !signedIn ? null : isNext ? (
          <button
            type="button"
            onClick={onToggle}
            disabled={busy}
            aria-label={`${mark}: mark watched`}
            className="inline-flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-full bg-inverse px-3 text-sm font-semibold text-ink-900 transition-colors hover:bg-inverse-2 disabled:opacity-60 sm:h-10 sm:px-3.5"
          >
            {busy ? <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden /> : <Check className="size-4 sm:hidden" aria-hidden />}
            <span className="hidden sm:inline">Mark watched</span>
          </button>
        ) : (
          // Quiet on every other row: one dark button says what's next, and
          // these are for catching up or taking a mark back.
          <button
            type="button"
            onClick={onToggle}
            disabled={busy}
            aria-pressed={watched}
            aria-label={`${mark}: ${watched ? "watched" : "mark watched"}`}
            title={watched ? "Watched. Press to take it back" : "Mark watched"}
            className={`-mr-1 grid size-11 place-items-center rounded-full transition-colors hover:bg-hover sm:-mr-3 disabled:opacity-60 ${watched ? "text-accent" : "text-ink-500 hover:text-ink-0"}`}
          >
            {busy ? (
              <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />
            ) : watched ? (
              <Check className="size-4.5" aria-hidden />
            ) : (
              <Circle className="size-4.5" aria-hidden />
            )}
          </button>
        )}
      </div>
    </li>
  );
}
