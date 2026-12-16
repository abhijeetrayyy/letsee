"use client";

import { ArrowRight, Clapperboard } from "lucide-react";
import Link from "@components/ui/AppLink";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { useInView } from "@/hooks/useInView";
import { dayShort, useLocalDay } from "@/lib/play/date";
import { usePuzzleDay } from "@/lib/play/puzzles";
import { useStored } from "@/lib/play/store";
import { useDayResults } from "@/lib/play/results";
import { FRAME_START, frameDone, stateFromScore, type FrameState } from "@/lib/play/frame";
import { frameDid } from "@/lib/play/copy";
import Avatar from "@components/ui/Avatar";
import { FrameStill } from "./parts";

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
    <section ref={ref} aria-labelledby="today-game">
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
      <Link href="/app/play/frame" data-theme="dark" className="group grid overflow-hidden rounded-card bg-page ring-1 ring-inset ring-line-strong sm:grid-cols-2">
        <div className="relative">
          {frame ? (
            <FrameStill puzzle={frame} cropped={!done} alt={done ? "Today's frame" : "Today's first clue: a tight crop of one frame from a film"} caption={done ? undefined : "Clue 1 · a tight crop"} />
          ) : (
            <div className="grid aspect-video place-items-center rounded-card bg-raised" aria-hidden>
              <Clapperboard className="size-6 text-ink-500" />
            </div>
          )}
        </div>
        <div className="flex flex-col justify-center gap-3 p-5 sm:p-6">
          <p className="font-mono text-xs uppercase tracking-wider text-ink-400">Frame of the day{day ? ` · ${dayShort(day)}` : ""}</p>
          <p className="text-lg font-semibold leading-snug text-ink-0">
            {done ? (state.solvedAt ? `You got it on clue ${state.solvedAt}.` : "Five clues and it got away.") : "Name the film from one frame, five clues at a time."}
          </p>
          {first && (
            <p className="flex items-center gap-2 text-sm text-ink-300">
              <Avatar src={first.person.avatarUrl} name={first.person.username} size={24} />
              <span className="min-w-0">
                <strong className="font-semibold text-ink-0">{first.person.username}</strong> {frameDid(first.score)}
                {!done ? " · your turn" : ""}
              </span>
            </p>
          )}
          <span className="btn-primary mt-1 min-h-11 self-start px-5">
            {done ? "See how everyone did" : started ? `Carry on: clue ${state.clue} of 5` : "Play today's frame"}
            <ArrowRight className="size-4" aria-hidden />
          </span>
          {!done && <p className="text-xs text-ink-500">When you finish, your people see which clue you got it on. Nothing carries over to tomorrow.</p>}
        </div>
      </Link>
    </section>
  );
}
