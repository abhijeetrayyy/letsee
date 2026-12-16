"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import { Check, EyeOff, LoaderCircle } from "lucide-react";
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

/** First render shows this many rows of a season; the rest one tap away. */
const WINDOW = 8;
const STEP = 24;

/**
 * Episodes, with season tabs (Series board). This replaces the season page:
 * `/app/tv/[id]/season/[n]` redirects here with `?season=n`.
 *
 * Every row goes through the spoiler shield: what you've watched (or skipped
 * past) shows its still, title, synopsis and rating; the next one shows its
 * title and keeps its synopsis folded; anything further has no title, no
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

  // Open the list where you are: one row before the first you haven't seen,
  // the earlier ones folded into a line. Decided once per season, so ticking
  // a row doesn't slide the list out from under your finger.
  const [win, setWin] = useState<{ season: number; start: number; n: number } | null>(null);
  if (episodes.length > 0 && (marks.ready || !signedIn) && win?.season !== season) {
    const firstUnseen = signedIn ? episodes.findIndex((e) => !marks.isWatched(season, e.episode_number)) : -1;
    setWin({ season, start: firstUnseen > 1 ? firstUnseen - 1 : 0, n: WINDOW });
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

  return (
    <div className="grid gap-4">
      {ordered.length > 1 && (
        <div role="tablist" aria-label="Seasons" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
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
                className={`inline-flex h-11 min-w-11 shrink-0 items-center justify-center rounded-full px-3.5 text-sm font-medium transition-colors ${
                  on ? "bg-ink-0 text-page" : "text-ink-200 ring-1 ring-inset ring-line-input hover:bg-hover hover:text-ink-0"
                }`}
              >
                {s.season_number === 0 ? "Specials" : `S${s.season_number}`}
              </button>
            );
          })}
        </div>
      )}

      <p className="text-sm text-ink-400">
        {note}.{tail}
      </p>

      <div id="season-episodes" role="tabpanel" aria-label={summary?.name?.trim() || `Season ${season}`}>
        {isLoading ? (
          <div className="grid gap-3" aria-hidden>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-24 rounded-card bg-raised" />
            ))}
          </div>
        ) : error ? (
          <p className="py-4 text-sm text-ink-500">This season&apos;s episodes didn&apos;t load. Try again in a moment.</p>
        ) : episodes.length === 0 ? (
          <p className="py-4 text-sm text-ink-500">TMDB lists no episodes for this season yet.</p>
        ) : (
          <ol className="grid gap-3">
            {start > 0 && (
              <li>
                <button
                  type="button"
                  onClick={() => setWin({ season, start: 0, n: start + n })}
                  className="flex min-h-11 w-full items-center gap-2 rounded-card px-4 text-left text-sm text-ink-400 ring-1 ring-inset ring-line transition-colors hover:bg-hover hover:text-ink-0"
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

  return (
    <li className={`flex gap-3 rounded-card bg-raised p-3 sm:gap-4 ${isNext ? "ring-2 ring-ink-0" : "ring-1 ring-inset ring-line"}`}>
      <div className="relative hidden aspect-video w-32 shrink-0 overflow-hidden rounded-media bg-raised-2 sm:block md:w-40">
        {open && ep.still_path ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={`https://image.tmdb.org/t/p/w300${ep.still_path}`} alt="" loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <span className="flex h-full w-full items-center justify-center gap-1.5 text-xs text-ink-500">
            {level === "hidden" ? (
              <>
                <EyeOff className="size-3.5" aria-hidden /> Hidden for now
              </>
            ) : (
              <span className="font-mono tabular-nums">{code}</span>
            )}
          </span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xs uppercase tracking-wide text-ink-500">
          <span className="tabular-nums">{code}</span>
          {isNext && <span className="rounded-full bg-ink-0 px-2 py-0.5 text-page">Up next</span>}
          {watched && (
            <span className="inline-flex items-center gap-1 normal-case tracking-normal text-ink-300">
              <Check className="size-3" aria-hidden />
              {seenOn ? `Watched ${seenOn}` : "Watched"}
            </span>
          )}
        </div>
        <Link
          href={episodePath(showId, season, ep.episode_number, showName)}
          className={`mt-1 block text-base hover:underline hover:decoration-line-input hover:underline-offset-4 ${title ? "font-medium text-ink-0" : "italic text-ink-500"}`}
        >
          {title ?? "Title hidden until you get there"}
        </Link>
        <p className="mt-0.5 font-mono text-xs tabular-nums text-ink-500">
          {date ? <time dateTime={toIso(date)}>{meta}</time> : meta}
        </p>
        {open && ep.overview?.trim() && <p className="mt-1.5 line-clamp-2 text-sm text-ink-400">{ep.overview}</p>}
        {isNext && shield && ep.overview?.trim() && <p className="mt-1.5 text-sm italic text-ink-500">Synopsis hidden until you press play.</p>}
        {people.length > 0 && (
          <span className="mt-2 flex items-center gap-2 text-xs text-ink-500">
            <Faces people={people} size={20} />
            <span>{`${people.map((p) => p.username).join(", ")} watched it`}</span>
          </span>
        )}
      </div>
      <div className="flex shrink-0 flex-col items-end justify-between gap-2">
        {rating ? <span className="font-mono text-sm tabular-nums text-ink-300">{rating}</span> : <span />}
        {notOut ? (
          <span className="font-mono text-xs uppercase tracking-wide text-ink-500">Not out yet</span>
        ) : signedIn ? (
          <button
            type="button"
            onClick={onToggle}
            disabled={busy}
            aria-pressed={watched}
            aria-label={`${code}${title ? `, ${title}` : ""}: ${watched ? "watched" : "mark watched"}`}
            className={`flex size-11 items-center justify-center rounded-full transition-colors disabled:opacity-60 ${
              watched ? "bg-action text-on-action hover:bg-action-hover" : "text-ink-500 ring-1 ring-inset ring-line-input hover:bg-hover hover:text-ink-0"
            }`}
          >
            {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}
          </button>
        ) : null}
      </div>
    </li>
  );
}
