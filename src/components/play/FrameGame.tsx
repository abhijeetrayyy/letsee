"use client";

import { useState } from "react";
import { ArrowRight, Lock, Search } from "lucide-react";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { useLocalDay } from "@/lib/play/date";
import { usePuzzleDay } from "@/lib/play/puzzles";
import { useStored } from "@/lib/play/store";
import { saveResult, useDayResults } from "@/lib/play/results";
import { faceUrl } from "@/lib/play/images";
import { FRAME_START, cluesShown, frameDone, frameScore, guessFrame, nextClue, stateFromScore, suggestions, type FrameState } from "@/lib/play/frame";
import { clueLine, missLine } from "@/lib/play/copy";
import type { FramePuzzle, PuzzleFilm } from "@/lib/play/types";
import { ClueTrack, FrameStill, GameHeader, NoPuzzle } from "./parts";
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
    <div data-theme="dark" className="min-h-screen bg-page text-ink-300">
      {!day || loading ? (
        <div className="mx-auto max-w-app px-4 sm:px-6 lg:px-8">
          <GameHeader title="Frame of the day" day={day} />
          <div className="aspect-video w-full rounded-card bg-raised lg:w-2/3" aria-hidden />
          <p className="sr-only" role="status">
            Loading today&apos;s frame
          </p>
        </div>
      ) : !frame ? (
        <div className="mx-auto max-w-app px-4 sm:px-6 lg:px-8">
          <GameHeader title="Frame of the day" day={day} />
          <NoPuzzle failed={failed} />
        </div>
      ) : frameDone(state) ? (
        <FrameResult day={day} puzzle={frame} pool={pool} state={state} me={me} results={results} />
      ) : (
        <Playing day={day} puzzle={frame} pool={pool} state={state} onChange={update} others={results.forGame("frame").theirs} />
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
}: {
  day: string;
  puzzle: FramePuzzle;
  pool: PuzzleFilm[];
  state: FrameState;
  onChange: (s: FrameState) => void;
  others: { person: { username: string }; score: number }[];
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
    <div className="mx-auto max-w-app px-4 pb-16 sm:px-6 lg:px-8">
      <GameHeader title="Frame of the day" day={day} />
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-12">
        <div className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <ClueTrack state={state} />
            <div className="text-right">
              <p aria-live="polite" className="font-mono text-xs uppercase tracking-wider text-ink-0">
                {clueLine(state.clue, state.solvedAt, state.out)}
              </p>
              {needed && <p className="mt-0.5 text-xs text-ink-500">{needed}</p>}
            </div>
          </div>
          <FrameStill
            puzzle={puzzle}
            cropped={shown === 1}
            eager
            alt={shown === 1 ? "Clue 1: a tight crop of one frame from the film" : "Clue 2: the whole frame"}
            caption={shown === 1 ? "Clue 1 · a tight crop" : "Clue 2 · the whole frame"}
          />
          <ol aria-label="Clues three to five" className="mt-4 grid gap-2">
            <ClueRow n={3} open={shown >= 3} locked="The year and genres">
              <span className="font-mono text-lg text-ink-0">{puzzle.film.year}</span>
              <span className="text-sm text-ink-300">{puzzle.genres.map((g, i) => (i ? g.toLowerCase() : g)).join(", ")}</span>
            </ClueRow>
            <ClueRow n={4} open={shown >= 4} locked="A face from the cast">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={faceUrl(puzzle.face.profile) ?? ""} alt="A face from the cast" className="size-14 shrink-0 rounded-full object-cover ring-1 ring-line-strong" />
              <span className="text-sm text-ink-400">Someone in the cast. The name comes with the answer.</span>
            </ClueRow>
            <ClueRow n={5} open={shown >= 5} locked="The tagline">
              <p className="font-display text-xl italic text-ink-0">&ldquo;{puzzle.tagline}&rdquo;</p>
            </ClueRow>
          </ol>
        </div>

        <section aria-label="Your guess" className="lg:pt-12">
          <label htmlFor="frame-guess" className="flex items-baseline justify-between gap-3">
            <span className="text-base font-semibold text-ink-0">Your guess</span>
            <span className="text-xs text-ink-500">A wrong guess opens the next clue</span>
          </label>
          <div className="relative mt-2">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-ink-500" aria-hidden />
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
              className="h-12 w-full rounded-full bg-raised pl-11 pr-4 text-base text-ink-0 ring-1 ring-inset ring-line-input placeholder:text-ink-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            />
          </div>
          <p aria-live="polite" className="mt-2 min-h-5 text-sm text-ink-400">
            {lastMiss ? `${missLine([titles.get(lastMiss.id) ?? "that one"])} Clue ${state.clue} is open.` : ""}
          </p>
          <div role="group" aria-label={query.trim() ? "Matching films" : "Three to choose from"} className="mt-1 flex flex-col gap-2">
            {options.length === 0 && <p className="py-2 text-sm text-ink-500">No film by that name here. Try another spelling.</p>}
            {options.map((film) => {
              const miss = state.wrong.find((w) => w.id === film.id);
              return (
                <button
                  key={film.id}
                  type="button"
                  disabled={!!miss}
                  onClick={() => guess(film)}
                  aria-label={miss ? `${film.title}, already guessed on clue ${miss.at}` : `Guess ${film.title}`}
                  className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-card px-4 py-2.5 text-left transition-colors ${
                    miss ? "text-ink-500 ring-1 ring-inset ring-line" : "bg-raised-2 text-ink-0 ring-1 ring-inset ring-line-strong hover:bg-hover"
                  }`}
                >
                  <span className={`min-w-0 text-base ${miss ? "line-through" : "font-medium"}`}>{film.title}</span>
                  <span className="shrink-0 font-mono text-xs text-ink-500">{miss ? `clue ${miss.at}` : film.year}</span>
                </button>
              );
            })}
          </div>
          <button type="button" onClick={() => onChange(nextClue(state))} className="btn-ghost mt-4 min-h-11 px-4">
            {state.clue < 5 ? "Show the next clue" : "Show me the answer"}
            <ArrowRight className="size-4" aria-hidden />
          </button>
        </section>
      </div>
    </div>
  );
}

function ClueRow({ n, open, locked, children }: { n: number; open: boolean; locked: string; children: React.ReactNode }) {
  return (
    <li className={`flex min-h-16 items-center gap-4 rounded-card px-4 py-3 ${open ? "bg-raised ring-1 ring-inset ring-line-strong" : "ring-1 ring-inset ring-line"}`}>
      <span aria-hidden className={`grid size-7 shrink-0 place-items-center rounded-full font-mono text-xs ${open ? "bg-active text-ink-0" : "text-ink-500 ring-1 ring-inset ring-line-strong"}`}>
        {n}
      </span>
      {open ? (
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1">{children}</div>
      ) : (
        <div className="flex min-w-0 flex-1 items-center justify-between gap-3 text-sm text-ink-500">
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
