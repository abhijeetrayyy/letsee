"use client";

import { Check, X } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { dayShort } from "@/lib/play/date";
import { stillUrl } from "@/lib/play/images";
import { CLUES, squares as squaresOf, stateFromScore, type FrameState, type Square } from "@/lib/play/frame";
import type { FramePuzzle } from "@/lib/play/types";
import type { PlayPerson } from "@/lib/play/results";

/**
 * The pieces the games share: the header with its way out, the still that
 * starts as a crop, the five clue marks, the squares, the ruled list of your
 * people with what each did today, and the bar held at the bottom.
 */

/** A face or a portrait in a circle keeps the eyes, not the collar. */
export const FACE = "object-cover object-[50%_20%]";

/**
 * A game's way out. Signed in on a phone the shell's bar already has a back
 * button right above it, so there it stands aside; everywhere else it shows.
 */
export function CloseGame({ href = "/app/play", label = "Close and go back to Play", className = "" }: { href?: string; label?: string; className?: string }) {
  const { status } = useAuth();
  return (
    <Link
      href={href}
      aria-label={label}
      className={`size-11 shrink-0 place-items-center rounded-full text-ink-0 transition-colors hover:bg-hover ${status === "ok" || status === "loading" ? "hidden md:grid" : "grid"} ${className}`}
    >
      <X className="size-5.5" aria-hidden />
    </Link>
  );
}

/** A game's top line: close at the left, its name in the middle, the day at the right. */
export function GameHeader({ title, day, backHref, backLabel }: { title: string; day?: string | null; backHref?: string; backLabel?: string }) {
  return (
    <header className="grid min-h-14 grid-cols-[4rem_minmax(0,1fr)_4rem] items-center lg:min-h-20 lg:pt-3">
      <span className="-ml-2.5 flex">
        <CloseGame href={backHref} label={backLabel} />
      </span>
      <h1 className="truncate text-center text-xl text-ink-0 lg:text-3xl">{title}</h1>
      <span className="text-right font-mono text-xs uppercase tracking-wider text-ink-500">{day ? dayShort(day) : ""}</span>
    </header>
  );
}

/** A small label that lies on a picture: "Clue 1 of 5". */
export function OnFilm({ children, mono = false, className = "" }: { children: React.ReactNode; mono?: boolean; className?: string }) {
  return (
    <span className={`inline-flex items-center rounded-full border border-line-strong bg-page/80 px-3 py-1 text-xs text-ink-0 ${mono ? "font-mono uppercase tracking-wider" : ""} ${className}`}>
      {children}
    </span>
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
  /** Fill a positioned parent, which rounds it, instead of keeping the frame's own 16:9. */
  fill?: boolean;
}) {
  const { crop } = puzzle;
  const focus = `${crop.x * 100}% ${crop.y * 100}%`;
  return (
    <figure className={`overflow-hidden bg-raised ${fill ? "absolute inset-0" : "relative aspect-video rounded-control"}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={stillUrl(puzzle.still)}
        alt={alt}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        className="absolute inset-0 h-full w-full object-cover motion-safe:transition-transform motion-safe:duration-500 motion-safe:ease-out"
        // In a parent that isn't 16:9 the still is trimmed first, so the crop holds the same point in both.
        style={{ transform: cropped ? `scale(${Math.max(crop.zoom, MIN_CROP_ZOOM)})` : "none", transformOrigin: focus, objectPosition: cropped ? focus : undefined }}
      />
      {caption && (
        <figcaption className="absolute bottom-2.5 left-2.5 flex sm:bottom-4 sm:left-4">
          <OnFilm>{caption}</OnFilm>
        </figcaption>
      )}
    </figure>
  );
}

/** The five clue marks: where you are, what you missed, where you got it. As wide as what they sit in. */
export function ClueTrack({ state, className = "" }: { state: FrameState; className?: string }) {
  const done = state.solvedAt !== null || state.out;
  return (
    <ol aria-label="Your five clues" className={`grid grid-cols-5 gap-1.5 ${className}`}>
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
          <li key={n} aria-label={label} className={`grid h-7.5 place-items-center rounded-control font-mono text-xs font-medium ${look}`}>
            <span aria-hidden>{n}</span>
          </li>
        );
      })}
    </ol>
  );
}

const SQUARE_LABEL: Record<Square, string> = { got: "right", wrong: "wrong", passed: "passed", unused: "not needed" };

/** The card's squares, printed on paper, with what each means said in words. */
export function PaperSquares({ state }: { state: FrameState }) {
  const marks = squaresOf(state);
  return (
    <div role="img" aria-label={marks.map((m, i) => `clue ${i + 1} ${SQUARE_LABEL[m]}`).join(", ")} className="flex gap-1.5">
      {marks.map((m, i) => (
        <span
          key={i}
          className={`grid size-7.5 place-items-center rounded-media ${m === "got" ? "bg-action text-on-action" : m === "unused" ? "border-2 border-line-lighter" : "bg-line-lighter text-ink-900"}`}
        >
          {m === "got" && <Check className="size-4" strokeWidth={3} aria-hidden />}
          {m === "wrong" && <X className="size-4" strokeWidth={3} aria-hidden />}
        </span>
      ))}
    </div>
  );
}

/** Somebody's five clues, small, beside the sentence that says the same. */
function MiniSquares({ score }: { score: number }) {
  return (
    <span aria-hidden className="flex shrink-0 gap-0.75">
      {squaresOf(stateFromScore(score)).map((m, i) => (
        <span key={i} className={`size-2.75 rounded-sm ${m === "got" ? "bg-action" : m === "unused" ? "border border-line-input" : "bg-line-input"}`} />
      ))}
    </span>
  );
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Your people and what each did today, by name: a ruled list of moments, not
 * a table of scores. Those still to play come after, when the caller knows.
 */
export function PeopleList({
  rows,
  waiting = [],
  line,
  label,
  clues = false,
  stacked = false,
  aside,
}: {
  rows: { person: PlayPerson; score: number }[];
  waiting?: PlayPerson[];
  line: (score: number) => string;
  label: string;
  /** Draw each person's five clue squares. */
  clues?: boolean;
  /** The name above its line, rather than one sentence. */
  stacked?: boolean;
  /** What stands at the end of a row for someone who hasn't played. */
  aside?: (person: PlayPerson) => React.ReactNode;
}) {
  if (!rows.length && !waiting.length) return null;
  const row = (person: PlayPerson, says: string, end: React.ReactNode) => (
    <li key={person.id} className={`flex items-center gap-3 border-b border-line-strong ${stacked ? "py-3" : "py-2.5"}`}>
      <Avatar src={person.avatarUrl} name={person.username} size={stacked ? 40 : 36} />
      <span className={`min-w-0 flex-1 ${stacked ? "flex flex-col" : "truncate"}`}>
        <Link href={`/app/people/${encodeURIComponent(person.username)}`} className="truncate text-base font-semibold text-ink-0 hover:underline hover:decoration-line-input hover:underline-offset-4">
          {person.username}
        </Link>{" "}
        <span className={stacked ? "text-sm text-ink-400" : "text-base text-ink-400"}>{stacked ? capital(says) : says}</span>
      </span>
      {end}
    </li>
  );
  return (
    <ul aria-label={label} className="border-t border-line-strong">
      {rows.map(({ person, score }) => row(person, line(score), clues ? <MiniSquares score={score} /> : null))}
      {waiting.map((person) => row(person, stacked ? "Not yet. Open till midnight." : "not yet", aside?.(person)))}
    </ul>
  );
}

/**
 * The way on, held at the bottom of a game. Signed in on a phone the green
 * Log button floats at the right just there, so the bar stops short of it.
 */
export function GameFoot({ children, clear, width = "max-w-app" }: { children: React.ReactNode; clear: boolean; width?: "max-w-app" | "max-w-read" }) {
  return (
    <div className="pin-above-tabs border-t border-line-strong bg-page">
      <div className={`mx-auto w-full ${width} ${width === "max-w-app" ? "px-gutter" : "px-4 sm:px-6"}`}>
        <div className={`flex items-center gap-2.5 py-3 ${clear ? "max-md:pr-18" : ""}`}>{children}</div>
      </div>
    </div>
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
