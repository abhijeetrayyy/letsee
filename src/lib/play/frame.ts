import type { FramePuzzle, PuzzleFilm } from "@/lib/play/types";

/**
 * Frame of the day, as rules (board FramePlay): five clues, one at a time —
 * a tight crop of a still, the whole still, the year and genres, a face from
 * the cast, the tagline. A wrong guess opens the next clue, and so does
 * asking for it. The score is the clue you got it on, 1–5, or 0 when all
 * five went by.
 */

export const CLUES = 5;

export type FrameState = {
  /** The clue showing now, 1–5. */
  clue: number;
  wrong: { id: number; at: number }[];
  solvedAt: number | null;
  out: boolean;
};

export const FRAME_START: FrameState = { clue: 1, wrong: [], solvedAt: null, out: false };

export const frameDone = (s: FrameState) => s.solvedAt !== null || s.out;

/** How many clues are on screen: all five once the round is over. */
export const cluesShown = (s: FrameState) => (frameDone(s) ? CLUES : s.clue);

export function guessFrame(s: FrameState, id: number, answer: number): FrameState {
  if (frameDone(s) || s.wrong.some((w) => w.id === id)) return s;
  if (id === answer) return { ...s, solvedAt: s.clue };
  const wrong = [...s.wrong, { id, at: s.clue }];
  return s.clue < CLUES ? { ...s, wrong, clue: s.clue + 1 } : { ...s, wrong, out: true };
}

export function nextClue(s: FrameState): FrameState {
  if (frameDone(s)) return s;
  return s.clue < CLUES ? { ...s, clue: s.clue + 1 } : { ...s, out: true };
}

export const frameScore = (s: FrameState) => s.solvedAt ?? 0;

/** A state that matches a score kept elsewhere (played on another device). */
export function stateFromScore(score: number): FrameState {
  return score >= 1 && score <= CLUES ? { clue: score, wrong: [], solvedAt: score, out: false } : { clue: CLUES, wrong: [], solvedAt: null, out: true };
}

/** Each clue's square on the card: got it here, a wrong guess, passed without a guess, or never needed. */
export type Square = "got" | "wrong" | "passed" | "unused";

export function squares(s: FrameState): Square[] {
  return Array.from({ length: CLUES }, (_, i) => {
    const n = i + 1;
    if (s.solvedAt === n) return "got";
    if (s.wrong.some((w) => w.at === n)) return "wrong";
    if ((s.solvedAt !== null && n < s.solvedAt) || (s.solvedAt === null && (s.out || n < s.clue))) return "passed";
    return "unused";
  });
}

const GLYPH: Record<Square, string> = { got: "🟩", wrong: "⬛", passed: "⬜", unused: "▫️" };

/** The card for a room: squares and a line, never the title, so nobody is spoiled. */
export function shareText(dayLabel: string, s: FrameState, name: string, url: string): string {
  const line = s.solvedAt ? `${name} got it on clue ${s.solvedAt}` : `${name} used all five clues`;
  return `Frame of the day · ${dayLabel}\n${squares(s).map((q) => GLYPH[q]).join("")}\n${line}\n${url}`;
}

/** Normalised for matching what someone types against a title. */
export function fold(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * What the guess field suggests. Empty, it offers the day's three options;
 * typed into, films from the pool whose title starts with or contains what
 * was typed, starts first. Five at most.
 */
export function suggestions(query: string, puzzle: FramePuzzle, pool: PuzzleFilm[]): PuzzleFilm[] {
  const byId = new Map(pool.map((f) => [f.id, f]));
  const q = fold(query);
  if (!q) return puzzle.options.map((id) => byId.get(id) ?? (id === puzzle.film.id ? puzzle.film : null)).filter((f): f is PuzzleFilm => !!f);
  const scored: { f: PuzzleFilm; tier: number }[] = [];
  for (const f of pool) {
    const t = fold(f.title);
    const bare = t.replace(/^(the|a|an) /, "");
    if (t.startsWith(q) || bare.startsWith(q)) scored.push({ f, tier: 0 });
    else if (t.split(" ").some((w) => w.startsWith(q))) scored.push({ f, tier: 1 });
    else if (t.includes(q)) scored.push({ f, tier: 2 });
  }
  return scored.sort((a, b) => a.tier - b.tier || a.f.title.localeCompare(b.f.title)).slice(0, 5).map((s) => s.f);
}
