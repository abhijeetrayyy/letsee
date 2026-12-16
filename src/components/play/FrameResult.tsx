"use client";

import toast from "react-hot-toast";
import { ArrowRight, BookOpen, Check, ChevronRight, Copy, X } from "lucide-react";
import Link from "@components/ui/AppLink";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { useMediaInteraction } from "@/app/contextAPI/MediaInteractionProvider";
import { dayShort } from "@/lib/play/date";
import { faceUrl, posterUrl, stillUrl } from "@/lib/play/images";
import { shareText, type FrameState } from "@/lib/play/frame";
import { CLUE_NAMES, frameDid, frameHeading, gaveItAway, missLine } from "@/lib/play/copy";
import { linkTo } from "@/lib/play/send";
import { usePuzzleDay } from "@/lib/play/puzzles";
import { useRoomPeople } from "@/lib/play/people";
import type { useDayResults } from "@/lib/play/results";
import type { FramePuzzle, PuzzleFilm } from "@/lib/play/types";
import { titlePath } from "@/utils/urls";
import { FrameStill, PeopleDid, Squares } from "./parts";
import { TellButton } from "./Tell";

const runtime = (m: number | null) => (m ? `${Math.floor(m / 60)}h ${m % 60}m` : null);

/**
 * The answer, and how your people did (board FrameResult). The card for a
 * room carries squares and a line, never the title. Tell and Nudge each send
 * one plain message, when pressed.
 */
export default function FrameResult({
  day,
  puzzle,
  pool,
  state,
  me,
  results,
}: {
  day: string;
  puzzle: FramePuzzle;
  pool: PuzzleFilm[];
  state: FrameState;
  me: string | null;
  results: ReturnType<typeof useDayResults>;
}) {
  const { user } = useAuth();
  const { getStatus } = useMediaInteraction();
  const { chain } = usePuzzleDay(day);
  const roomPeople = useRoomPeople(me, true);
  const titles = new Map(pool.map((f) => [f.id, f.title]));
  const misses = state.wrong.map((w) => titles.get(w.id) ?? "that one");
  const { theirs } = results.forGame("frame");
  const played = new Set(theirs.map((t) => t.person.id));
  // Only when results can be read: before migration 130 everyone would look as if they hadn't played.
  const notYet = results.available ? roomPeople.filter((p) => !played.has(p.id)).slice(0, 3) : [];
  const tellTarget = theirs[0]?.person ?? roomPeople[0] ?? null;
  const film = puzzle.film;
  const watched = getStatus(String(film.id), "movie") === "watched";
  const username = user?.username ?? null;
  const card = shareText(dayShort(day), state, username ?? "I", linkTo("/app/play/frame"));
  const theirScore = theirs.find((t) => t.person.id === tellTarget?.id)?.score ?? null;
  const tellText = `${state.solvedAt ? `I got today's Frame of the day on clue ${state.solvedAt}.` : "Today's Frame of the day got away from me."} ${
    theirScore === null ? "Your turn:" : `Saw you ${frameDid(theirScore)}.`
  }`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(card);
      toast.success("Copied. Paste it in any room.");
    } catch {
      toast.error("Couldn't copy from here.");
    }
  };

  return (
    <div className="pb-28">
      {/* The answer, lit by its own still. */}
      <header className="relative isolate overflow-hidden">
        <div aria-hidden className="absolute inset-0 -z-10">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={stillUrl(puzzle.still)} alt="" className="h-full w-full object-cover opacity-60" />
          <div className="absolute inset-0 bg-linear-to-b from-page/30 via-page/50 to-page" />
        </div>
        <div className="mx-auto max-w-app px-4 pb-8 pt-3 sm:px-6 sm:pb-12 lg:px-8">
          <div className="flex items-center gap-2">
            <Link href="/app/play" aria-label="Close and go back to Play" className="-ml-2 inline-flex size-11 items-center justify-center rounded-full text-ink-0 transition-colors hover:bg-hover">
              <X className="size-5" aria-hidden />
            </Link>
            <span className="font-mono text-xs uppercase tracking-wider text-ink-300">Frame of the day · {dayShort(day)}</span>
          </div>
          <div className="mt-16 flex items-end gap-4 sm:mt-28 sm:gap-6">
            {film.poster && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={posterUrl(film.poster, "w185") ?? ""} alt="" className="aspect-2/3 w-20 shrink-0 rounded-media object-cover ring-1 ring-inset ring-line-strong sm:w-28" />
            )}
            <div className="min-w-0">
              <p className="font-mono text-xs uppercase tracking-wider text-accent">It was</p>
              <h1 className="mt-1 text-3xl leading-tight text-ink-0 sm:text-5xl">{film.title}</h1>
              <p className="mt-1 text-sm text-ink-300">{[film.year, film.director, runtime(film.runtime)].filter(Boolean).join(" · ")}</p>
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-app gap-10 px-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-14 lg:px-8">
        <div className="flex min-w-0 flex-col gap-10">
          <section aria-labelledby="frame-verdict">
            <h2 id="frame-verdict" className="text-3xl text-ink-0">
              {frameHeading(state.solvedAt)}
            </h2>
            <p className="mt-2 max-w-prose text-base text-ink-400">
              {state.solvedAt
                ? `${misses.length ? `${missLine(misses)} ` : ""}${gaveItAway(state.solvedAt)}`
                : misses.length
                  ? `${missLine(misses)} That happens. Tomorrow is a new frame.`
                  : "That happens. Tomorrow is a new frame."}
            </p>
          </section>

          <section aria-label="The five clues">
            <ol className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-5 sm:overflow-visible sm:px-0">
              {[1, 2, 3, 4, 5].map((n) => {
                const miss = state.wrong.find((w) => w.at === n);
                const got = state.solvedAt === n;
                const label = got ? "Got it" : miss ? titles.get(miss.id) ?? "" : n === 4 ? puzzle.face.name : CLUE_NAMES[n - 1];
                return (
                  <li key={n} className="flex w-32 shrink-0 snap-start flex-col gap-2 sm:w-auto">
                    <div className={`relative aspect-4/5 overflow-hidden rounded-card bg-raised ${got ? "ring-2 ring-action" : "ring-1 ring-inset ring-line-strong"}`}>
                      {n <= 2 && (
                        <FrameStill puzzle={puzzle} cropped={n === 1} fill alt={n === 1 ? "Clue 1, the tight crop" : "Clue 2, the whole frame"} />
                      )}
                      {n === 3 && (
                        <div className="flex h-full flex-col justify-end gap-1 p-3">
                          <span className="font-mono text-2xl text-ink-0">{puzzle.film.year}</span>
                          <span className="text-xs text-ink-400">{puzzle.genres.join(", ")}</span>
                        </div>
                      )}
                      {n === 4 && (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img src={faceUrl(puzzle.face.profile) ?? ""} alt={`Clue 4: ${puzzle.face.name}${puzzle.face.character ? `, who plays ${puzzle.face.character}` : ""}`} loading="lazy" className="h-full w-full object-cover" />
                      )}
                      {n === 5 && (
                        <div className="flex h-full items-end p-3">
                          <span className="font-display text-base italic leading-snug text-ink-0">{puzzle.tagline}</span>
                        </div>
                      )}
                    </div>
                    <span className={`flex items-center gap-1.5 text-xs ${got ? "font-semibold text-accent" : "text-ink-400"}`}>
                      {got && <Check className="size-3.5 shrink-0" aria-hidden />}
                      {miss && <X className="size-3.5 shrink-0" aria-hidden />}
                      <span className={`truncate ${miss ? "line-through" : ""}`}>{label}</span>
                    </span>
                  </li>
                );
              })}
            </ol>
          </section>

          <section aria-labelledby="frame-people">
            <h2 id="frame-people" className="text-2xl text-ink-0">
              How your people did
            </h2>
            <div className="mt-4 flex flex-col gap-4">
              {!me ? (
                <p className="text-base text-ink-400">
                  <Link href={`/login?next=${encodeURIComponent("/app/play/frame")}`} className="font-medium text-accent underline decoration-line-input underline-offset-4">
                    Sign in
                  </Link>{" "}
                  to see how your people did, and to keep your result for them.
                </p>
              ) : (
                <>
                  <PeopleDid rows={theirs} line={frameDid} label="How your people did today" />
                  {results.available && !theirs.length && <p className="text-base text-ink-400">None of your people have played today&apos;s frame yet.</p>}
                  {notYet.length > 0 && (
                    <ul aria-label="Not played yet" className="flex flex-col gap-2">
                      {notYet.map((p) => (
                        <li key={p.id} className="flex flex-wrap items-center justify-between gap-3">
                          <span className="text-sm text-ink-400">
                            <span className="font-semibold text-ink-0">{p.username}</span> hasn&apos;t played yet. Open till midnight.
                          </span>
                          <TellButton me={me} person={p} verb="Nudge" text="Today's Frame of the day is open till midnight. No spoilers from me:" path="/app/play/frame" />
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </div>
          </section>

          <section aria-label="In your diary" className="flex flex-wrap items-center justify-between gap-4 rounded-card bg-raised p-5 ring-1 ring-inset ring-line-strong">
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-sm font-semibold text-ink-0">
                <BookOpen className="size-4" aria-hidden />
                {watched ? "In your diary" : film.title}
              </p>
              <p className="mt-1 text-sm text-ink-400">{watched ? "You've marked it watched. Seen it again lately?" : "Seen it? Log it from its page, or save it for later."}</p>
            </div>
            <Link href={titlePath("movie", film.id, film.title)} className="btn-secondary min-h-11 px-5">
              Open {film.title}
              <ChevronRight className="size-4" aria-hidden />
            </Link>
          </section>
        </div>

        <aside className="flex flex-col gap-6">
          <section aria-labelledby="frame-card" className="rounded-card bg-raised p-5 ring-1 ring-inset ring-line-strong">
            <h2 id="frame-card" className="font-mono text-xs uppercase tracking-wider text-ink-400">
              Frame of the day · {dayShort(day)}
            </h2>
            <div className="mt-4">
              <Squares state={state} />
            </div>
            <p className="mt-4 text-base font-semibold text-ink-0">{state.solvedAt ? `${username ?? "You"} got it on clue ${state.solvedAt}` : `${username ?? "You"} used all five clues`}</p>
            <p className="mt-1 text-xs text-ink-500">No title on the card, so nobody gets spoiled.</p>
            <button type="button" onClick={() => void copy()} className="btn-secondary mt-4 min-h-11 px-5">
              <Copy className="size-4" aria-hidden />
              Copy your card
            </button>
          </section>

          {chain && (
            <Link href="/app/play/chain" className="group flex items-center gap-4 rounded-card bg-raised p-4 ring-1 ring-inset ring-line-strong transition-colors hover:bg-hover">
              <span aria-hidden className="flex shrink-0 items-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={faceUrl(chain.from.profile) ?? ""} alt="" loading="lazy" className="size-11 rounded-full object-cover ring-2 ring-raised" />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={faceUrl(chain.to.profile) ?? ""} alt="" loading="lazy" className="-ml-3 size-11 rounded-full object-cover ring-2 ring-raised" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold text-ink-0">Play Cast chain</span>
                <span className="block truncate text-sm text-ink-400">
                  Today: {chain.from.name} to {chain.to.name}
                </span>
              </span>
              <ArrowRight className="size-4 shrink-0 text-ink-400" aria-hidden />
            </Link>
          )}
        </aside>
      </div>

      {/* The way on, held at the bottom: back to Play, or tell someone. */}
      <div className="pin-above-tabs mt-10 border-t border-line bg-page/95">
        <div className="mx-auto flex max-w-app items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <Link href="/app/play" className="btn-ghost min-h-11 px-4">
            Back to Play
          </Link>
          {me && tellTarget && <TellButton me={me} person={tellTarget} verb="Tell" text={tellText} path="/app/play/frame" primary />}
        </div>
      </div>
    </div>
  );
}
