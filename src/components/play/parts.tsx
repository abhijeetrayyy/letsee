"use client";

import { Check, X } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import { dayShort } from "@/lib/play/date";
import { stillUrl } from "@/lib/play/images";
import { CLUES, squares as squaresOf, type FrameState, type Square } from "@/lib/play/frame";
import type { FramePuzzle } from "@/lib/play/types";
import type { PlayPerson } from "@/lib/play/results";

/**
 * The pieces the games share: the header with its way out, the still that
 * starts as a crop, the five clue marks, the card's squares, and a list of
 * your people with what each did today.
 */

/** A game's top line: close (back to Play, or to the room it came from), its name, the day. */
export function GameHeader({ title, day, backHref = "/app/play", backLabel = "Close and go back to Play" }: { title: string; day: string | null; backHref?: string; backLabel?: string }) {
  return (
    <header className="flex items-center gap-2 py-3 sm:py-5">
      <Link href={backHref} aria-label={backLabel} className="-ml-2 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-ink-300 transition-colors hover:bg-hover hover:text-ink-0">
        <X className="size-5" aria-hidden />
      </Link>
      <h1 className="min-w-0 flex-1 truncate text-2xl leading-tight text-ink-0 sm:text-3xl">{title}</h1>
      {day && <span className="shrink-0 font-mono text-xs uppercase tracking-wider text-ink-500">{dayShort(day)}</span>}
    </header>
  );
}

/**
 * Clue 1 must be a crop you have to think about. The authored crops near the
 * middle of a still at 3× can still hold a whole famous face, which gives the
 * film away before the game starts; never zoom in less than this.
 */
const MIN_CROP_ZOOM = 5;

/**
 * The day's still. Cropped, it is clue 1: scaled about its focal point, which
 * never shows past the frame's edge. Whole, it is clue 2. The change between
 * the two is the one movement in the game, and only for people who allow it.
 */
export function FrameStill({
  puzzle,
  cropped,
  alt,
  caption,
  eager = false,
  fill = false,
}: {
  puzzle: Pick<FramePuzzle, "still" | "crop">;
  cropped: boolean;
  alt: string;
  caption?: string;
  eager?: boolean;
  /** Fill a positioned parent instead of keeping the frame's own 16:9. */
  fill?: boolean;
}) {
  const { crop } = puzzle;
  return (
    <figure className={`${fill ? "absolute inset-0" : "relative"} overflow-hidden rounded-card bg-raised`}>
      <div className={`relative overflow-hidden ${fill ? "h-full w-full" : "aspect-video"}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={stillUrl(puzzle.still)}
          alt={alt}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover motion-safe:transition-transform motion-safe:duration-500 motion-safe:ease-out"
          style={{ transform: cropped ? `scale(${Math.max(crop.zoom, MIN_CROP_ZOOM)})` : "none", transformOrigin: `${crop.x * 100}% ${crop.y * 100}%` }}
        />
        {caption && (
          <>
            <div aria-hidden className="absolute inset-x-0 bottom-0 h-1/3 bg-linear-to-t from-page/80 to-transparent" />
            <figcaption className="absolute bottom-3 left-3 font-mono text-xs uppercase tracking-wider text-ink-0">{caption}</figcaption>
          </>
        )}
      </div>
      <div aria-hidden className="pointer-events-none absolute inset-0 rounded-card ring-1 ring-inset ring-line-strong" />
    </figure>
  );
}

/** The five clue marks: where you are, what you missed, where you got it. */
export function ClueTrack({ state, size = "md" }: { state: FrameState; size?: "sm" | "md" }) {
  const done = state.solvedAt !== null || state.out;
  const box = size === "sm" ? "size-7 text-xs" : "size-9 text-sm";
  return (
    <ol aria-label="Your five clues" className="flex items-center gap-1.5">
      {Array.from({ length: CLUES }, (_, i) => {
        const n = i + 1;
        const wrong = state.wrong.some((w) => w.at === n);
        let look = "ring-1 ring-inset ring-line-strong text-ink-500";
        let label = `Clue ${n}: still to come`;
        if (state.solvedAt === n) {
          look = "bg-action text-on-action";
          label = `Clue ${n}: got it`;
        } else if (wrong) {
          look = "bg-active text-ink-500 line-through";
          label = `Clue ${n}: a wrong guess`;
        } else if (!done && n === state.clue) {
          look = "bg-inverse text-ink-900";
          label = `Clue ${n}: showing now`;
        } else if (n < state.clue || state.out) {
          look = "bg-active text-ink-0";
          label = `Clue ${n}: seen`;
        } else if (state.solvedAt !== null && n > state.solvedAt) {
          label = `Clue ${n}: not needed`;
        }
        return (
          <li key={n} aria-label={label} className={`grid shrink-0 place-items-center rounded-full font-mono font-medium ${box} ${look}`}>
            <span aria-hidden>{n}</span>
          </li>
        );
      })}
    </ol>
  );
}

const SQUARE_LABEL: Record<Square, string> = { got: "right", wrong: "wrong", passed: "passed", unused: "not needed" };

/** The card's squares, with what each means said in words. */
export function Squares({ state }: { state: FrameState }) {
  const marks = squaresOf(state);
  return (
    <div role="img" aria-label={marks.map((m, i) => `clue ${i + 1} ${SQUARE_LABEL[m]}`).join(", ")} className="flex gap-1.5">
      {marks.map((m, i) => (
        <span
          key={i}
          className={`grid size-9 place-items-center rounded-media ${m === "got" ? "bg-action text-on-action" : m === "wrong" ? "bg-active text-ink-300" : m === "passed" ? "bg-hover" : "ring-1 ring-inset ring-line-strong"}`}
        >
          {m === "got" && <Check className="size-4" aria-hidden />}
          {m === "wrong" && <X className="size-4" aria-hidden />}
        </span>
      ))}
    </div>
  );
}

/** Your people and what each did today, alphabetical: a list of moments, not a table of scores. */
export function PeopleDid({ rows, line, label }: { rows: { person: PlayPerson; score: number }[]; line: (score: number) => string; label: string }) {
  if (!rows.length) return null;
  return (
    <ul aria-label={label} className="flex flex-col gap-2.5">
      {rows.map(({ person, score }) => (
        <li key={person.id} className="flex items-center gap-3">
          <Avatar src={person.avatarUrl} name={person.username} size={32} />
          <span className="min-w-0 text-sm text-ink-300">
            <Link href={`/app/people/${encodeURIComponent(person.username)}`} className="font-semibold text-ink-0 hover:underline hover:decoration-line-input hover:underline-offset-4">
              {person.username}
            </Link>{" "}
            {line(score)}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Where a game has nothing for today: the files don't reach this far, or the chunk didn't load. */
export function NoPuzzle({ failed }: { failed: boolean }) {
  return (
    <div className="flex flex-col items-start gap-4 py-16">
      <p className="font-display text-2xl text-ink-0">{failed ? "Today's puzzle didn't load." : "No puzzle for today yet."}</p>
      <p className="max-w-prose text-base text-ink-400">{failed ? "Check your connection and open it again." : "New ones are on their way. Everything else in Play still works."}</p>
      <Link href="/app/play" className="btn-secondary min-h-11 px-5">
        Back to Play
      </Link>
    </div>
  );
}
