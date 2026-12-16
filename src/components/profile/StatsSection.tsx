"use client";

import { Fragment, useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "@components/ui/AppLink";
import { Panel, SegmentedControl, StatTile, deltaText } from "./stats/Chrome";
import RatingHistogram from "./stats/RatingHistogram";
import CountBars, { type CountBar } from "./stats/CountBars";
import GenreTable from "./stats/GenreTable";
import DriftChart from "./stats/DriftChart";
import TitleDrawer from "./stats/TitleDrawer";
import { NEUTRAL, SERIES } from "./stats/palette";
import { formatStars } from "@/utils/ratingScale";
import type {
  ComparedTitle,
  MediaFilter,
  TasteStats,
  TitleQuery,
} from "./stats/types";

type OverviewStats = {
  watchedCount: number;
  favoriteCount: number;
  watchlistCount: number;
  watchingCount: number;
  watchedThisYear: number;
  movieCount: number;
  tvCount: number;
  episodesCount: number;
};

/**
 * The profile's Stats section.
 *
 * ── One request, not three ─────────────────────────────────────────────────
 * This used to call /stats/ratings and /stats/years (and take genres as a prop
 * the page had computed from its own full-library read). Each of those routes
 * selected every matching row and counted them in JavaScript, which was slow
 * and — past PostgREST's default 1000-row ceiling — silently wrong.
 * `profile_taste_stats` (089) does the arithmetic in Postgres and answers in
 * one call with about sixty rows of JSON regardless of library size.
 *
 * Still fetched from the client rather than the server: DeferredSection only
 * mounts this when it is about to scroll into view, so a visitor who never
 * reaches the bottom of a profile never pays for any of it.
 */
export default function StatsSection({
  userId,
  isOwner = false,
  stats,
  initialData = null,
}: {
  userId: string;
  isOwner?: boolean;
  stats?: OverviewStats;
  initialData?: TasteStats | null;
}) {
  const [data, setData] = useState<TasteStats | null>(initialData);
  const [loading, setLoading] = useState(!initialData);
  const [error, setError] = useState(false);
  const [mediaFilter, setMediaFilter] = useState<MediaFilter>("all");
  const [drill, setDrill] = useState<TitleQuery | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const response = await fetch(
        `/api/profile/stats?userId=${encodeURIComponent(userId)}`,
      );
      if (!response.ok) {
        setError(true);
        return;
      }
      const payload = await response.json();
      setData(payload.data as TasteStats);
    } catch (err) {
      console.error(err);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    // The App Router can reuse this client component when moving directly
    // between two profile URLs. Keep the state in step with the new server
    // payload instead of showing the previous person's stats.
    if (initialData) {
      setData(initialData);
      setLoading(false);
      setError(false);
      return;
    }
    fetchData();
  }, [fetchData, initialData]);

  if (loading) return <StatsSkeleton />;

  if (error || !data) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-card border border-line-strong bg-raised p-5">
        <p className="text-sm text-ink-400">The numbers didn&rsquo;t load.</p>
        <button type="button" onClick={fetchData} className="btn-secondary min-h-11">
          Try again
        </button>
      </div>
    );
  }

  const { coverage, you, crowd, comparison, genres, decades, drift, activity } = data;
  const showYou = data.show_scores && you != null;
  const hasAnything =
    coverage.watched_total > 0 || (you?.count ?? 0) > 0 || genres.length > 0;

  if (!hasAnything) {
    return isOwner ? (
      // Empty, yours: what fills it, and the first step (as the watched grid offers).
      <div className="grid gap-4 rounded-card border border-line-strong bg-raised p-5 sm:p-6">
        <p className="text-base text-ink-300">
          Nothing to count yet. Log what you&rsquo;ve watched and give it stars, and this fills in: your ratings beside everyone else&rsquo;s, the genres you go back to, the years you watched most.
        </p>
        <div className="flex flex-wrap gap-2">
          <Link href="/app/search" className="btn-primary min-h-11">
            Find something you&rsquo;ve seen
          </Link>
          <Link href="/app/import" className="btn-secondary min-h-11">
            Bring your history in
          </Link>
        </div>
      </div>
    ) : (
      <p className="text-sm text-ink-500">Nothing to count here yet.</p>
    );
  }

  const mediaOptions: { value: MediaFilter; label: string }[] = [
    { value: "all", label: "All" },
    { value: "movie", label: "Films" },
    { value: "tv", label: "Series" },
  ];

  const decadeBars: CountBar[] = decades.map((decade) => ({
    key: decade.decade,
    label: `${String(decade.decade).slice(2)}s`,
    count: decade.count,
    detail: [
      decade.your_avg != null && showYou ? `You: ${decade.your_avg.toFixed(1)}` : null,
      decade.crowd_avg != null ? `TMDB: ${decade.crowd_avg.toFixed(1)}` : null,
    ].filter((line): line is string => Boolean(line)),
  }));

  const activityBars: CountBar[] = activity.map((year) => ({
    key: year.year,
    label: String(year.year),
    count: year.count,
    detail: [`${year.movie} film${year.movie === 1 ? "" : "s"}`, `${year.tv} series`],
  }));

  return (
    <div className="space-y-6">
      {stats && <Totals stats={stats} />}

      {/* Say it out loud rather than drawing a chart over a half-filled cache.
          Only the owner sees this — a visitor cannot act on it, and neither
          really can the owner: no promise about *when* the rest arrive,
          because the backfill is run by hand rather than on a schedule. */}
      {isOwner && (coverage.crowd_pending > 0 || coverage.crowd_unrated > 0) && (
        <p className="text-sm text-ink-500">
          TMDB scores are in for {coverage.crowd_known} of your{" "}
          {coverage.watched_total} watched titles, and the charts below count
          only those.
          {coverage.crowd_pending > 0 && (
            <> {coverage.crowd_pending} still to fetch ({coverage.crowd_pct}% done).</>
          )}
          {coverage.crowd_unrated > 0 && (
            <>
              {" "}
              {coverage.crowd_unrated} {coverage.crowd_unrated === 1 ? "has" : "have"}{" "}
              no TMDB score at all — too few votes, or a title TMDB doesn&rsquo;t
              carry.
            </>
          )}
        </p>
      )}

      <Panel
        title="Ratings: yours and everyone else's"
        subtitle="How many titles sit at each score — what you gave them, next to what TMDB's voters gave the same films."
        action={
          <SegmentedControl
            value={mediaFilter}
            options={mediaOptions}
            onChange={setMediaFilter}
            ariaLabel="Which titles to count"
          />
        }
      >
        <RatingHistogram
          you={you?.histogram ?? []}
          crowd={crowd.histogram}
          filter={mediaFilter}
          showYou={showYou}
          onSelect={(source, score) =>
            setDrill({
              source,
              bucket: score,
              type: mediaFilter === "all" ? null : mediaFilter,
              label:
                `${source === "you" ? "You rated" : "TMDB rates"} these ${score}/10` +
                (mediaFilter === "all" ? "" : mediaFilter === "movie" ? " · Films" : " · Series"),
            })
          }
        />
      </Panel>

      {showYou && comparison && comparison.count > 0 && (
        <Panel
          title="You against the crowd"
          subtitle={`Over the ${comparison.count} title${comparison.count === 1 ? "" : "s"} that carry both your score and TMDB's.`}
        >
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <StatTile
              label="Your average"
              value={comparison.avg_you?.toFixed(2) ?? "—"}
              hint={you?.average != null ? `${formatStars(Math.round(you.average))}★` : undefined}
              strong
            />
            <StatTile
              label="TMDB average"
              value={comparison.avg_crowd?.toFixed(2) ?? "—"}
            />
            <StatTile
              label="The gap"
              value={
                comparison.avg_delta == null
                  ? "—"
                  : `${comparison.avg_delta > 0 ? "+" : ""}${comparison.avg_delta.toFixed(2)}`
              }
              hint={
                comparison.avg_delta == null
                  ? undefined
                  : Math.abs(comparison.avg_delta) < 0.25
                    ? "You're in step"
                    : comparison.avg_delta > 0
                      ? "You rate higher"
                      : "You rate lower"
              }
              strong={comparison.avg_delta != null && comparison.avg_delta > 0}
            />
          </div>

          <AgreementBar comparison={comparison} />

          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            <TitleDeltaList
              heading="You loved these more than anyone"
              titles={comparison.champions}
              emptyLabel="Nothing you rate above the crowd yet."
            />
            <TitleDeltaList
              heading="Everyone else loved these more"
              titles={comparison.disappointments}
              emptyLabel="Nothing you rate below the crowd yet."
            />
          </div>
        </Panel>
      )}

      <Panel
        title="Genres"
        subtitle="What you actually watch — and where your scores part company with everyone else's."
      >
        <GenreTable
          genres={genres}
          showYou={showYou}
          onSelect={(genre) =>
            setDrill({ source: "you", genre, label: `Everything you've watched in ${genre}` })
          }
        />
      </Panel>

      {decadeBars.length > 0 && (
        <Panel
          title="When it came out"
          subtitle="Your library by the decade each title was released."
        >
          <CountBars
            bars={decadeBars}
            onSelect={(bar) =>
              setDrill({
                source: "you",
                decade: Number(bar.key),
                label: `Watched from the ${bar.label}`,
              })
            }
          />
        </Panel>
      )}

      {showYou && drift.length >= 2 && (
        <Panel
          title="Have you got harsher?"
          subtitle="Your average score by the year you gave it, against TMDB's average for those same titles."
        >
          <DriftChart points={drift} showYou={showYou} />
        </Panel>
      )}

      {activityBars.length > 0 && (
        <Panel title="What you watched, by year">
          <CountBars bars={activityBars} emptyLabel="No dated watches yet." />
        </Panel>
      )}

      {drill && (
        <TitleDrawer userId={userId} query={drill} onClose={() => setDrill(null)} />
      )}
    </div>
  );
}

/**
 * Three parts of one whole, so one stacked bar rather than three numbers or a
 * pie. The 2px gaps keep the segments from reading as a single block.
 */
function AgreementBar({
  comparison,
}: {
  comparison: NonNullable<TasteStats["comparison"]>;
}) {
  const total = Math.max(1, comparison.count);
  const segments = [
    { key: "kinder", label: "You rated higher", value: comparison.kinder, color: SERIES.you },
    { key: "agrees", label: "Within a point", value: comparison.agrees, color: NEUTRAL.mark },
    { key: "harsher", label: "You rated lower", value: comparison.harsher, color: SERIES.crowd },
  ];

  return (
    <div className="mt-5">
      <div className="flex h-3 gap-0.5 overflow-hidden rounded-full">
        {segments.map((segment) => (
          <div
            key={segment.key}
            className="h-full rounded-xs transition-all duration-500"
            style={{
              width: `${(segment.value / total) * 100}%`,
              backgroundColor: segment.color,
              minWidth: segment.value > 0 ? "3px" : 0,
            }}
            title={`${segment.label}: ${segment.value}`}
          />
        ))}
      </div>
      <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-ink-400">
        {segments.map((segment) => (
          <span key={segment.key} className="inline-flex items-center gap-2">
            <span
              className="size-2.5 rounded-xs"
              style={{ backgroundColor: segment.color }}
              aria-hidden
            />
            {segment.label}
            <span className="font-mono tabular-nums text-ink-0">
              {segment.value}
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}

function TitleDeltaList({
  heading,
  titles,
  emptyLabel,
}: {
  heading: string;
  titles: ComparedTitle[];
  emptyLabel: string;
}) {
  return (
    <div>
      <h4 className="mb-2.5 text-sm font-medium text-ink-0">{heading}</h4>
      {titles.length === 0 ? (
        <p className="text-sm text-ink-500">{emptyLabel}</p>
      ) : (
        <ul className="space-y-1.5">
          {titles.slice(0, 5).map((title) => (
            <li
              key={`${title.item_type}:${title.item_id}`}
              className="flex items-center gap-3 text-sm"
            >
              <span className="min-w-0 flex-1 truncate text-ink-300">
                {title.title ?? "Untitled"}
              </span>
              <span className="shrink-0 font-mono text-xs tabular-nums text-ink-500">
                <span className="text-ink-0">{title.you}</span>
                {" · "}
                <span>{title.crowd.toFixed(1)}</span>
              </span>
              <span className={`w-11 shrink-0 text-right font-mono text-xs tabular-nums ${deltaText(title.delta)}`}>
                {title.delta > 0 ? "+" : ""}
                {title.delta.toFixed(1)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** A small mono figure inside the sentence it belongs to. */
function N({ n }: { n: number }) {
  return <span className="font-mono tabular-nums text-ink-0">{n.toLocaleString("en-GB")}</span>;
}

/** "a", "a and b", "a, b and c" — over nodes, so each figure keeps its own style. */
function andList(parts: ReactNode[]): ReactNode {
  return parts.map((part, i) => (
    <Fragment key={i}>
      {i > 0 && (i === parts.length - 1 ? " and " : ", ")}
      {part}
    </Fragment>
  ));
}

/**
 * The totals, said rather than tiled (PHILOSOPHY.md: no counts as identity).
 * Eight big numbers in a grid read as a scoreboard; the same eight inside
 * three plain sentences read as a record. Anything at zero is left out, and
 * films and series stay apart: a series is not one more film.
 */
function Totals({ stats }: { stats: OverviewStats }) {
  const titles = [
    stats.movieCount > 0 && <Fragment key="f"><N n={stats.movieCount} /> {stats.movieCount === 1 ? "film" : "films"}</Fragment>,
    stats.tvCount > 0 && <Fragment key="s"><N n={stats.tvCount} /> series</Fragment>,
  ].filter(Boolean) as ReactNode[];
  const kept = [
    stats.favoriteCount > 0 && <Fragment key="h"><N n={stats.favoriteCount} /> {stats.favoriteCount === 1 ? "favourite" : "favourites"}</Fragment>,
    stats.watchlistCount > 0 && <Fragment key="l"><N n={stats.watchlistCount} /> on Watch later</Fragment>,
    stats.watchingCount > 0 && <Fragment key="w"><N n={stats.watchingCount} /> watching now</Fragment>,
  ].filter(Boolean) as ReactNode[];
  const watched = titles.length ? andList(titles) : stats.watchedCount > 0 ? <N n={stats.watchedCount} /> : null;

  if (!watched && !stats.episodesCount && !kept.length) return null;

  return (
    <p className="max-w-prose text-base leading-relaxed text-ink-400">
      {watched && (
        <>
          {watched} watched
          {stats.watchedThisYear > 0 && (
            <>
              , <N n={stats.watchedThisYear} /> of them this year
            </>
          )}
          .{" "}
        </>
      )}
      {stats.episodesCount > 0 && (
        <>
          <N n={stats.episodesCount} /> {stats.episodesCount === 1 ? "episode" : "episodes"} logged.{" "}
        </>
      )}
      {kept.length > 0 && <>{andList(kept)}.</>}
    </p>
  );
}

/** The section's own shape while it's on its way: the sentence, then two chart panels. */
function StatsSkeleton() {
  const heights = ["h-1/4", "h-2/5", "h-3/5", "h-4/5", "h-full", "h-3/4", "h-1/2", "h-1/3", "h-1/5", "h-1/6"];
  return (
    <div role="status" aria-busy="true" aria-label="Loading the numbers" className="space-y-6">
      <div aria-hidden className="space-y-2">
        <div className="h-4 w-full max-w-80 rounded-full bg-hover" />
        <div className="h-4 w-2/3 max-w-60 rounded-full bg-hover" />
      </div>
      {[0, 1].map((panel) => (
        <div key={panel} aria-hidden className="rounded-card border border-line-strong bg-raised p-5 sm:p-6">
          <div className="h-4 w-48 rounded-full bg-hover" />
          <div className="mt-2 h-3 w-64 max-w-full rounded-full bg-hover" />
          <div className="mt-6 flex h-40 items-end gap-1.5 sm:gap-2">
            {heights.map((h, i) => (
              <div key={i} className={`${panel ? heights[(i + 4) % heights.length] : h} flex-1 rounded-t-xs bg-hover`} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
