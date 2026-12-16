"use client";
import { LIGHT, TOKENS_DARK, alpha } from "@/design/tokens";

import { useRef, useState } from "react";
import Link from "@components/ui/AppLink";
import { Check, Download, Globe, LoaderCircle, Lock, SlidersHorizontal } from "lucide-react";
import RecapEditor from "@components/profile/RecapEditor";
import { chosenFilms, shows, startEdits } from "@/lib/people/recapEdits";
import { corsImageUrl, getAvatarUrl, getPosterUrl } from "@/utils/imageUrl";
import type { YearInReview } from "@/utils/yearInReview";
import { exportNodeAsPng } from "@/utils/exportImage";
import FitCard, { nextPaint } from "@components/ds/FitCard";

/**
 * The card people screenshot.
 *
 * Sized 1080×1920 in the export because that's a story, and a story is the only
 * distribution channel this product gets for free. Everything on it is a count
 * of something the user actually did — see the note in yearInReview.ts about
 * why there is no "hours watched" here.
 *
 * Drawn as the stub picture is (ds/StubPicture): the dark room, a mono stamp
 * at the top, the name in the serif, people before posters, the counts said
 * in a sentence rather than set as a scoreboard, and the wordmark in lowercase
 * at the foot. Inside the capture, only colours html2canvas can read: tokens
 * by class (they are plain hex) or TOKENS_DARK inline, never an `/opacity`
 * class or a gradient utility, which compile to `color-mix(in oklab, …)`.
 */
export default function YearInReviewCard({
  data,
  isOwner,
  initialPublic,
}: {
  data: YearInReview;
  isOwner: boolean;
  initialPublic: boolean;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [capturing, setCapturing] = useState(false);
  const [isPublic, setIsPublic] = useState(initialPublic);
  const [toggling, setToggling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Edit before you share: older saved recaps have no pool, only their four.
  const pool = data.posterPool ?? data.topRated;
  const [edits, setEdits] = useState(() => startEdits(pool.map((f) => `${f.itemType}:${f.itemId}`)));
  const [editing, setEditing] = useState(false);

  const exportImage = async () => {
    if (!cardRef.current) return;
    setCapturing(true);
    setError(null);
    try {
      // Full size for the capture: the card is scaled to fit on screen.
      await nextPaint();
      await exportNodeAsPng(cardRef.current, `letsee-${data.username}-${data.year}.png`);
    } catch {
      setError("Couldn't save the image. Try again, or screenshot the card.");
    } finally {
      setCapturing(false);
    }
  };

  const togglePublic = async () => {
    setToggling(true);
    setError(null);
    try {
      const res = await fetch("/api/year-review", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ year: data.year, isPublic: !isPublic }),
      });
      if (!res.ok) throw new Error();
      setIsPublic(!isPublic);
    } catch {
      setError("Couldn't change that. Try again.");
    } finally {
      setToggling(false);
    }
  };

  const posters = chosenFilms(pool, edits);
  // The stub picture's two greys, inline so html2canvas reads them as they are.
  const muted = alpha(TOKENS_DARK.ink0, 0.62);
  const faint = alpha(TOKENS_DARK.ink0, 0.38);

  return (
    <div className="space-y-6">
      {/* ── The card itself. Fixed size: it's an image, not a layout — shown scaled to fit. ── */}
      <FitCard width={540} height={960} full={capturing}>
        <div
          ref={cardRef}
          data-theme="dark"
          style={{ width: 540, height: 960 }}
          className="relative flex shrink-0 flex-col justify-between bg-page p-10"
        >
          {/* Inline rgba, not `bg-gradient-to-b from-accent-strong/10`.
              Tailwind v4 compiles both gradients and `/opacity` modifiers to
              `color-mix(in oklab, …)`, and html2canvas 1.4 throws outright on
              an unsupported color function — "Attempting to parse an
              unsupported color function 'oklab'" — which would break the export
              this whole card exists for. Anything inside the capture target
              has to use colors html2canvas can actually read. */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage:
                `linear-gradient(to bottom, ${alpha(TOKENS_DARK.ink0, 0.1)} 0%, ${alpha(TOKENS_DARK.ink0, 0)} 55%, ${alpha(TOKENS_DARK.ink0, 0.05)} 100%)`,
            }}
          />

          <div className="relative">
            <div className="flex items-baseline justify-between font-mono text-xs uppercase tracking-widest">
              <span className="text-accent">The year in film</span>
              <span style={{ color: muted }}>{data.year}</span>
            </div>
            <div className="mt-6 flex items-center gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={corsImageUrl(getAvatarUrl(data.avatarUrl))}
                alt=""
                crossOrigin="anonymous"
                className="size-14 rounded-full object-cover"
                style={{ border: `1px solid ${alpha(LIGHT, 0.14)}` }}
              />
              <p className="min-w-0 truncate font-display text-4xl leading-none text-ink-0">{data.username}</p>
            </div>
            {edits.line.trim() && <p className="mt-5 line-clamp-2 font-display text-2xl italic leading-tight text-ink-0">{edits.line.trim()}</p>}
          </div>

          {/* People and moments first, counts last. The first line on the
              card names somebody — that is what makes posting it a message
              to them rather than a statistic about you. */}
          {shows(edits, "people") && (data.watchedWith.length > 0 || data.comfortWatch || data.sharedWith) && (
            <div className="relative space-y-3">
              {data.watchedWith.length > 0 && (
                <p className="font-display text-2xl leading-snug text-ink-0">
                  Most often with{" "}
                  <span className="italic">
                    {data.watchedWith[0].username ? `@${data.watchedWith[0].username}` : data.watchedWith[0].name}
                  </span>
                  {data.watchedWith.length > 1 && (
                    <>
                      {" "}and{" "}
                      <span className="italic">
                        {data.watchedWith[1].username ? `@${data.watchedWith[1].username}` : data.watchedWith[1].name}
                      </span>
                    </>
                  )}
                  {data.watchedWith[0].exampleTitle ? (
                    <span style={{ color: muted }}>, {data.watchedWith[0].exampleTitle} for one.</span>
                  ) : (
                    "."
                  )}
                </p>
              )}
              {data.comfortWatch && (
                <p className="text-base text-ink-300">
                  Went back to <span className="font-medium text-ink-0">{data.comfortWatch.itemName}</span>
                  {data.rewatches > 1 ? `, ${data.rewatches} rewatches this year.` : "."}
                </p>
              )}
              {/* The share hook, kept: it names another person. */}
              {data.sharedWith && (
                <p className="text-base text-ink-300">
                  You and <span className="font-medium text-ink-0">@{data.sharedWith.username}</span> both watched{" "}
                  {data.sharedWith.count} {data.sharedWith.count === 1 ? "film" : "films"} this year
                  {data.sharedWith.exampleTitle ? `, including ${data.sharedWith.exampleTitle}` : ""}.
                </p>
              )}
            </div>
          )}

          {shows(edits, "posters") && posters.length > 0 && (
            <div className="relative">
              <p className="mb-3 font-mono text-xs uppercase tracking-widest" style={{ color: muted }}>
                Rated highest
              </p>
              <div className="flex gap-2.5">
                {posters.map((film) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={film.itemId}
                    src={corsImageUrl(getPosterUrl(film.imageUrl, "w185"))}
                    alt={film.itemName}
                    crossOrigin="anonymous"
                    className="h-42 w-28 rounded-media object-cover"
                    style={{ border: `1px solid ${alpha(LIGHT, 0.14)}` }}
                  />
                ))}
              </div>
            </div>
          )}

          {shows(edits, "genres") && data.topGenres.length > 0 && (
            <div className="relative">
              <p className="mb-2.5 font-mono text-xs uppercase tracking-widest" style={{ color: muted }}>
                Mostly
              </p>
              <div className="flex flex-wrap gap-2">
                {data.topGenres.slice(0, 4).map((g) => (
                  <span key={g.genre} className="rounded-full border border-line-strong px-3 py-1 text-sm text-ink-300">
                    {g.genre}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Counts, last, and said rather than tiled. Films and series stay
              apart — summing them into "titles" would make a series equal to
              a feature — and a zero is left out: it says nothing on a card
              meant to be posted. */}
          {shows(edits, "stats") && <Counts data={data} muted={muted} />}

          <div className="relative flex items-baseline justify-between pt-4" style={{ borderTop: `1px solid ${alpha(TOKENS_DARK.ink0, 0.14)}` }}>
            <span className="font-display text-2xl text-ink-0">letsee</span>
            <span className="font-mono text-xs" style={{ color: faint }}>
              letsee.app/{data.username}
            </span>
          </div>
        </div>
      </FitCard>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      {/* ── Controls, not part of the image ── */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button type="button" onClick={exportImage} disabled={capturing} aria-busy={capturing || undefined} className="btn-primary min-h-11 disabled:opacity-60">
          {capturing ? <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden /> : <Download className="size-4" aria-hidden />}
          Save as image
        </button>

        <button type="button" onClick={() => setEditing((v) => !v)} aria-expanded={editing} className="btn-secondary min-h-11">
          <SlidersHorizontal className="size-4" aria-hidden />
          {editing ? "Done editing" : "Edit before you share"}
        </button>

        {isOwner && (
          <button type="button" onClick={togglePublic} disabled={toggling} aria-busy={toggling || undefined} className="btn-secondary min-h-11 disabled:opacity-60">
            {toggling ? (
              <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />
            ) : isPublic ? (
              <Globe className="size-4 text-accent" aria-hidden />
            ) : (
              <Lock className="size-4" aria-hidden />
            )}
            {isPublic ? "Anyone with the link can see this" : "Only you can see this"}
          </button>
        )}

        <Link href={`/app/profile/${data.username}`} className="btn-ghost min-h-11">
          Back to profile
        </Link>
      </div>

      {editing && (
        <RecapEditor
          pool={pool}
          edits={edits}
          onChange={setEdits}
          sections={[
            { key: "people", label: "Who you watched with" },
            { key: "posters", label: "Posters" },
            { key: "genres", label: "Genres" },
            { key: "stats", label: "Numbers" },
          ]}
        />
      )}

      {isOwner && isPublic && (
        <p className="inline-flex items-center gap-1.5 text-sm text-ink-500">
          <Check className="size-4 text-accent" aria-hidden />
          This year is shareable without opening up the rest of your profile.
        </p>
      )}
    </div>
  );
}

/** The year's counts as two lines: what was watched, then what came back and when. */
function Counts({ data, muted }: { data: YearInReview; muted: string }) {
  const n = (v: number) => v.toLocaleString("en-GB");
  const watched = [
    data.movies > 0 ? `${n(data.movies)} ${data.movies === 1 ? "film" : "films"}` : null,
    data.shows > 0 ? `${n(data.shows)} series` : null,
    data.episodes > 0 ? `${n(data.episodes)} ${data.episodes === 1 ? "episode" : "episodes"}` : null,
  ].filter((x): x is string => !!x);
  const after = [
    data.rewatches > 0 ? `${n(data.rewatches)} ${data.rewatches === 1 ? "rewatch" : "rewatches"}.` : null,
    data.busiestMonth ? `Busiest in ${data.busiestMonth.month}, ${n(data.busiestMonth.count)} logged.` : null,
  ].filter((x): x is string => !!x);
  if (!watched.length && !after.length) return null;
  const list = watched.length > 1 ? `${watched.slice(0, -1).join(", ")} and ${watched[watched.length - 1]}` : watched[0];

  return (
    <div className="relative">
      {list && <p className="font-display text-3xl leading-tight text-ink-0">{list}.</p>}
      {after.length > 0 && (
        <p className="mt-2 text-base" style={{ color: muted }}>
          {after.join(" ")}
        </p>
      )}
    </div>
  );
}
