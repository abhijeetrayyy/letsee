"use client";

import { useState } from "react";
import { ChevronRight, Lock, Search } from "lucide-react";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { useLocalDay } from "@/lib/play/date";
import { usePuzzleDay } from "@/lib/play/puzzles";
import { useStored } from "@/lib/play/store";
import { saveResult, useDayResults } from "@/lib/play/results";
import { faceUrl } from "@/lib/play/images";
import { FRAME_START, cluesShown, frameDone, frameScore, guessFrame, nextClue, stateFromScore, suggestions, type FrameState } from "@/lib/play/frame";
import { clueLine, missLine } from "@/lib/play/copy";
import type { FramePuzzle, PuzzleFilm } from "@/lib/play/types";
import { ClueTrack, FACE, FrameStill, GameHeader, NoPuzzle } from "./parts";
import FrameResult from "./FrameResult";

/**
 * Frame of the day (boards FramePlay, FrameResult). The puzzle is static
 * (lib/play/puzzles.ts); the round in progress lives on the device; the
 * finished score is written once, under RLS, and is what your people see.
 */
export default function FrameGame() {
  const day = useLocalDay();
  const { user } = useAuth();
  const me = user?.id ?? null;
  const { frame, pool, loading, failed } = usePuzzleDay(day);
  const results = useDayResults(day, me);
  const [stored, setStored] = useStored<FrameState>(day ? `play:frame:${day}` : null, FRAME_START);
  // Finished on another device: the kept score stands in for the round.
  const mine = results.forGame("frame").mine;
  const state = !frameDone(stored) && mine ? stateFromScore(mine.score) : stored;

  const update = (next: FrameState) => {
    if (next === state) return;
    setStored(next);
    if (frameDone(state) || !frameDone(next)) return;
    // The answer opens at the top, where its title is.
    window.scrollTo({ top: 0, behavior: "instant" });
    if (me && day) {
      void saveResult(me, "frame", day, frameScore(next)).then((ok) => {
        if (ok) void results.refresh();
      });
    }
  };

  return (
    <div data-theme="dark" data-film-top data-film-page className="flex min-h-screen flex-col bg-page text-ink-300">
      {!day || loading ? (
        <div className="mx-auto w-full max-w-app px-gutter">
          <GameHeader title="Frame of the day" day={day} />
          <div className="h-7.5" aria-hidden />
          <div className="mt-10 aspect-video w-full rounded-control bg-raised lg:w-2/3" aria-hidden />
          <p className="sr-only" role="status">
            Loading today&apos;s frame
          </p>
        </div>
      ) : !frame ? (
        <div className="mx-auto w-full max-w-app px-gutter">
          <GameHeader title="Frame of the day" day={day} />
          <NoPuzzle failed={failed} />
        </div>
      ) : frameDone(state) ? (
        <FrameResult day={day} puzzle={frame} pool={pool} state={state} me={me} results={results} />
      ) : (
        <Playing day={day} puzzle={frame} pool={pool} state={state} onChange={update} others={results.forGame("frame").theirs} signedIn={!!me} />
      )}
    </div>
  );
}

function Playing({
  day,
  puzzle,
  pool,
  state,
  onChange,
  others,
  signedIn,
}: {
  day: string;
  puzzle: FramePuzzle;
  pool: PuzzleFilm[];
  state: FrameState;
  onChange: (s: FrameState) => void;
  others: { person: { username: string }; score: number }[];
  /** The green Log button floats over the panel's foot on a phone, so it leaves room for it. */
  signedIn: boolean;
}) {
  const [query, setQuery] = useState("");
  const shown = cluesShown(state);
  const titles = new Map(pool.map((f) => [f.id, f.title]));
  const options = suggestions(query, puzzle, pool);
  const lastMiss = state.wrong[state.wrong.length - 1];
  const needed = others
    .slice(0, 3)
    .map((o) => (o.score >= 1 ? `${o.person.username} needed ${o.score}.` : `${o.person.username} used all five.`))
    .join(" ");

  const guess = (film: PuzzleFilm) => {
    onChange(guessFrame(state, film.id, puzzle.film.id));
    setQuery("");
  };

  return (
    <div className="mx-auto flex w-full max-w-app flex-1 flex-col px-gutter lg:pb-16">
      <GameHeader title="Frame of the day" day={day} />

      <div className="flex flex-col gap-2 pt-1">
        <ClueTrack state={state} />
        <div className="flex items-baseline justify-between gap-3 text-sm">
          <p aria-live="polite" className="shrink-0 font-medium text-ink-0">
            {clueLine(state.clue, state.solvedAt, state.out)}
          </p>
          {needed && <p className="min-w-0 truncate text-ink-500">{needed}</p>}
        </div>
      </div>

      <div className="mt-3.5 flex flex-1 flex-col lg:mt-5 lg:grid lg:flex-none lg:grid-cols-[minmax(0,1fr)_25rem] lg:items-start lg:gap-8">
        <div className="min-w-0">
          <FrameStill
            puzzle={puzzle}
            cropped={shown === 1}
            eager
            alt={shown === 1 ? "Clue 1: a tight crop of one frame from the film" : "Clue 2: the whole frame"}
            caption={shown === 1 ? "Clue 1 · a tight crop" : "Clue 2 · the whole frame"}
          />
          <ol aria-label="Clues three to five" className="mt-3.5 grid gap-2">
            <ClueRow n={3} open={shown >= 3} locked="The year and genres">
              <span className="flex flex-wrap items-baseline gap-x-2.5">
                <span className="font-display text-2xl leading-tight text-ink-0">{puzzle.film.year}</span>
                <span className="text-sm text-ink-400">{puzzle.genres.map((g, i) => (i ? g.toLowerCase() : g)).join(", ")}</span>
              </span>
            </ClueRow>
            <ClueRow n={4} open={shown >= 4} locked="A face from the cast">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={faceUrl(puzzle.face.profile) ?? ""} alt="A face from the cast" className={`size-12 shrink-0 rounded-full ${FACE}`} />
              <span className="min-w-0 text-sm text-ink-400">Someone in the cast. The name comes with the answer.</span>
            </ClueRow>
            <ClueRow n={5} open={shown >= 5} locked="The tagline">
              <p className="min-w-0 font-display text-xl italic leading-tight text-ink-0">{puzzle.tagline}</p>
            </ClueRow>
          </ol>
        </div>

        {/* The guess has its own raised panel: the foot of the page on a phone, beside the frame on a wide screen. */}
        <section
          aria-label="Your guess"
          className={`-mx-gutter mt-4.5 flex flex-1 flex-col gap-2.5 rounded-t-sheet border-t border-line-strong bg-raised px-gutter pt-3.5 lg:sticky lg:top-24 lg:mx-0 lg:mt-0 lg:flex-none lg:rounded-card lg:border lg:p-5 ${
            signedIn ? "pb-22" : "pb-6"
          }`}
        >
          <div className="flex items-baseline justify-between gap-4">
            <label htmlFor="frame-guess" className="shrink-0 font-mono text-xs uppercase tracking-wider text-ink-400">
              Your guess
            </label>
            <p aria-live="polite" className={`min-w-0 text-right text-xs ${lastMiss ? "text-ink-0" : "text-ink-500"}`}>
              {lastMiss ? `${missLine([titles.get(lastMiss.id) ?? "that one"])} Clue ${state.clue} is open.` : "A wrong guess opens the next clue"}
            </p>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4.5 -translate-y-1/2 text-ink-500" aria-hidden />
            <input
              id="frame-guess"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter" || !query.trim()) return;
                const first = options.find((o) => !state.wrong.some((w) => w.id === o.id));
                if (first) {
                  e.preventDefault();
                  guess(first);
                }
              }}
              placeholder="Type a film"
              autoComplete="off"
              spellCheck={false}
              className="h-12 w-full rounded-control bg-page pl-11 pr-4 text-base text-ink-0 ring-1 ring-inset ring-line-bold placeholder:text-ink-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            />
          </div>
          <div role="group" aria-label={query.trim() ? "Matching films" : "Three to choose from"} className="flex flex-wrap gap-2">
            {options.length === 0 && <p className="py-2 text-sm text-ink-500">No film by that name here. Try another spelling.</p>}
            {options.map((film) => {
              const miss = state.wrong.find((w) => w.id === film.id);
              // The year tells two of the same name apart once you're searching; the day's three don't need it.
              const note = miss ? `clue ${miss.at}` : query.trim() ? film.year : null;
              return (
                <button
                  key={film.id}
                  type="button"
                  disabled={!!miss}
                  onClick={() => guess(film)}
                  aria-label={miss ? `${film.title}, already guessed on clue ${miss.at}` : `Guess ${film.title}`}
                  className={`inline-flex min-h-11 max-w-full items-center gap-2 rounded-full px-3.5 py-2 text-left text-sm font-medium leading-tight transition-colors ${
                    miss ? "text-ink-500 ring-1 ring-inset ring-line-strong" : "bg-active text-ink-0 hover:bg-inverse hover:text-ink-900"
                  }`}
                >
                  <span className={`min-w-0 ${miss ? "line-through" : ""}`}>{film.title}</span>
                  {note && <span className="shrink-0 font-mono text-xs font-normal opacity-70">{note}</span>}
                </button>
              );
            })}
          </div>
          <button type="button" onClick={() => onChange(nextClue(state))} className="btn-secondary h-12 w-full text-base">
            {state.clue < 5 ? "Show the next clue" : "Show me the answer"}
            <ChevronRight className="size-4" aria-hidden />
          </button>
        </section>
      </div>
    </div>
  );
}

function ClueRow({ n, open, locked, children }: { n: number; open: boolean; locked: string; children: React.ReactNode }) {
  return (
    <li className="flex min-h-14.5 items-center gap-3 rounded-control border border-line-strong bg-raised px-3 py-2">
      <span aria-hidden className={`grid size-6.5 shrink-0 place-items-center rounded-full border border-line-input font-mono text-xs ${open ? "text-ink-0" : "text-ink-400"}`}>
        {n}
      </span>
      {open ? (
        <div className="flex min-w-0 flex-1 items-center gap-3">{children}</div>
      ) : (
        <div className="flex min-w-0 flex-1 items-center justify-between gap-2.5 text-sm text-ink-500">
          <span>
            <span className="sr-only">Clue {n}, still locked: </span>
            {locked}
          </span>
          <Lock className="size-4 shrink-0" aria-hidden />
        </div>
      )}
    </li>
  );
}
