"use client";

import { useRef, useState } from "react";
import Link from "@components/ui/AppLink";
import { Check, ChevronLeft, ChevronRight, X } from "lucide-react";
import Faces from "@components/ds/Faces";
import { getPosterUrl } from "@/utils/imageUrl";
import { titlePath } from "@/utils/urls";
import type { YearFilm, YearInReview } from "@/utils/yearInReview";

/**
 * "Your 2026": a year told as four screens (docs/design/BUILD_PLAN.md, phase 3).
 *
 * The order is the card's order, kept: the year, then how it was logged, then
 * the people, then one film — chosen by the person, never picked for them.
 * Days spent catching up on years of watching are named as that and kept
 * apart from the days someone logged as they watched (utils/yearStory.ts),
 * because a story that counts 206 films in February is one nobody believes.
 *
 * Nothing moves on its own: no auto-advance, no timers. Tap the right of the
 * screen (or Next) to go on, the left (or Previous) to go back.
 */

const SCREENS = ["The year", "How you logged it", "Who was in the room", "Your film of the year"] as const;
const MONTH_INITIALS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
const HATCH = "repeating-linear-gradient(135deg, var(--color-ink-500) 0 2px, transparent 2px 6px)";

export type YearPick = { itemId: string; itemType: "movie" | "tv"; itemName: string; imageUrl: string | null };

export default function YearStory({
  data,
  isOwner,
  profileHref,
  initialPick,
}: {
  data: YearInReview;
  isOwner: boolean;
  profileHref: string;
  initialPick: YearPick | null;
}) {
  const [screen, setScreen] = useState(0);
  const top = useRef<HTMLElement>(null);
  const [pick, setPick] = useState<YearPick | null>(initialPick);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const story = data.story;
  const whose = isOwner ? "Your" : `${data.username}'s`;
  const last = SCREENS.length - 1;
  const go = (to: number) => {
    const next = Math.max(0, Math.min(last, to));
    if (next === screen) return;
    setScreen(next);
    // On a phone the last screen scrolls; the next one starts at its top.
    const el = top.current;
    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: "start" });
  };

  const choose = async (film: YearFilm) => {
    const key = `${film.itemType}:${film.itemId}`;
    setSaving(key);
    setError(null);
    const before = pick;
    setPick({ itemId: film.itemId, itemType: film.itemType, itemName: film.itemName, imageUrl: film.imageUrl });
    try {
      const res = await fetch("/api/year-review", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ year: data.year, film: { itemId: film.itemId, itemType: film.itemType } }),
      });
      if (!res.ok) throw new Error();
    } catch {
      setPick(before);
      setError("Couldn't save that. Try again.");
    } finally {
      setSaving(null);
    }
  };

  return (
    <section
      ref={top}
      data-theme="dark"
      aria-label={`${whose} ${data.year}, a story in four screens`}
      aria-roledescription="story"
      className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-page text-ink-0"
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") go(screen + 1);
        if (e.key === "ArrowLeft") go(screen - 1);
      }}
    >
      <h1 className="sr-only">
        {whose} {data.year} in film
      </h1>
      {screen === 0 && story && story.collage.length > 0 && <Collage posters={story.collage} />}

      {/* Progress and close. */}
      <div className="relative z-20 mx-auto w-full max-w-read px-4 pt-4 sm:px-6">
        <ol className="flex gap-1" aria-label="Progress">
          {SCREENS.map((name, i) => (
            <li key={name} className="h-1 flex-1 overflow-hidden rounded-full bg-ink-0/20">
              <span className={`block h-full rounded-full bg-ink-0 ${i <= screen ? "w-full" : "w-0"}`} />
              <span className="sr-only">
                {name}
                {i === screen ? ", now showing" : ""}
              </span>
            </li>
          ))}
        </ol>
        <div className="mt-3 flex items-center justify-between">
          <span className="font-mono text-xs uppercase tracking-wider text-ink-400">
            {whose} {data.year} · {screen + 1} of {SCREENS.length}
          </span>
          <Link href={profileHref} aria-label="Close the story" className="grid size-11 place-items-center rounded-full text-ink-200 hover:bg-hover hover:text-ink-0">
            <X className="size-5" aria-hidden />
          </Link>
        </div>
      </div>

      {/* Tap zones: the left third goes back, the rest goes on. Under the content, so its buttons still work. */}
      {screen > 0 && <button type="button" aria-label="Previous screen" onClick={() => go(screen - 1)} className="absolute inset-y-0 left-0 z-0 w-1/3 cursor-w-resize" />}
      {screen < last && <button type="button" aria-label="Next screen" onClick={() => go(screen + 1)} className="absolute inset-y-0 right-0 z-0 w-2/3 cursor-e-resize" />}

      <div aria-live="polite" className={`pointer-events-none relative z-10 mx-auto flex w-full max-w-read flex-1 flex-col px-4 pb-6 pt-10 sm:px-6 sm:pb-10 ${screen === 0 ? "justify-end" : "justify-center"}`}>
        {screen === 0 && <Cover data={data} whose={whose} />}
        {screen === 1 && <Numbers data={data} />}
        {screen === 2 && <People data={data} isOwner={isOwner} />}
        {screen === 3 && (
          <FilmOfTheYear
            data={data}
            isOwner={isOwner}
            pick={pick}
            saving={saving}
            error={error}
            onChoose={choose}
            profileHref={profileHref}
          />
        )}
      </div>

      <nav aria-label="Story" className="relative z-20 mx-auto flex w-full max-w-read items-center justify-between gap-3 px-4 pb-6 sm:px-6 sm:pb-10">
        <button type="button" onClick={() => go(screen - 1)} disabled={screen === 0} className="btn-ghost inline-flex min-h-11 items-center gap-1 text-sm disabled:invisible">
          <ChevronLeft className="size-4" aria-hidden /> Previous
        </button>
        {screen < last ? (
          <button type="button" onClick={() => go(screen + 1)} className="btn-primary inline-flex min-h-11 items-center gap-1 px-5 text-sm">
            Next <ChevronRight className="size-4" aria-hidden />
          </button>
        ) : (
          <Link href={profileHref} className="btn-secondary inline-flex min-h-11 items-center px-5 text-sm">
            {isOwner ? "Back to you" : `Back to ${data.username}`}
          </Link>
        )}
      </nav>
    </section>
  );
}

/* ── 1. The year ─────────────────────────────────────────────────────────── */

function Collage({ posters }: { posters: string[] }) {
  return (
    <div aria-hidden className="absolute inset-0 -z-10">
      <div className="absolute -inset-16 grid -rotate-6 grid-cols-4 gap-3 opacity-60 sm:grid-cols-5">
        {posters.concat(posters).slice(0, 30).map((p, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={`${p}-${i}`} src={getPosterUrl(p, "w185")} alt="" loading={i < 12 ? "eager" : "lazy"} decoding="async" className="aspect-2/3 w-full rounded-media object-cover" />
        ))}
      </div>
      <div className="absolute inset-0 bg-linear-to-b from-page/30 via-page/70 to-page" />
      {/* The progress line and close button sit up here: keep them readable over bright posters. */}
      <div className="absolute inset-x-0 top-0 h-32 bg-linear-to-b from-page to-transparent" />
    </div>
  );
}

function Cover({ data, whose }: { data: YearInReview; whose: string }) {
  return (
    <div>
      <p className="font-mono text-xs uppercase tracking-wider text-accent">letsee · {data.year}</p>
      <h2 className="mt-3 font-display text-6xl leading-none text-ink-0 sm:text-7xl">
        {whose} {data.year}{" "}
        <span className="mt-2 block italic text-ink-200">in film</span>
      </h2>
      <p className="mt-6 max-w-prose text-base text-ink-200">
        Four screens: how the year went into your diary, who was in the room, and the one film you&apos;d keep.
      </p>
    </div>
  );
}

/* ── 2. How you logged it ────────────────────────────────────────────────── */

function Numbers({ data }: { data: YearInReview }) {
  const story = data.story;
  const caughtUp = story && story.catchUpDays > 0;
  const maxLive = Math.max(1, ...(story?.months.map((m) => m.live) ?? [0]));
  const genres = data.topGenres.slice(0, 3).map((g) => g.genre);

  return (
    <div>
      <h2 className="font-display text-4xl leading-tight text-ink-0 sm:text-5xl">
        {caughtUp ? "You brought your past in, then kept going." : `${data.movies} ${data.movies === 1 ? "film" : "films"}, ${data.shows} series.`}
      </h2>
      {caughtUp && story && (
        <p className="mt-4 max-w-prose text-base text-ink-200">
          On {story.catchUpDays} {story.catchUpDays === 1 ? "day" : "days"} you caught up on years of watching: {story.caughtUp} titles. The other {story.asWatched} you logged as you watched them.
        </p>
      )}

      {story && (
        <figure className="mt-8">
          <div className="flex h-32 items-end gap-1.5" role="img" aria-label={monthsLabel(story.months)}>
            {story.months.map((m, i) => (
              <div key={i} className="flex h-full flex-1 flex-col items-stretch justify-end gap-1">
                {m.caughtUp > 0 && (
                  <div className="h-6 rounded-sm text-ink-500" style={{ backgroundImage: HATCH }} title={`${m.caughtUp} brought in`} />
                )}
                <div className="rounded-sm bg-action" style={{ height: `${Math.round((m.live / maxLive) * 88)}%`, minHeight: m.live ? 4 : 0 }} />
              </div>
            ))}
          </div>
          <div className="mt-2 flex gap-1.5 font-mono text-xs text-ink-500" aria-hidden>
            {MONTH_INITIALS.map((l, i) => (
              <span key={i} className="flex-1 text-center">
                {l}
              </span>
            ))}
          </div>
          <figcaption className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-400">
            <span className="inline-flex items-center gap-2">
              <span className="inline-block size-3 rounded-sm bg-action" aria-hidden /> Logged as you watched
            </span>
            {caughtUp && (
              <span className="inline-flex items-center gap-2">
                <span className="inline-block size-3 rounded-sm text-ink-500" style={{ backgroundImage: HATCH }} aria-hidden /> Catching up on your past
              </span>
            )}
          </figcaption>
        </figure>
      )}

      <dl className="mt-8 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-line-strong pt-5 text-sm">
        {story?.busiestLiveMonth && (
          <Fact label="Your month">
            {story.busiestLiveMonth.month}, {story.busiestLiveMonth.count} logged as you watched
          </Fact>
        )}
        {genres.length > 0 && <Fact label="What you watched most">{genres.join(", ")}</Fact>}
        {story?.firstLive && <Fact label="First of the year">{story.firstLive.itemName}, {shortDate(story.firstLive.on)}</Fact>}
        {story?.latestLive && <Fact label="Latest">{story.latestLive.itemName}, {shortDate(story.latestLive.on)}</Fact>}
      </dl>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="font-mono text-xs uppercase tracking-wider text-ink-500">{label}</dt>
      <dd className="mt-1 text-ink-0">{children}</dd>
    </div>
  );
}

/* ── 3. Who was in the room ──────────────────────────────────────────────── */

function People({ data, isOwner }: { data: YearInReview; isOwner: boolean }) {
  const people = data.watchedWith;
  return (
    <div>
      <h2 className="font-display text-4xl leading-tight text-ink-0 sm:text-5xl">Who was in the room</h2>
      {people.length > 0 ? (
        <ul className="mt-8 flex flex-col gap-5">
          {people.map((p) => {
            const name = p.username ?? p.name ?? "someone";
            return (
              <li key={name} className="flex items-center gap-4">
                <Faces people={[{ username: name, avatarUrl: p.avatarUrl }]} size={52} />
                <div className="min-w-0">
                  <p className="text-xl text-ink-0">{name}</p>
                  <p className="text-sm text-ink-400">
                    {p.count === 1 ? "Once" : `${p.count} times`}
                    {p.exampleTitle ? `, ${p.exampleTitle} among them` : ""}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-4 max-w-prose text-base text-ink-200">
          {isOwner
            ? "Nobody is named in your diary this year. When you log, add who you watched with, and next year this screen fills with them."
            : `${data.username} didn't log who they watched with this year.`}
        </p>
      )}
      {data.sharedWith && (
        <p className="mt-8 border-t border-line-strong pt-5 text-base text-ink-200">
          You and <span className="text-ink-0">{data.sharedWith.username}</span> both watched {data.sharedWith.count} of the same {data.sharedWith.count === 1 ? "title" : "titles"} this year
          {data.sharedWith.exampleTitle ? `, ${data.sharedWith.exampleTitle} among them` : ""}.
        </p>
      )}
      {isOwner && people.length === 0 && !data.sharedWith && (
        <Link href="/app/people" className="pointer-events-auto mt-6 inline-flex min-h-11 items-center text-sm text-accent underline underline-offset-4">
          Find your people
        </Link>
      )}
    </div>
  );
}

/* ── 4. Your film of the year ────────────────────────────────────────────── */

function FilmOfTheYear({
  data,
  isOwner,
  pick,
  saving,
  error,
  onChoose,
  profileHref,
}: {
  data: YearInReview;
  isOwner: boolean;
  pick: YearPick | null;
  saving: string | null;
  error: string | null;
  onChoose: (film: YearFilm) => void;
  profileHref: string;
}) {
  const candidates = data.story?.candidates ?? [];

  if (!isOwner) {
    return (
      <div>
        <h2 className="font-display text-4xl leading-tight text-ink-0 sm:text-5xl">{data.username}&apos;s film of {data.year}</h2>
        {pick ? (
          <Link href={titlePath(pick.itemType, pick.itemId, pick.itemName)} className="pointer-events-auto mt-8 flex items-end gap-5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={getPosterUrl(pick.imageUrl, "w342")} alt="" className="aspect-2/3 w-40 rounded-media object-cover ring-1 ring-inset ring-line-strong" />
            <span className="text-2xl text-ink-0">{pick.itemName}</span>
          </Link>
        ) : (
          <p className="mt-4 text-base text-ink-200">They haven&apos;t chosen one.</p>
        )}
        <span className="mt-6 flex flex-wrap gap-x-5">
          <Link href={profileHref} className="pointer-events-auto inline-flex min-h-11 items-center text-sm text-accent underline underline-offset-4">
            See what else they watched
          </Link>
          <a href="#card" className="pointer-events-auto inline-flex min-h-11 items-center text-sm text-accent underline underline-offset-4">
            Their year card
          </a>
        </span>
      </div>
    );
  }

  return (
    <div>
      <h2 className="font-display text-4xl leading-tight text-ink-0 sm:text-5xl">Your film of the year?</h2>
      <p className="mt-3 text-base text-ink-200">We won&apos;t pick it for you. These are from what you logged as you watched.</p>
      {candidates.length > 0 ? (
        <ul className="mt-6 grid grid-cols-4 gap-3">
          {candidates.map((f) => {
            const key = `${f.itemType}:${f.itemId}`;
            const chosen = pick?.itemId === f.itemId && pick?.itemType === f.itemType;
            return (
              <li key={key}>
                <button
                  type="button"
                  onClick={() => onChoose(f)}
                  aria-pressed={chosen}
                  disabled={saving !== null}
                  className={`pointer-events-auto relative block w-full rounded-media focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${chosen ? "ring-2 ring-action ring-offset-2 ring-offset-page" : ""}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={getPosterUrl(f.imageUrl, "w185")} alt="" className="aspect-2/3 w-full rounded-media object-cover" />
                  {chosen && (
                    <span className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-action text-on-action">
                      <Check className="size-4" aria-hidden />
                    </span>
                  )}
                  <span className="mt-1.5 block truncate text-left text-xs text-ink-200">{f.itemName}</span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-6 text-base text-ink-200">Log a few films as you watch them and they&apos;ll show up here to choose from.</p>
      )}
      <p className="mt-4 min-h-6 text-sm text-ink-400" role="status">
        {error ?? (pick ? `${pick.itemName} is your film of ${data.year}.` : "")}
      </p>
      <span className="mt-2 flex flex-wrap gap-x-5">
        <a href="#share" className="pointer-events-auto inline-flex min-h-11 items-center text-sm text-accent underline underline-offset-4">
          Make a card to share
        </a>
        <a href="#card" className="pointer-events-auto inline-flex min-h-11 items-center text-sm text-accent underline underline-offset-4">
          See your year card
        </a>
      </span>
    </div>
  );
}

/* ── helpers ─────────────────────────────────────────────────────────────── */

function shortDate(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

function monthsLabel(months: { live: number; caughtUp: number }[]): string {
  const names = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  return months
    .map((m, i) => (m.live || m.caughtUp ? `${names[i]}: ${m.live} logged as watched${m.caughtUp ? `, ${m.caughtUp} caught up` : ""}` : null))
    .filter(Boolean)
    .join("; ");
}
