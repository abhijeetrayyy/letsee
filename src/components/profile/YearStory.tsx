"use client";

import { useEffect, useRef, useState } from "react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import { Check, ChevronRight, Share, X } from "lucide-react";
import { useToday } from "@/hooks/useToday";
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

const SCREENS = ["The year", "The year in a few true lines", "Who was in the room", "Film of the year"] as const;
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

  // The arrows turn the pages from the moment the story opens, without a click
  // into it first — while it's what's on screen, and nothing is being typed.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key !== "ArrowRight" && e.key !== "ArrowLeft") || e.metaKey || e.ctrlKey || e.altKey) return;
      const at = e.target as HTMLElement | null;
      if (at?.closest?.("input, textarea, select, [contenteditable], [role=dialog], [role=tablist]")) return;
      const box = top.current?.getBoundingClientRect();
      if (!box || box.bottom < window.innerHeight / 2) return;
      go(screen + (e.key === "ArrowRight" ? 1 : -1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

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
      data-film-top
      data-film-story
      aria-label={`${whose} ${data.year}, a story in four screens`}
      aria-roledescription="story"
      className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-page text-ink-0"
    >
      <h1 className="sr-only">
        {whose} {data.year} in film
      </h1>
      {screen === 0 && story && story.collage.length > 0 && <Collage posters={story.collage} />}

      {/* Progress, whose it is, and close. */}
      <div className="relative z-20 mx-auto w-full max-w-read px-3 pt-3 sm:px-6 sm:pt-4">
        <ol className="flex gap-1" aria-label="Progress">
          {SCREENS.map((name, i) => (
            <li key={name} className="h-0.75 flex-1 overflow-hidden rounded-full bg-ink-0/25">
              <span className={`block h-full rounded-full bg-ink-0 ${i < screen ? "w-full" : i === screen ? "w-2/5" : "w-0"}`} />
              <span className="sr-only">
                {name}
                {i === screen ? ", now showing" : ""}
              </span>
            </li>
          ))}
        </ol>
        <div className="mt-2 flex items-center justify-between pl-1">
          <span className="flex items-center gap-2 text-sm">
            <Avatar src={data.avatarUrl} name={data.username} size={26} />
            <strong className="font-semibold text-ink-0">{data.username}</strong>
            <span className="text-ink-400">{isOwner ? `Your ${data.year}` : data.year}</span>
          </span>
          <Link href={profileHref} aria-label="Close the story" className="grid size-11 place-items-center rounded-full text-ink-0 hover:bg-hover">
            <X className="size-5" aria-hidden />
          </Link>
        </div>
      </div>

      {/* Tap zones: the left third goes back, the rest goes on. Under the content, so its buttons still work. */}
      {screen > 0 && <button type="button" aria-label="Previous screen" onClick={() => go(screen - 1)} className="absolute inset-y-0 left-0 z-0 w-1/3 cursor-w-resize" />}
      {screen < last && <button type="button" aria-label="Next screen" onClick={() => go(screen + 1)} className="absolute inset-y-0 right-0 z-0 w-2/3 cursor-e-resize" />}

      <div
        aria-live="polite"
        className={`pointer-events-none relative z-10 mx-auto flex w-full max-w-read flex-1 flex-col gap-4.5 px-6 pb-6 sm:pb-10 ${screen === 0 ? "justify-end pt-10" : "pt-3 sm:justify-center sm:pt-10"}`}
      >
        {screen === 0 && <Cover data={data} isOwner={isOwner} />}
        {screen === 1 && <Numbers data={data} isOwner={isOwner} />}
        {screen === 2 && <People data={data} isOwner={isOwner} />}
        {screen === 3 && (
          <FilmOfTheYear data={data} isOwner={isOwner} pick={pick} saving={saving} error={error} onChoose={choose} profileHref={profileHref} />
        )}
      </div>

      {screen < last ? (
        <nav aria-label="Story" className="relative z-20 mx-auto flex w-full max-w-read items-center justify-between gap-3 px-6 pb-7 sm:pb-10">
          <a href="#share" aria-label={isOwner ? "Share your year as a picture" : "The year as a picture"} className="grid size-12 place-items-center rounded-full bg-raised/70 text-ink-0 ring-1 ring-inset ring-line-input transition-colors hover:bg-hover">
            <Share className="size-5" aria-hidden />
          </a>
          <span className="flex items-center gap-3">
            {screen === 0 && <span className="text-sm text-ink-500">Tap anywhere</span>}
            <button
              type="button"
              onClick={() => go(screen + 1)}
              className="inline-flex h-12 items-center gap-1.5 rounded-full bg-inverse pl-5.5 pr-4.5 text-base font-semibold text-ink-900 transition-colors hover:bg-inverse-2"
            >
              {screen === 0 ? "Begin" : "Next"}
              <ChevronRight className="size-4" aria-hidden />
            </button>
          </span>
        </nav>
      ) : (
        <nav aria-label="Story" className="relative z-20 mx-auto flex w-full max-w-read flex-col gap-2 px-6 pb-6 sm:pb-10">
          <a href="#share" className="flex h-12.5 items-center justify-center gap-2 rounded-full bg-action text-base font-semibold text-on-action transition-colors hover:bg-action-hover">
            <Share className="size-5" aria-hidden />
            {isOwner ? "Share your year" : "See the year as a card"}
          </a>
          <Link href={profileHref} className="flex h-11.5 items-center justify-center rounded-full text-base font-medium text-ink-0 ring-1 ring-inset ring-line-input transition-colors hover:bg-hover">
            {isOwner ? "Back to you" : `Back to ${data.username}`}
          </Link>
        </nav>
      )}
    </section>
  );
}

/** "2 of 4 · The year in a few true lines", then the screen's title in the voice. */
function Head({ n, title, lead }: { n: number; title: string; lead?: string }) {
  return (
    <div className="flex flex-col gap-2.5">
      <p className="font-mono text-xs uppercase tracking-wider text-ink-500">
        {n} of {SCREENS.length} · {SCREENS[n - 1]}
      </p>
      <h2 className="text-pretty font-display text-4xl leading-tight text-ink-0 sm:text-5xl sm:leading-tight">{title}</h2>
      {lead && <p className="max-w-prose text-pretty text-base leading-normal text-ink-400">{lead}</p>}
    </div>
  );
}

/* ── 1. The year ─────────────────────────────────────────────────────────── */

/** How far down each column starts, so no two posters sit level (board RecapCover). */
const DROP = ["pt-0", "pt-16", "pt-5.5", "pt-21.5", "pt-9"];
const COLUMNS = 14;
const ROWS = 6;

/**
 * Their year's posters, tilted, running off every edge and falling into black
 * where the words are. Full strength at the top: the posters are the point.
 */
function Collage({ posters }: { posters: string[] }) {
  return (
    <div aria-hidden className="absolute inset-0 -z-10 overflow-hidden">
      <div className="absolute -left-26 -top-24 flex w-max origin-top -rotate-9 gap-2.5 sm:-left-40 sm:-top-72 max-sm:[&>*:nth-child(n+6)]:hidden">
        {Array.from({ length: COLUMNS }, (_, c) => (
          <div key={c} className={`flex flex-col gap-2.5 max-sm:[&>*:nth-child(n+5)]:hidden ${DROP[c % DROP.length]}`}>
            {Array.from({ length: ROWS }, (_, r) => {
              const p = posters[(c * 4 + r + c) % posters.length];
              // eslint-disable-next-line @next/next/no-img-element
              return <img key={r} src={getPosterUrl(p, "w185")} alt="" loading={c < 5 && r < 4 ? "eager" : "lazy"} decoding="async" className="aspect-2/3 w-28 rounded-lg bg-raised object-cover sm:w-36" />;
            })}
          </div>
        ))}
      </div>
      <div className="absolute inset-x-0 top-0 h-32 bg-linear-to-b from-page/80 to-transparent" />
      <div className="absolute inset-0 bg-linear-to-t from-page from-33% via-page/70 via-50% to-transparent to-75%" />
    </div>
  );
}

function Cover({ data, isOwner }: { data: YearInReview; isOwner: boolean }) {
  // Part-way through a year, it says up to when. The reader's day, after mount.
  const today = useToday();
  const sofar = today && today.y === data.year ? new Date(Date.UTC(today.y, today.m - 1, today.d)).toLocaleDateString("en-GB", { timeZone: "UTC", day: "numeric", month: "long" }) : null;
  return (
    <div className="flex flex-col gap-3.5">
      <p className="font-mono text-xs uppercase tracking-wider text-accent">
        {data.username} · {data.year}
        {sofar ? `, as of ${sofar}` : ""}
      </p>
      <h2 className="font-display text-6xl leading-none tracking-tight text-ink-0 sm:text-7xl sm:leading-none">
        {isOwner ? "Your" : `${data.username}'s`} {data.year} <span className="block font-normal italic">in film</span>
      </h2>
      <p className="max-w-80 text-pretty text-base leading-normal text-ink-400">
        Every poster behind this is from {isOwner ? "your" : "their"} diary this year. Four short pages, about {isOwner ? "you and the people around you" : `${data.username} and the people around them`}.
      </p>
    </div>
  );
}

/* ── 2. A few true lines ─────────────────────────────────────────────────── */

function Numbers({ data, isOwner }: { data: YearInReview; isOwner: boolean }) {
  const story = data.story;
  const you = isOwner ? "you" : "they";
  const your = isOwner ? "your" : "their";
  const caughtUp = !!story && story.catchUpDays > 0;
  const maxLive = Math.max(1, ...(story?.months.map((m) => m.live) ?? [0]));
  // The count sits on the tallest bars only; the rest are read off the shape.
  const named = new Set([...(story?.months ?? [])].map((m, i) => ({ n: m.live, i })).filter((m) => m.n > 0).sort((a, b) => b.n - a.n).slice(0, 2).map((m) => m.i));
  const genres = data.topGenres.map((g) => g.genre);
  const first = story?.firstLive ?? null;
  const latest = story?.latestLive ?? null;

  return (
    <>
      <Head
        n={2}
        title={
          caughtUp
            ? `${isOwner ? "You" : data.username} brought ${your} past in, then kept going.`
            : `${data.movies} ${data.movies === 1 ? "film" : "films"}, ${data.shows} series.`
        }
      />

      {story && (
        <figure className="flex flex-col gap-2">
          <div className="grid h-20 grid-cols-12 items-end border-b border-line-strong sm:h-28" role="img" aria-label={monthsLabel(story.months)}>
            {story.months.map((m, i) => (
              <span key={i} className="relative flex h-full flex-col items-center justify-end gap-0.75">
                {m.caughtUp > 0 && <span className="absolute bottom-0 h-full w-3.5 rounded-t-sm sm:w-6" style={{ backgroundImage: HATCH }} title={`${m.caughtUp} brought in`} />}
                {named.has(i) && <span className="relative bg-page px-0.5 font-mono text-xs leading-none text-ink-0">{m.live}</span>}
                <span className="relative w-3.5 rounded-t-sm bg-accent sm:w-6" style={{ height: `${Math.round((m.live / maxLive) * 76)}%`, minHeight: m.live ? 6 : 0 }} />
              </span>
            ))}
          </div>
          <div className="grid grid-cols-12 text-center font-mono text-xs text-ink-500" aria-hidden>
            {MONTH_INITIALS.map((l, i) => (
              <span key={i} className={story.months[i]?.live === maxLive ? "text-ink-0" : ""}>
                {l}
              </span>
            ))}
          </div>
          <figcaption className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-400">
            {caughtUp && (
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block size-2.5 rounded-xs" style={{ backgroundImage: HATCH }} aria-hidden /> Catching up on {your} past
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block size-2.5 rounded-xs bg-accent" aria-hidden /> Logged as {you} watched
            </span>
          </figcaption>
        </figure>
      )}

      <dl className="flex flex-col">
        {story && story.asWatched > 0 && (
          <Line big={story.asWatched.toLocaleString("en-GB")}>
            logged as {you} watched{caughtUp ? `, outside the ${story.catchUpDays} ${story.catchUpDays === 1 ? "day" : "days"} ${you} caught up on ${story.caughtUp.toLocaleString("en-GB")} from ${your} past` : ""}.
          </Line>
        )}
        {story?.busiestLiveMonth && (
          <Line big={story.busiestLiveMonth.month}>
            {story.busiestLiveMonth.count} logged as {you} watched, {your} most in a month.
          </Line>
        )}
        {genres.length > 0 && (
          <Line big={genres[0]}>
            {genres.length > 1 ? `first, then ${andWords(genres.slice(1, 5))}, across ${your} ${data.year} diary.` : `more than anything else, across ${your} ${data.year} diary.`}
          </Line>
        )}
        {first && latest && first.itemId !== latest.itemId && (
          <div className="flex flex-col gap-2 border-t border-line-strong pt-3">
            <div aria-hidden className="flex items-center gap-2.5 font-mono text-xs uppercase text-ink-400">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={getPosterUrl(first.imageUrl, "w92")} alt="" decoding="async" className="aspect-2/3 w-10 shrink-0 rounded-sm bg-raised object-cover" />
              {shortDate(first.on)}
              <span className="min-w-3 flex-1 border-t border-dashed border-line-input" />
              {shortDate(latest.on)}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={getPosterUrl(latest.imageUrl, "w92")} alt="" decoding="async" className="aspect-2/3 w-10 shrink-0 rounded-sm bg-raised object-cover outline-2 outline-offset-2 outline-accent" />
            </div>
            <dt className="sr-only">First and latest</dt>
            <dd className="text-pretty text-sm leading-snug text-ink-400">
              The first {you} logged as {you} watched: <span className="text-ink-0">{first.itemName}</span>. The latest: <span className="text-ink-0">{latest.itemName}</span>.
            </dd>
          </div>
        )}
      </dl>
    </>
  );
}

/** One line of the year: the thing itself, large, and what it means beside it. */
function Line({ big, children }: { big: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline gap-3.5 border-t border-line-strong py-2.5">
      <dt className="w-32 shrink-0 break-words font-display text-3xl font-medium leading-tight text-ink-0 sm:w-44">{big}</dt>
      <dd className="min-w-0 text-pretty text-sm leading-snug text-ink-400 sm:text-base">{children}</dd>
    </div>
  );
}

const andWords = (w: string[]) => (w.length < 2 ? w[0] ?? "" : `${w.slice(0, -1).join(", ")} and ${w[w.length - 1]}`);

/* ── 3. Who was in the room ──────────────────────────────────────────────── */

/** Five seats: whose year it is in the middle, the people they named on either side, and the rest empty. */
function Seats({ me, people }: { me: { name: string; avatarUrl: string | null }; people: { name: string; avatarUrl: string | null }[] }) {
  // Filled from the middle out: beside them first, then the ends.
  const at: Record<number, (typeof people)[number] | undefined> = { 1: people[0], 3: people[1], 0: people[2], 4: people[3] };
  return (
    <div aria-hidden className="flex gap-2 self-center border-b border-line-strong pb-1.5">
      {[0, 1, 2, 3, 4].map((i) => {
        const who = i === 2 ? me : at[i];
        return (
          <span key={i} className={`grid h-10 w-12.5 place-items-center rounded-t-card rounded-b-media border ${who ? "border-line-input bg-raised" : "border-dashed border-line-input"}`}>
            {who && <Avatar src={who.avatarUrl} name={who.name} size={26} />}
          </span>
        );
      })}
    </div>
  );
}

const personCard = "pointer-events-auto flex items-start gap-3 rounded-card bg-raised p-3.5 text-ink-0 ring-1 ring-inset ring-line-strong";

function People({ data, isOwner }: { data: YearInReview; isOwner: boolean }) {
  const people = data.watchedWith.map((p) => ({ ...p, label: p.username ?? p.name ?? "someone" }));
  const shared = data.sharedWith;
  return (
    <>
      <Head
        n={3}
        title="Who was in the room?"
        lead={
          people.length
            ? undefined
            : isOwner
              ? `Your ${data.year} diary doesn't say: nobody is named on it.${shared ? " Your people were close, though." : ""}`
              : `${data.username} didn't log who they watched with this year.`
        }
      />
      <figure className="flex flex-col items-center gap-2">
        <Seats me={{ name: data.username, avatarUrl: data.avatarUrl }} people={people.slice(0, 4).map((p) => ({ name: p.label, avatarUrl: p.avatarUrl }))} />
        <figcaption className="font-mono text-xs uppercase tracking-wider text-ink-500">
          {people.length ? andWords([isOwner ? "You" : data.username, ...people.slice(0, 4).map((p) => p.label), ...(people.length > 4 ? ["others"] : [])]) : `Just ${isOwner ? "you" : data.username}, on paper`}
        </figcaption>
      </figure>

      <ul className="flex flex-col gap-2.5">
        {people.slice(0, 4).map((p) => (
          <li key={p.label} className={personCard}>
            <Avatar src={p.avatarUrl} name={p.label} size={36} />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-pretty text-sm leading-snug">
                <strong className="font-semibold">{p.label}</strong> {p.count === 1 ? "once" : `${p.count} times`}
                {p.exampleTitle ? (p.count === 1 ? <>, for {p.exampleTitle}</> : <>, {p.exampleTitle} among them</>) : ""}.
              </span>
              {isOwner && p.username && (
                <Link href={`/app/people/${encodeURIComponent(p.username)}`} className="inline-flex min-h-8 items-center self-start text-sm font-medium text-accent">
                  Open {p.username}&apos;s room
                </Link>
              )}
            </span>
          </li>
        ))}
        {shared && (
          <li className={personCard}>
            <Avatar src={shared.avatarUrl} name={shared.username} size={36} />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-pretty text-sm leading-snug">
                {isOwner ? "You" : data.username} and <strong className="font-semibold">{shared.username}</strong> both watched {shared.count} of the same {shared.count === 1 ? "title" : "titles"} this year
                {shared.exampleTitle ? `, ${shared.exampleTitle} among them` : ""}.
              </span>
              {isOwner && (
                <Link href={`/app/people/${encodeURIComponent(shared.username)}`} className="inline-flex min-h-8 items-center self-start text-sm font-medium text-accent">
                  Open {shared.username}&apos;s room
                </Link>
              )}
            </span>
          </li>
        )}
      </ul>

      {isOwner && people.length === 0 && (
        <div className="flex flex-col gap-2 rounded-card border border-dashed border-line-input p-4">
          <p className="text-pretty font-display text-xl leading-tight text-ink-0">Next year, log who you watched with and this page fills with them.</p>
          <Link href="/app/people" className="pointer-events-auto inline-flex min-h-11 items-center self-start text-sm font-medium text-accent">
            Find your people
          </Link>
        </div>
      )}
    </>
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
  const [more, setMore] = useState(false);
  // The rest of the year they could choose from, once they ask.
  const others = data.posterPool.filter((f) => !candidates.slice(0, 4).some((c) => c.itemId === f.itemId && c.itemType === f.itemType));
  // A choice made from the longer list stays in sight when it closes.
  const lead = candidates.slice(0, 4);
  const shown = more ? [...lead, ...others] : lead;

  if (!isOwner) {
    return (
      <>
        <Head n={4} title={`${data.username}'s film of ${data.year}`} lead={pick ? undefined : "They haven't chosen one."} />
        {pick && (
          <Link href={titlePath(pick.itemType, pick.itemId, pick.itemName)} className="pointer-events-auto flex items-end gap-5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={getPosterUrl(pick.imageUrl, "w342")} alt="" className="aspect-2/3 w-40 rounded-lg object-cover" />
            <span className="font-display text-3xl leading-tight text-ink-0">{pick.itemName}</span>
          </Link>
        )}
        <span className="flex flex-wrap gap-x-5">
          <Link href={profileHref} className="pointer-events-auto inline-flex min-h-11 items-center text-sm font-medium text-accent">
            See what else they watched
          </Link>
          <a href="#card" className="pointer-events-auto inline-flex min-h-11 items-center text-sm font-medium text-accent">
            Their year card
          </a>
        </span>
      </>
    );
  }

  return (
    <>
      <Head n={4} title="Your film of the year?" lead="We don't pick it for you. These are from what you logged as you watched. Tap the one that stayed with you." />
      {shown.length > 0 ? (
        <div className="flex flex-col gap-1">
          <ul aria-label="Choose your film of the year" className="grid grid-cols-4 gap-x-2 gap-y-4 pt-1">
            {shown.map((f) => {
              const key = `${f.itemType}:${f.itemId}`;
              const chosen = pick?.itemId === f.itemId && pick?.itemType === f.itemType;
              return (
                <li key={key} className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onChoose(f)}
                    aria-pressed={chosen}
                    disabled={saving !== null}
                    className="pointer-events-auto relative flex w-full flex-col gap-2 rounded-lg text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={getPosterUrl(f.imageUrl, "w185")}
                      alt=""
                      decoding="async"
                      className={`aspect-2/3 w-full rounded-lg object-cover transition-opacity ${chosen ? "outline-2 outline-offset-2 outline-accent" : pick ? "opacity-70 hover:opacity-100" : ""}`}
                    />
                    {chosen && (
                      <span className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-action text-on-action ring-2 ring-page">
                        <Check className="size-3.5" strokeWidth={3} aria-hidden />
                      </span>
                    )}
                    <span className={`line-clamp-2 break-words text-xs font-semibold leading-tight ${chosen ? "text-ink-0" : "text-ink-400"}`}>{f.itemName}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {others.length > 0 && (
            <button type="button" aria-expanded={more} onClick={() => setMore((m) => !m)} className="pointer-events-auto inline-flex min-h-11 items-center self-start text-sm font-medium text-accent">
              {more ? "Show fewer" : `Choose another from your ${data.year} diary`}
            </button>
          )}
        </div>
      ) : (
        <p className="text-base text-ink-400">Log a few films as you watch them and they&apos;ll show up here to choose from.</p>
      )}

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <p className="sr-only" role="status">
        {!error && pick ? `${pick.itemName} is your film of ${data.year}.` : ""}
      </p>

      {pick && (
        <div className="flex flex-col gap-2">
          <p className="flex items-baseline justify-between gap-3">
            <span className="font-mono text-xs uppercase tracking-wider text-ink-500">Your film, on paper</span>
            <span className="text-xs text-ink-500">Changes as you choose</span>
          </p>
          <div className="flex gap-3.5 rounded-card bg-inverse p-3.5 text-ink-900">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={getPosterUrl(pick.imageUrl, "w185")} alt="" decoding="async" className="aspect-2/3 w-23 shrink-0 rounded-lg object-cover" />
            <span className="flex min-w-0 flex-1 flex-col gap-1.5">
              <span className="font-mono text-xs uppercase tracking-wider">
                {data.username} · {data.year} in film
              </span>
              <span className="text-xs">My film of the year</span>
              <span className="line-clamp-3 font-display text-2xl font-medium leading-none">{pick.itemName}</span>
              {data.story && data.story.asWatched > 0 && (
                <span className="text-pretty text-xs leading-snug">
                  {data.story.catchUpDays > 0 ? "Brought my past in, then kept going. " : ""}
                  {data.story.asWatched.toLocaleString("en-GB")} logged as I watched.
                </span>
              )}
              <span className="mt-auto self-end font-display text-sm font-medium">letsee</span>
            </span>
          </div>
        </div>
      )}
      <a href="#card" className="pointer-events-auto inline-flex min-h-11 items-center self-start text-sm font-medium text-accent">
        See your year card
      </a>
    </>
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
