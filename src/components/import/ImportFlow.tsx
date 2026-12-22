"use client";

import { useAuth } from "@/app/contextAPI/AuthProvider";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "@components/ui/AppLink";
import { Check, ChevronDown, LoaderCircle, RotateCw, SkipForward, Upload, X } from "lucide-react";
import { getPosterUrl } from "@/utils/imageUrl";

type Summary = {
  watched: number;
  watchlist: number;
  ratings: number;
  reviews: number;
  favorites: number;
  episodes?: number;
  rewatches?: number;
};

type Suggestion = { tmdbId: string; tmdbType?: "movie" | "tv"; title: string; year: number | null; posterPath: string | null };

type Source = "letterboxd" | "trakt" | "simkl" | "tvtime" | "imdb" | "netflix";

/**
 * Where an export comes from, and how to get it. The copy is the instructions
 * — every service hides its export somewhere different, and the one thing
 * that turns an empty account into a full journal must not hide too.
 */
const SOURCES: { id: Source; name: string; title: string; badge: string; short: string; accept: string; how: string; brings: string }[] = [
  {
    id: "letterboxd",
    name: "Letterboxd",
    title: "Letterboxd export",
    badge: "ZIP",
    short: "Diary, ratings, rewatches and your watchlist",
    accept: ".zip,.csv",
    how: "Settings → Data → Export your data. Upload the ZIP as-is.",
    brings: "Watched, ratings, watchlist, likes, reviews as private notes, and every diary entry — rewatches included.",
  },
  {
    id: "tvtime",
    name: "TV Time",
    title: "TV Time export",
    badge: "TV",
    short: "TV Time closed on 15 July 2026. Bring the file you saved.",
    accept: ".zip,.csv",
    how: "The data export TV Time emailed you before it closed. Upload the ZIP or the CSVs inside it.",
    brings: "Every episode you ticked, dated. Series are matched by their TheTVDB id.",
  },
  {
    id: "imdb",
    name: "IMDb",
    title: "IMDb ratings",
    badge: "CSV",
    short: "The ratings file from your IMDb account, or your watchlist",
    accept: ".csv",
    how: "Your Ratings → Export, or Your Watchlist → Export. Upload the CSV.",
    brings: "Ratings (as watched) or a watchlist, matched exactly by IMDb id.",
  },
  {
    id: "trakt",
    name: "Trakt",
    title: "Trakt export",
    badge: "ZIP",
    short: "Films, series and every episode you marked",
    accept: ".zip,.json",
    how: "Settings → Data → Export now. Upload the ZIP, or any of its JSON files.",
    brings: "Films and series with exact ids, every episode you marked, ratings and your watchlist.",
  },
  {
    id: "simkl",
    name: "Simkl",
    title: "Simkl export",
    badge: "JSON",
    short: "Series, films and anime, with episode dates",
    accept: ".zip,.json",
    how: "Settings → Export → JSON. Upload the file.",
    brings: "Series, films and anime with ids, statuses, ratings and episode dates.",
  },
  {
    id: "netflix",
    name: "Netflix",
    title: "Netflix viewing activity",
    badge: "CSV",
    short: "Everything you watched there, with dates",
    accept: ".csv",
    how: "Account → Profile & parental controls → Viewing activity → Download all. Upload the CSV.",
    brings: "Everything you watched, with dates. Episodes are matched by name, so a few may need a tap.",
  },
];

export const IMPORT_SOURCES = SOURCES.map((s) => s.id);
export function isSource(v: string | null | undefined): v is Source {
  return !!v && (IMPORT_SOURCES as string[]).includes(v);
}

const list = "divide-y divide-line overflow-hidden rounded-card bg-raised ring-1 ring-line";

/** A service's file: its kind on a tile, its name, and what's in it (board BringHistory). */
function SourceLine({ source, children }: { source: (typeof SOURCES)[number]; children?: React.ReactNode }) {
  return (
    <>
      <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-control bg-hover font-mono text-xs text-ink-300">
        {source.badge}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <strong className="text-base font-semibold leading-snug text-ink-0">{source.title}</strong>
        <span className="text-pretty text-sm leading-snug text-ink-400">{source.short}</span>
      </span>
      {children}
    </>
  );
}

/** What can come in, for someone who hasn't an account to bring it to yet. */
export function SourceList() {
  return (
    <ul className={list}>
      {SOURCES.map((s) => (
        <li key={s.id} className="flex min-h-18 items-center gap-3.5 px-3.5 py-3">
          <SourceLine source={s} />
        </li>
      ))}
    </ul>
  );
}

type UnresolvedRow = {
  id: number;
  title: string;
  year: number | null;
  watched: boolean;
  watchlist: boolean;
  rating: number | null;
  suggestions: Suggestion[];
};

type Phase = "idle" | "uploading" | "processing" | "done";

type ExistingJob = {
  id: number;
  source?: string;
  status: string;
  total_rows: number;
  processed_rows: number;
  resolved_rows: number;
  created_at: string;
};

/**
 * The import screen.
 *
 * Shaped around one fact: matching thousands of titles takes minutes, and a
 * spinner for minutes reads as broken. So the work is chunked and the progress
 * bar is driven by real completions, and the unresolved list is presented as a
 * short finishing task rather than an error report — because that's what it is.
 */
/**
 * `onDone`: inside onboarding the finished import offers *Continue* (the next
 * step) instead of links out of the flow.
 */
export default function ImportFlow({ onDone, initialSource }: { onDone?: () => void; /** Opened from a service's own "Bring in" (Settings): that one, chosen. */ initialSource?: Source | null } = {}) {
  const { user: me } = useAuth();
  const myProfile = me?.username ? `/app/profile/${me.username}` : "/app";
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [jobId, setJobId] = useState<number | null>(null);
  const [progress, setProgress] = useState({ processed: 0, total: 0, resolved: 0 });
  const [unresolved, setUnresolved] = useState<UnresolvedRow[]>([]);
  const [unresolvedTotal, setUnresolvedTotal] = useState(0);
  const [resolving, setResolving] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const [resumable, setResumable] = useState<ExistingJob | null>(null);
  const [history, setHistory] = useState<ExistingJob[]>([]);
  const [clearing, setClearing] = useState(false);
  /** The row that's open. None open and a file dropped: the server works out whose it is. */
  const [source, setSource] = useState<Source | null>(initialSource ?? null);
  const inputRef = useRef<HTMLInputElement>(null);

  const loadUnresolved = useCallback(async (id: number) => {
    try {
      const res = await fetch(`/api/account/import/${id}?suggestions=1`);
      const data = await res.json();
      if (res.ok) {
        setUnresolved(data.unresolved ?? []);
        setUnresolvedTotal(data.unresolvedTotal ?? 0);
      }
    } catch {
      // The import already succeeded; a failed suggestions fetch isn't fatal.
    }
  }, []);

  /** Drive /process until it reports done, updating the bar each round. */
  const runProcessing = useCallback(
    async (id: number) => {
      setPhase("processing");
      for (;;) {
        const res = await fetch(`/api/account/import/${id}/process`, { method: "POST" });
        const data = await res.json();
        if (!res.ok) {
          setError(data?.error ?? "The import stopped unexpectedly.");
          return;
        }
        setProgress({
          processed: data.processed ?? 0,
          total: data.total ?? 0,
          resolved: data.resolved ?? 0,
        });
        if (data.done) break;
      }
      await loadUnresolved(id);
      setPhase("done");
    },
    [loadUnresolved],
  );

  /**
   * Look for an unfinished import.
   *
   * The screen has always told people they could leave and come back — the
   * server genuinely supports it, since chunks are independent and resumable
   * by design. Nothing ever asked for the list, so the promise was empty and
   * a half-done import was unreachable except by uploading the file again.
   */
  useEffect(() => {
    let cancelled = false;
    fetch("/api/account/import")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data?.jobs) return;
        const jobs = data.jobs as ExistingJob[];
        const unfinished = jobs.find(
          (j) => j.status !== "completed" && j.status !== "failed" && j.processed_rows < j.total_rows,
        );
        if (unfinished) setResumable(unfinished);
        // The same response already carried the finished runs; nothing read them.
        setHistory(jobs.filter((j) => j.status === "completed" || j.status === "failed"));
      })
      .catch(() => {
        // An unavailable list just means no resume offer; the drop zone works.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const resume = useCallback(
    async (job: ExistingJob) => {
      setResumable(null);
      setJobId(job.id);
      setProgress({
        processed: job.processed_rows,
        total: job.total_rows,
        resolved: job.resolved_rows,
      });
      await runProcessing(job.id);
    },
    [runProcessing],
  );

  const upload = useCallback(
    async (file: File) => {
      setError(null);
      setPhase("uploading");

      const body = new FormData();
      body.append("file", file);
      if (source) body.append("source", source);

      try {
        const res = await fetch("/api/account/import", { method: "POST", body });
        const data = await res.json();
        if (!res.ok) {
          setError(data?.error ?? "Couldn't read that file.");
          setPhase("idle");
          return;
        }
        setJobId(data.jobId);
        setSummary(data.summary);
        setProgress({ processed: 0, total: data.total, resolved: 0 });
        await runProcessing(data.jobId);
      } catch {
        setError("Upload failed. Check your connection and try again.");
        setPhase("idle");
      }
    },
    [runProcessing, source],
  );

  const match = async (rowId: number, tmdbId: string, tmdbType?: "movie" | "tv") => {
    if (!jobId) return;
    setResolving(rowId);
    try {
      const res = await fetch(`/api/account/import/${jobId}/resolve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rowId, tmdbId, tmdbType }),
      });
      if (res.ok) {
        setUnresolved((rows) => rows.filter((r) => r.id !== rowId));
        setUnresolvedTotal((n) => Math.max(0, n - 1));
        setProgress((p) => ({ ...p, resolved: p.resolved + 1 }));
      }
    } finally {
      setResolving(null);
    }
  };

  const skip = async (rowId: number) => {
    if (!jobId) return;
    setResolving(rowId);
    try {
      const res = await fetch(`/api/account/import/${jobId}/resolve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rowId, skip: true }),
      });
      if (res.ok) {
        setUnresolved((rows) => rows.filter((r) => r.id !== rowId));
        setUnresolvedTotal((n) => Math.max(0, n - 1));
      }
    } finally {
      setResolving(null);
    }
  };

  // ── Idle: the drop zone ───────────────────────────────────────────────────
  if (phase === "idle") {
    return (
      <div className="flex flex-col gap-3.5">
        {resumable && (
          <div className="flex flex-col gap-2.5 rounded-card bg-raised p-4 ring-1 ring-inset ring-line">
            <Progress title={`Bringing in ${resumable.total_rows} titles`} landed={resumable.resolved_rows} done={resumable.processed_rows} total={resumable.total_rows}>
              Started{" "}
              {new Date(resumable.created_at).toLocaleDateString(undefined, {
                day: "numeric",
                month: "short",
              })}
              , and not finished yet.
            </Progress>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void resume(resumable)}
                className="inline-flex h-11 items-center gap-2 rounded-full bg-inverse px-5 text-sm font-semibold text-ink-900 transition-colors hover:bg-inverse-2"
              >
                <RotateCw className="size-4" aria-hidden />
                Pick up where it stopped
              </button>
              <button
                type="button"
                onClick={() => setResumable(null)}
                className="btn-ghost min-h-11"
              >
                <X className="size-4" aria-hidden />
                Start a new one instead
              </button>
            </div>
          </div>
        )}

        {/* The services, as rows in one card (board BringHistory). A row
            opens to say where its file hides and take it; the parser is
            chosen from the open row, and a file dropped on the card with none
            open is sniffed. A service already brought in says so, and can be
            brought in again: nothing is doubled. */}
        <ul
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const file = e.dataTransfer.files?.[0];
            if (file) void upload(file);
          }}
          className={`${list} ${dragging ? "ring-2 ring-accent" : ""}`}
        >
          {SOURCES.map((s) => {
            const open = source === s.id;
            const added = history.some((j) => j.source === s.id && j.status === "completed");
            return (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => setSource(open ? null : s.id)}
                  aria-expanded={open}
                  aria-controls={`import-${s.id}`}
                  className="flex min-h-18 w-full items-center gap-3.5 px-3.5 py-3 text-left transition-colors hover:bg-raised-2"
                >
                  <SourceLine source={s}>
                    {added ? (
                      <span className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-accent">
                        <Check className="size-4" aria-hidden />
                        Added
                      </span>
                    ) : (
                      <ChevronDown className={`size-5 shrink-0 text-ink-500 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
                    )}
                  </SourceLine>
                </button>
                {open && (
                  <div id={`import-${s.id}`} className="flex flex-col items-start gap-3 bg-raised-2 px-3.5 pb-4 pt-3 sm:pl-18">
                    <dl className="flex flex-col gap-2 text-sm leading-normal text-ink-400">
                      <div>
                        <dt className="font-semibold text-ink-0">Where to find it</dt>
                        <dd>{s.how}</dd>
                      </div>
                      <div>
                        <dt className="font-semibold text-ink-0">What it brings</dt>
                        <dd>{s.brings}</dd>
                      </div>
                    </dl>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <button type="button" onClick={() => inputRef.current?.click()} className="inline-flex h-11 items-center gap-2 rounded-full bg-inverse px-5 text-sm font-semibold text-ink-900 transition-colors hover:bg-inverse-2">
                        <Upload className="size-4" aria-hidden />
                        Choose the file
                      </button>
                      <span className="hidden text-sm text-ink-500 md:inline">or drop it here</span>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <input
          ref={inputRef}
          type="file"
          aria-label="Your export"
          accept={SOURCES.find((s) => s.id === source)?.accept ?? ".zip,.csv,.json"}
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void upload(file);
          }}
        />

        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}

        <p className="text-pretty text-sm leading-normal text-ink-400">
          Nothing you already have here is overwritten; what the file adds goes in beside it. Reviews come in as private notes, not published.
        </p>

      {history.length > 0 && (
        <div className="rounded-card bg-raised p-4 ring-1 ring-inset ring-line">
          <div className="mb-1 flex items-center justify-between gap-3">
            <h2 className="text-lg text-ink-0">Past imports</h2>
            <button
              type="button"
              disabled={clearing}
              aria-busy={clearing || undefined}
              onClick={async () => {
                setClearing(true);
                try {
                  const res = await fetch("/api/account/import", { method: "DELETE" });
                  if (res.ok) setHistory([]);
                  else setError("Couldn't clear the import history.");
                } catch {
                  setError("Couldn't clear the import history.");
                } finally {
                  setClearing(false);
                }
              }}
              className="btn-ghost min-h-11 disabled:opacity-60"
            >
              {clearing && <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />}
              Clear history
            </button>
          </div>

          <ul className="divide-y divide-line">
            {history.map((j) => (
              <li key={j.id} className="flex items-baseline justify-between gap-3 py-2 text-sm">
                <span className="text-ink-400">
                  {SOURCES.some((s) => s.id === j.source) && `${SOURCES.find((s) => s.id === j.source)?.name} · `}
                  <time dateTime={j.created_at}>{formatRunDate(j.created_at)}</time>
                  {j.status === "failed" && <span className="text-danger"> · failed</span>}
                </span>
                <span className="font-mono tabular-nums text-ink-500">
                  {j.resolved_rows}/{j.total_rows} matched
                </span>
              </li>
            ))}
          </ul>

          {/* Stated plainly because "clear history" reads to some people as
              "undo my import", and that is the worst possible thing to leave
              ambiguous next to a destructive-sounding button. */}
          <p className="mt-3 text-xs text-ink-500">
            Clearing removes these records only. The films they added stay in your library.
          </p>
        </div>
      )}
      </div>
    );
  }

  // ── Working ───────────────────────────────────────────────────────────────
  if (phase === "uploading" || phase === "processing") {
    return (
      <section className="flex flex-col gap-2.5 rounded-card bg-raised p-4 ring-1 ring-inset ring-line sm:p-5">
        {progress.total === 0 ? (
          // Until there's a bar to fill, something has to say it's alive.
          <p role="status" className="flex items-center gap-3 text-lg font-semibold text-ink-0">
            <LoaderCircle className="size-5 animate-spin text-ink-500 motion-reduce:animate-none" aria-hidden />
            {phase === "uploading" ? "Reading your export…" : "Matching your titles…"}
          </p>
        ) : (
          <Progress title={`Bringing in ${progress.total} titles`} landed={progress.resolved} done={progress.processed} total={progress.total}>
            {summary && (
              <>
                {[
                  [summary.watched, "watched"],
                  [summary.episodes, "episodes"],
                  [summary.ratings, "ratings"],
                  [summary.rewatches, "rewatches"],
                  [summary.reviews, "reviews"],
                  [summary.favorites, "liked"],
                  [summary.watchlist, "for later"],
                ]
                  .filter(([n]) => n)
                  .map(([n, what]) => `${n} ${what}`)
                  .join(" · ")}
                .{" "}
              </>
            )}
            Close the page if you like; it picks up where it stopped when you open it again.
          </Progress>
        )}
        <p className="text-sm text-ink-400">Each one lands on the day it was watched, when the file says which.</p>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
      </section>
    );
  }

  // ── Done ──────────────────────────────────────────────────────────────────
  const rate = progress.total > 0 ? Math.round((progress.resolved / progress.total) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="rounded-card border border-line-strong bg-raised p-6">
        <div className="flex items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-hover">
            <Check className="size-5 text-accent" aria-hidden />
          </span>
          <div>
            <p className="text-base font-semibold text-ink-0">
              Imported {progress.resolved} of {progress.total} titles
            </p>
            <p className="text-sm text-ink-400">{rate}% matched automatically.</p>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-3">
          {onDone ? (
            <button type="button" onClick={onDone} className="btn-primary min-h-11">
              Continue
            </button>
          ) : (
            <>
              <Link href="/app/tonight" className="btn-primary min-h-11">
                Find something to watch
              </Link>
              <Link href={myProfile} className="btn-secondary min-h-11">
                See your profile
              </Link>
            </>
          )}
        </div>
      </div>

      {unresolvedTotal > 0 && (
        <div>
          <h2 className="text-xl text-ink-0">
            {unresolvedTotal} we couldn&apos;t place
          </h2>
          <p className="mb-4 mt-1 text-sm leading-relaxed text-ink-400">
            We only match a film when we&apos;re sure — putting something in your history you never
            watched is worse than asking. Pick the right one, or skip it.
          </p>

          <ul className="space-y-3">
            {unresolved.map((row) => (
              <li
                key={row.id}
                className="rounded-card border border-line bg-raised p-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="font-medium text-ink-0">
                    {row.title}
                    {row.year && <span className="text-ink-500 font-normal"> ({row.year})</span>}
                  </p>
                  <button
                    type="button"
                    onClick={() => skip(row.id)}
                    disabled={resolving === row.id}
                    className="-mr-2 inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full px-3 text-sm text-ink-500 transition-colors hover:bg-hover hover:text-ink-0 disabled:opacity-50"
                  >
                    <SkipForward className="size-4" aria-hidden /> Skip
                  </button>
                </div>

                {row.suggestions.length > 0 ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {row.suggestions.map((s) => (
                      <button
                        key={s.tmdbId}
                        type="button"
                        onClick={() => match(row.id, s.tmdbId, s.tmdbType)}
                        disabled={resolving === row.id}
                        className="inline-flex min-h-11 items-center gap-2.5 rounded-control bg-page py-1 pl-1 pr-3 text-left text-sm text-ink-300 ring-1 ring-inset ring-line-strong transition-colors hover:bg-hover hover:text-ink-0 disabled:opacity-50"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img loading="lazy" decoding="async"
                          src={getPosterUrl(s.posterPath, "w92")}
                          alt=""
                          className="aspect-2/3 w-6 shrink-0 rounded-media bg-hover object-cover"
                        />
                        <span>
                          {s.title}
                          {s.year && <span className="text-ink-500"> ({s.year})</span>}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-ink-500">
                    No close matches found — this one may not be on TMDB.
                  </p>
                )}
              </li>
            ))}
          </ul>

          {unresolvedTotal > unresolved.length && (
            <p className="mt-4 text-sm text-ink-500">
              Showing {unresolved.length} of {unresolvedTotal}. Reload to see the rest once
              you&apos;ve worked through these.
            </p>
          )}
        </div>
      )}

      {error && <p className="text-danger text-sm">{error}</p>}

    </div>
  );
}

/** An import's bar (board BringHistory): what's coming in, how many are in, a line about it, and the bar. */
function Progress({ title, landed, done, total, children }: { title: string; /** Titles that found their place. */ landed: number; /** Titles gone through, found or not: what the bar fills by. */ done: number; total: number; children: React.ReactNode }) {
  return (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-sans text-lg font-semibold tracking-normal text-ink-0">{title}</h2>
        <span className="shrink-0 font-mono text-xs text-ink-400">{landed} IN</span>
      </div>
      <p className="text-pretty text-sm leading-normal text-ink-400">{children}</p>
      <div role="progressbar" aria-label="Titles gone through" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} className="h-2 w-full overflow-hidden rounded-full bg-hover">
        <div className="h-full rounded-full bg-action transition-all duration-300" style={{ width: `${total > 0 ? Math.round((done / total) * 100) : 0}%` }} />
      </div>
    </>
  );
}

/**
 * Dates are formatted from the parts, not with toLocaleDateString.
 *
 * The runtime default locale differs between the server and the browser, which
 * renders two different strings for one date and has already cost this repo a
 * hydration failure once.
 */
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatRunDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return "";
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}`;
}
