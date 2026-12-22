"use client";

import { ChevronRight, Clapperboard, Play } from "lucide-react";
import Link from "@components/ui/AppLink";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { useInView } from "@/hooks/useInView";
import { dayTag, useLocalDay } from "@/lib/play/date";
import { usePuzzleDay } from "@/lib/play/puzzles";
import { useStored } from "@/lib/play/store";
import { useDayResults } from "@/lib/play/results";
import { FRAME_START, frameDone, stateFromScore, type FrameState } from "@/lib/play/frame";
import { frameDid } from "@/lib/play/copy";
import Avatar from "@components/ui/Avatar";
import { FrameStill, OnFilm } from "./parts";

/**
 * Today's game, for Home (board Home, "Today's game"): the day's frame as its
 * first clue, the first of your people who has played, and the way in.
 *
 * Self-contained, and cheap: nothing loads until it is near the screen; then
 * one static chunk (the month's puzzles, from the CDN) and, signed in, two
 * small reads under RLS (today's results, and the names on them). Until
 * migration 130 is applied the results read finds no table and the card
 * simply shows no one.
 */
export default function TodayCard({ heading = true }: { heading?: boolean }) {
  const { ref, inView } = useInView<HTMLElement>("300px");
  const day = useLocalDay();
  const { user } = useAuth();
  const me = user?.id ?? null;
  const { frame, loading } = usePuzzleDay(day, inView);
  const results = useDayResults(day, me, inView);
  const [stored] = useStored<FrameState>(day ? `play:frame:${day}` : null, FRAME_START);
  const { mine, theirs } = results.forGame("frame");
  const state = !frameDone(stored) && mine ? stateFromScore(mine.score) : stored;
  const done = frameDone(state);
  const started = !done && (state.clue > 1 || state.wrong.length > 0);
  const first = theirs[0] ?? null;

  if (inView && day && !loading && !frame) return null;

  return (
    <section ref={ref} aria-labelledby="today-game" className="@container">
      {heading ? (
        <div className="mb-4">
          <h2 id="today-game" className="text-2xl text-ink-0 sm:text-3xl">
            Today&apos;s game
          </h2>
          <p className="mt-1 text-base text-ink-400">A new frame every day. Play it whenever.</p>
        </div>
      ) : (
        <h2 id="today-game" className="sr-only">
          Today&apos;s game
        </h2>
      )}
      <Link href="/app/play/frame" data-theme="dark" className="group grid overflow-hidden rounded-card bg-page @lg:grid-cols-2">
        <div className="relative aspect-video @lg:aspect-auto @lg:min-h-64">
          {frame ? (
            <FrameStill puzzle={frame} cropped={!done} fill alt={done ? "Today's frame" : "Today's first clue: a tight crop of one frame from a film"} />
          ) : (
            <div className="grid h-full place-items-center bg-raised" aria-hidden>
              <Clapperboard className="size-6 text-ink-500" />
            </div>
          )}
          {frame && !done && (
            <OnFilm mono className="absolute bottom-3 left-3">
              Clue 1 · a tight crop
            </OnFilm>
          )}
        </div>
        <div className="flex flex-col justify-center gap-3 px-5 pb-5 pt-4.5 @lg:p-7">
          <p className="font-mono text-xs uppercase tracking-wider text-ink-500">Frame of the day{day ? ` · ${dayTag(day)}` : ""}</p>
          <p className="text-balance font-display text-2xl font-medium leading-tight text-ink-0">
            {done ? (state.solvedAt ? `You got it on clue ${state.solvedAt}.` : "Five clues and it got away.") : "Name the film from one frame, five clues at a time."}
          </p>
          {first && (
            <p className="flex items-center gap-2.5 text-sm text-ink-400">
              <Avatar src={first.person.avatarUrl} name={first.person.username} size={30} />
              <span className="min-w-0">
                <strong className="font-semibold text-ink-0">{first.person.username}</strong> {frameDid(first.score)}
                {!done ? " · your turn" : ""}
              </span>
            </p>
          )}
          <span className="inline-flex h-11.5 items-center justify-center gap-2 rounded-full bg-inverse px-6 text-base font-semibold text-ink-900 transition-colors group-hover:bg-inverse-2 @lg:self-start">
            {!done && <Play className="size-3.5 fill-current" aria-hidden />}
            {done ? "See how everyone did" : started ? `Carry on: clue ${state.clue} of 5` : "Play today's frame"}
            {done && <ChevronRight className="size-4" aria-hidden />}
          </span>
          {!done && <p className="text-pretty text-sm text-ink-500">When you finish, your people see which clue you got it on. Nothing carries over to tomorrow.</p>}
        </div>
      </Link>
    </section>
  );
}
