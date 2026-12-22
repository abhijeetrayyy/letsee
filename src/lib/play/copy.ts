import type { ChainPuzzle } from "@/lib/play/types";

/**
 * Every sentence the games say about a round, in one place, so the rules in
 * tests/invariants/play-rules.test.ts can read them. Plain, sentence case, no
 * exclamation marks. A score is said inside its own round and nowhere else;
 * nothing here counts days or sets people against each other.
 */

/* ── Lists ─────────────────────────────────────────────────────────────── */

/** "a", "a or b", "a, b or c". */
export function orList(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} or ${items[items.length - 1]}`;
}

/** "a", "a and b", "a, b and c". */
export function andList(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/* ── Frame of the day ──────────────────────────────────────────────────── */

/** Each clue in a word or two, under its picture once the round is over. */
export const CLUE_TAGS = ["Tight crop", "Whole frame", "Year", "A face", "Tagline"] as const;

export function clueLine(clue: number, solvedAt: number | null, out: boolean): string {
  if (solvedAt) return `Got it on clue ${solvedAt}`;
  if (out) return "All five clues used";
  return `Clue ${clue} of 5`;
}

/** After a round: what you guessed that wasn't it. */
export function missLine(misses: string[]): string {
  if (!misses.length) return "First guess. Clean.";
  return `Not ${orList(misses)}.`;
}

/** What tipped it, by the clue you got it on. */
export function gaveItAway(clue: number): string {
  return (
    ["One look at the crop was enough.", "The whole frame gave it away.", "The year and genres gave it away.", "The face gave it away.", "The tagline gave it away."][clue - 1] ?? ""
  );
}

export function frameHeading(solvedAt: number | null): string {
  return solvedAt ? `You got it on clue ${solvedAt}` : "Five clues and it still got away";
}

/** One of your people's frame today, after their name. */
export function frameDid(score: number): string {
  return score >= 1 ? `got it on clue ${score}` : "used all five clues";
}

/** The same, short, for a row of faces: "clue 3". */
export function frameDidShort(score: number): string {
  return score >= 1 ? `clue ${score}` : "all five clues";
}

/* ── Cast chain ────────────────────────────────────────────────────────── */

export function chainPrompt(p: ChainPuzzle, step: number): { prompt: string; sub: string } {
  if (step === 1) return { prompt: `Which of these is ${p.from.name} in?`, sub: "Pick a film to leave from." };
  if (step === 2) return { prompt: `Who else in ${p.film1.title} has made a film with ${p.to.name}?`, sub: "Pick the person who gets you closer." };
  return { prompt: `Which ${p.via.name} film is ${p.to.name} in?`, sub: "One more link and you're there." };
}

export const CHAIN_HINT = "Today's shortest road is 2 films. Choose to lock each link.";

export function chainLocked(p: ChainPuzzle, step: number): string {
  if (step === 1) return p.film1.fromAs ? `Locked. ${p.from.name} plays ${p.film1.fromAs} in ${p.film1.title}.` : `Locked. ${p.from.name} is in ${p.film1.title}.`;
  if (step === 2) return p.film1.viaAs ? `Locked. ${p.via.name} plays ${p.film1.viaAs} in ${p.film1.title}.` : `Locked. ${p.via.name} is in ${p.film1.title} too.`;
  if (p.film2.viaAs && p.film2.toAs) return `Locked. ${p.via.name} plays ${p.film2.viaAs}, ${p.to.name} plays ${p.film2.toAs}.`;
  return `Locked. ${p.via.name} and ${p.to.name} are both in ${p.film2.title}.`;
}

export function chainWrong(p: ChainPuzzle, step: number, label: string): string {
  if (step === 1) return `${p.from.name} isn't in ${label}.`;
  if (step === 2) return `${label} hasn't made a film with ${p.to.name}.`;
  return `${p.to.name} isn't in ${label}.`;
}

export function turnsLine(wrong: number): string {
  if (wrong === 0) return "No wrong turns.";
  if (wrong === 1) return "One wrong turn on the way.";
  return `${wrong} wrong turns on the way.`;
}

/** One of your people's chain today, after their name. */
export function chainDid(score: number): string {
  if (score === 0) return "linked it with no wrong turns";
  if (score === 1) return "linked it with one wrong turn";
  return `linked it with ${score} wrong turns`;
}

/* ── Who said it? ──────────────────────────────────────────────────────── */

export function whoVerdict(right: boolean, guessed: string, author: string): string {
  return right ? `Yes, ${author}.` : `Not ${guessed}. It was ${author}.`;
}

/** Who you read best this round: the people whose takes you got, most first, the latest breaking a tie. */
export function bestLine(rights: { author: string; at: number }[]): string {
  const counts = new Map<string, { n: number; last: number }>();
  for (const r of rights) {
    const c = counts.get(r.author) ?? { n: 0, last: -1 };
    counts.set(r.author, { n: c.n + 1, last: Math.max(c.last, r.at) });
  }
  if (!counts.size) return "They kept you guessing today.";
  const most = Math.max(...[...counts.values()].map((c) => c.n));
  const best = [...counts.entries()].filter(([, c]) => c.n === most).sort((a, b) => b[1].last - a[1].last).map(([name]) => name);
  return `You knew ${andList(best)} best today.`;
}

export function fooledLine(firstMiss: { author: string; guessed: string; film: string | null } | null): string {
  if (!firstMiss) return "Not one wrong. Your group is an open book.";
  const which = firstMiss.film ? `the ${firstMiss.film} take` : "that take";
  return `${firstMiss.author} fooled you: you thought ${which} was ${firstMiss.guessed}'s.`;
}

export const whoScoreLine = (right: number, of: number) => `You got ${right} of ${of}.`;
