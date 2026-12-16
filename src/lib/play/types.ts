/**
 * The shape of a month of puzzles (docs/design/BUILD_PLAN.md, phase 6).
 *
 * Written offline by `scripts/puzzles/build.ts` from TMDB, into
 * `src/lib/play/puzzles/<yyyy-mm>.json`, and loaded in the browser as a static
 * chunk (lib/play/puzzles.ts). No server work per play, no TMDB call per play.
 *
 * Image fields are TMDB paths (`/abc.jpg`); the client chooses the size.
 * Nothing here is copy: the sentences around the data are built in
 * lib/play/copy.ts, so every word the games say lives in reviewed source.
 */

export type PuzzleFilm = { id: number; title: string; year: number | null };

export type FramePuzzle = {
  /** The reader's local day it belongs to, yyyy-mm-dd. */
  date: string;
  film: PuzzleFilm & { director: string | null; runtime: number | null; poster: string | null };
  /** A textless still (TMDB backdrop path). Clue 1 is a tight crop of it, clue 2 the whole thing. */
  still: string;
  /** The crop for clue 1: the focal point as fractions of the frame, and how far in. */
  crop: { x: number; y: number; zoom: number };
  /** Clue 3. */
  genres: string[];
  /** Clue 4: a face from the cast. The name is shown only with the answer. */
  face: { name: string; character: string | null; profile: string };
  /** Clue 5. Never contains the title. */
  tagline: string;
  /** Three film ids, the answer among them, already shuffled: the suggestions under the guess field. */
  options: number[];
};

export type ChainPerson = { id: number; name: string; profile: string | null };
export type ChainFilm = { id: number; title: string; year: number | null; poster: string | null };
export type ChainCast = ChainPerson & { as: string | null };

export type ChainPuzzle = {
  date: string;
  from: ChainPerson;
  to: ChainPerson;
  /** The shortest road, found once: from → film1 → via → film2 → to. `from` and `to` share no film. */
  via: ChainPerson;
  film1: ChainFilm & { fromAs: string | null; viaAs: string | null };
  film2: ChainFilm & { viaAs: string | null; toAs: string | null };
  /** Which of these is `from` in? Only film1 is; the other two really aren't. */
  step1: { options: ChainFilm[]; answer: number };
  /** Who else in film1 has made a film with `to`? Only `via` has. */
  step2: { options: ChainCast[]; answer: number };
  /** Which `via` film is `to` in? Only film2. */
  step3: { options: ChainFilm[]; answer: number };
};

export type PuzzleMonth = {
  month: string;
  frames: FramePuzzle[];
  chains: ChainPuzzle[];
  /** Well-known films the guess field suggests from as you type. */
  pool: PuzzleFilm[];
};
