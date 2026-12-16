import type { ChainCast, ChainFilm, ChainPuzzle } from "@/lib/play/types";

/**
 * Cast chain, as rules (board CastChain): link two actors through films and
 * the people in them. Three steps, three choices each, the shortest road
 * found in advance (scripts/puzzles/build.ts). A wrong choice is struck and
 * you choose again; the score is how many wrong turns it took, 0 being none.
 */

export type ChainState = {
  /** The step being chosen, 1–3; 4 once the chain is complete. */
  step: number;
  /** Wrong choices, as `step:optionId`. */
  wrong: string[];
};

export const CHAIN_START: ChainState = { step: 1, wrong: [] };
export const STEPS = 3;

export const chainDone = (s: ChainState) => s.step > STEPS;
export const chainScore = (s: ChainState) => s.wrong.length;

export type ChainOption = { kind: "film"; item: ChainFilm } | { kind: "person"; item: ChainCast };

export function optionsFor(p: ChainPuzzle, step: number): { options: ChainOption[]; answer: number } {
  if (step === 2) return { options: p.step2.options.map((item) => ({ kind: "person", item })), answer: p.step2.answer };
  const s = step === 1 ? p.step1 : p.step3;
  return { options: s.options.map((item) => ({ kind: "film", item })), answer: s.answer };
}

export const wrongKey = (step: number, id: number) => `${step}:${id}`;

/** What a tap does: lock the link, or strike the choice. Already-struck and finished taps change nothing. */
export function choose(s: ChainState, p: ChainPuzzle, index: number): { state: ChainState; right: boolean | null } {
  if (chainDone(s)) return { state: s, right: null };
  const { options, answer } = optionsFor(p, s.step);
  const picked = options[index];
  if (!picked) return { state: s, right: null };
  const key = wrongKey(s.step, picked.item.id);
  if (s.wrong.includes(key)) return { state: s, right: null };
  if (index === answer) return { state: { ...s, step: s.step + 1 }, right: true };
  return { state: { ...s, wrong: [...s.wrong, key] }, right: false };
}

/** A state that matches a score kept elsewhere: the chain is complete. */
export const chainFromScore = (): ChainState => ({ step: STEPS + 1, wrong: [] });
