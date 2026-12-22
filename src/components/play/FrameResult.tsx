"use client";

import toast from "react-hot-toast";
import { Check, ChevronRight, Copy, Pencil, X } from "lucide-react";
import Link from "@components/ui/AppLink";
import { useDetails } from "@components/ds/LogItButton";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { useMediaInteraction } from "@/app/contextAPI/MediaInteractionProvider";
import { dayShort } from "@/lib/play/date";
import { faceUrl, posterUrl, stillUrl } from "@/lib/play/images";
import { shareText, type FrameState } from "@/lib/play/frame";
import { CLUE_TAGS, frameDid, frameHeading, gaveItAway, missLine } from "@/lib/play/copy";
import { linkTo } from "@/lib/play/send";
import { usePuzzleDay } from "@/lib/play/puzzles";
import { useRoomPeople } from "@/lib/play/people";
import type { useDayResults } from "@/lib/play/results";
import type { FramePuzzle, PuzzleFilm } from "@/lib/play/types";
import { titlePath } from "@/utils/urls";
import { CloseGame, FACE, FrameStill, GameFoot, OnFilm, PaperSquares, PeopleList } from "./parts";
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
  // Opening the log writes nothing; it is saved from its own screen.
  const log = useDetails({ itemId: String(film.id), itemType: "movie", itemName: film.title, imageUrl: posterUrl(film.poster, "w342") });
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

  const needed = state.solvedAt ?? 5;
  const panel = "rounded-card border border-line-strong bg-raised";

  return (
    <div className="flex flex-1 flex-col">
      {/* The answer, on its own still, which runs up under the bar. */}
      <header className="relative isolate -mt-14 flex min-h-75 flex-col overflow-hidden pt-14 md:-mt-shell-bar md:pt-shell-bar lg:min-h-125">
        <div aria-hidden className="absolute inset-0 -z-10">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={stillUrl(puzzle.still)} alt="" className="h-full w-full object-cover" />
          <div className="absolute inset-0 bg-linear-to-t from-page from-4% via-page/55 via-42% to-transparent to-80%" />
          <div className="absolute inset-x-0 top-0 h-28 bg-linear-to-b from-page/70 to-transparent" />
        </div>
        <div className="mx-auto flex w-full max-w-app flex-1 flex-col px-gutter pb-4 lg:pb-8">
          <div className="flex min-h-14 items-center justify-between gap-3">
            <CloseGame className="-ml-2 bg-page/70" />
            <OnFilm mono className="ml-auto">
              Frame of the day · {dayShort(day)}
            </OnFilm>
          </div>
          <div className="mt-auto flex items-end gap-3.5 pt-6 lg:gap-6">
            {film.poster && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={posterUrl(film.poster, "w342") ?? ""} alt="" className="aspect-2/3 w-16 shrink-0 rounded-media object-cover shadow-2xl lg:w-32" />
            )}
            <div className="min-w-0">
              <p className="font-mono text-xs uppercase tracking-wider text-ink-400">It was</p>
              <h1 className="mt-0.5 text-3xl leading-none text-ink-0 lg:mt-2 lg:text-6xl">
                <Link href={titlePath("movie", film.id, film.title)} className="hover:underline hover:decoration-line-input hover:decoration-1 hover:underline-offset-4">
                  {film.title}
                </Link>
              </h1>
              <p className="mt-1 text-sm text-ink-400 lg:mt-3 lg:text-base">{[film.year, film.director, runtime(film.runtime)].filter(Boolean).join(" · ")}</p>
            </div>
          </div>
        </div>
      </header>

      {/* Two columns on a wide screen; on a phone one, in the board's order. */}
      <div className="mx-auto flex w-full max-w-app flex-1 flex-col gap-7 px-gutter pb-10 pt-5 lg:grid lg:grid-cols-[minmax(0,1fr)_26rem] lg:items-start lg:gap-14 lg:pt-10">
        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-10">
          <section aria-labelledby="frame-verdict" className="order-1">
            <h2 id="frame-verdict" className="text-4xl leading-tight text-ink-0">
              {frameHeading(state.solvedAt)}
            </h2>
            <p className="mt-1.5 max-w-read text-pretty text-base text-ink-400">
              {state.solvedAt
                ? `${misses.length ? `${missLine(misses)} ` : ""}${gaveItAway(state.solvedAt)}`
                : misses.length
                  ? `${missLine(misses)} That happens. Tomorrow is a new frame.`
                  : "That happens. Tomorrow is a new frame."}
            </p>
          </section>

          <section aria-label="The five clues" className="order-2">
            <ol className="grid grid-cols-5 gap-2 lg:gap-4">
              {[1, 2, 3, 4, 5].map((n) => {
                const miss = state.wrong.find((w) => w.at === n);
                const got = state.solvedAt === n;
                const label = got ? "Got it" : miss ? (titles.get(miss.id) ?? "") : n === 4 ? puzzle.face.name : CLUE_TAGS[n - 1];
                return (
                  <li key={n} className="flex min-w-0 flex-col gap-1.5 lg:gap-2">
                    <div className={`relative aspect-3/4 overflow-hidden rounded-control bg-raised ${n > needed ? "opacity-60" : ""}`}>
                      {n <= 2 && <FrameStill puzzle={puzzle} cropped={n === 1} fill alt={n === 1 ? "Clue 1, the tight crop" : "Clue 2, the whole frame"} />}
                      {n === 3 && (
                        <div className="flex h-full flex-col items-center justify-center gap-0.5 px-1 text-center lg:gap-1.5 lg:px-3">
                          <span className="font-display text-xl leading-none text-ink-0 lg:text-4xl">{puzzle.film.year}</span>
                          <span className="line-clamp-3 text-xs leading-tight text-ink-400 lg:text-sm">{puzzle.genres.slice(0, 2).map((g, i) => (i ? g.toLowerCase() : g)).join(", ")}</span>
                        </div>
                      )}
                      {n === 4 && (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img src={faceUrl(puzzle.face.profile) ?? ""} alt={`Clue 4: ${puzzle.face.name}${puzzle.face.character ? `, who plays ${puzzle.face.character}` : ""}`} className={`h-full w-full ${FACE}`} />
                      )}
                      {n === 5 && (
                        <div className="grid h-full place-items-center p-1.5 text-center lg:p-4">
                          <span className="line-clamp-5 font-display text-sm italic leading-none text-ink-0 lg:line-clamp-none lg:text-xl lg:leading-tight">{puzzle.tagline}</span>
                        </div>
                      )}
                      <span aria-hidden className={`pointer-events-none absolute inset-0 rounded-control ${got ? "border-2 border-action" : n === 3 || n === 5 ? "border border-line-strong" : ""}`} />
                    </div>
                    <span className={`flex items-center gap-0.75 text-xs lg:text-sm ${got ? "font-semibold text-accent" : "text-ink-500"}`}>
                      {got && <Check className="size-3 shrink-0" strokeWidth={3} aria-hidden />}
                      {miss && <X className="size-3 shrink-0" strokeWidth={3} aria-hidden />}
                      <span className={`truncate ${miss ? "line-through" : ""}`}>{label}</span>
                    </span>
                  </li>
                );
              })}
            </ol>
          </section>

          <section aria-labelledby="frame-people" className="order-4">
            <h2 id="frame-people" className="text-2xl text-ink-0">
              How your people did
            </h2>
            <div className="mt-3">
              {!me ? (
                <p className="text-base text-ink-400">
                  <Link href={`/login?next=${encodeURIComponent("/app/play/frame")}`} className="font-medium text-accent underline decoration-line-input underline-offset-4">
                    Sign in
                  </Link>{" "}
                  to see how your people did, and to keep your result for them.
                </p>
              ) : (
                <>
                  <PeopleList
                    rows={theirs}
                    waiting={notYet}
                    line={frameDid}
                    label="How your people did today"
                    clues
                    stacked
                    aside={(p) => (
                      <TellButton me={me} person={p} verb="Nudge" text="Today's Frame of the day is open till midnight. No spoilers from me:" path="/app/play/frame" className="min-h-11 max-w-40 shrink-0 px-3.5 text-sm" />
                    )}
                  />
                  {results.available && !theirs.length && !notYet.length && <p className="text-base text-ink-400">None of your people have played today&apos;s frame yet.</p>}
                </>
              )}
            </div>
          </section>
        </div>

        <aside className="contents lg:flex lg:flex-col lg:gap-5">
          {/* The card for a room: printed on paper, torn off to copy. */}
          <section aria-label="Your card for the room" className="order-3 flex overflow-hidden rounded-card bg-inverse text-ink-900">
            <div className="flex min-w-0 flex-1 flex-col gap-2.5 py-3.5 pl-4 pr-3.5 lg:py-5 lg:pl-5">
              <p className="font-mono text-xs uppercase tracking-wider text-ink-900/70">Frame of the day · {dayShort(day)}</p>
              <PaperSquares state={state} />
              <p className="font-display text-xl leading-tight">{state.solvedAt ? `${username ?? "You"} got it on clue ${state.solvedAt}` : `${username ?? "You"} used all five clues`}</p>
              <p className="text-xs text-ink-900/70">No title on the card, so nobody gets spoiled.</p>
            </div>
            <div className="flex w-22 shrink-0 flex-col items-center justify-center gap-2 border-l-2 border-dashed border-line-lighter">
              <button
                type="button"
                onClick={() => void copy()}
                aria-label="Copy your card"
                className="grid size-12 place-items-center rounded-full border border-line-lighter bg-inverse transition-colors hover:bg-inverse-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-900"
              >
                <Copy className="size-4.5" aria-hidden />
              </button>
              <span aria-hidden className="text-xs text-ink-900/70">
                Copy
              </span>
            </div>
          </section>

          <section aria-label="Your diary" className={`order-5 flex items-center justify-between gap-3 px-4 py-3.5 ${panel}`}>
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-base font-semibold text-ink-0">
                {watched && <Check className="size-4 shrink-0 text-accent" strokeWidth={2.5} aria-hidden />}
                {watched ? "You've seen it" : "Seen it?"}
              </p>
              <p className="text-pretty text-sm text-ink-400">{watched ? "You've marked it watched. Seen it again lately?" : `Put ${film.title} in your diary.`}</p>
            </div>
            {me ? (
              <button type="button" onClick={() => log.open(null, { again: watched })} aria-haspopup="dialog" className="btn-secondary min-h-11 shrink-0 px-4 text-sm">
                <Pencil className="size-4" aria-hidden />
                {watched ? "Log a rewatch" : "Log it"}
              </button>
            ) : (
              <Link href={titlePath("movie", film.id, film.title)} className="btn-secondary min-h-11 shrink-0 px-4 text-sm">
                Open its page
              </Link>
            )}
          </section>

          {chain && (
            <Link href="/app/play/chain" className={`order-6 flex items-center gap-3.5 px-4 py-3.5 transition-colors hover:bg-hover ${panel}`}>
              <span aria-hidden className="flex shrink-0 items-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={faceUrl(chain.from.profile) ?? ""} alt="" loading="lazy" className={`size-10 rounded-full ${FACE}`} />
                <span className="w-4.5 border-t-2 border-dashed border-line-input" />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={faceUrl(chain.to.profile) ?? ""} alt="" loading="lazy" className={`size-10 rounded-full ${FACE}`} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold text-ink-0">Play Cast chain</span>
                <span className="block text-sm text-ink-400">
                  Today: {chain.from.name} to {chain.to.name}
                </span>
              </span>
              <ChevronRight className="size-4.5 shrink-0 text-ink-0" aria-hidden />
            </Link>
          )}
        </aside>
      </div>

      {/* The way on, held at the bottom: back to Play, or tell someone. */}
      <GameFoot clear={!!me}>
        <Link href="/app/play" className="btn-secondary h-12.5 shrink-0 px-4.5 text-sm">
          Back to Play
        </Link>
        {me && tellTarget && <TellButton me={me} person={tellTarget} verb="Tell" text={tellText} path="/app/play/frame" primary className="h-12.5 min-w-0 flex-1 px-5 text-base sm:max-w-72" />}
      </GameFoot>
      {log.sheet}
    </div>
  );
}
