/**
 * The words of logging (boards LogSearch, LogDetails, StubReveal): the line
 * under the details that says what will be saved, who can read your words,
 * what the printed stub's stamp says, and Log many's button. Plain functions,
 * tested in tests/unit/log-it.test.ts, so the sheets stay about layout.
 */
import type { ViewingPlace } from "@/utils/viewings";
import { starGlyphs } from "@/lib/people/stub";

/** Who can read your words: a take's visibility (065, 112) — me, us, or public. */
export type Audience = "me" | "us" | "shelf";

export const AUDIENCES: [Audience, string][] = [
  ["me", "Just me"],
  ["us", "People who were there"],
  ["shelf", "Everyone"],
];

export const PLACES: [ViewingPlace, string][] = [
  ["home", "Home"],
  ["cinema", "Cinema"],
  ["other", "Somewhere else"],
];

export function placeWord(place: ViewingPlace): string {
  return PLACES.find(([p]) => p === place)?.[1] ?? "Home";
}

/** "sam", "sam and priya", "sam, priya and aman". */
export function joinNames(names: string[]): string {
  const n = names.filter(Boolean);
  if (n.length <= 1) return n.join("");
  return `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}`;
}

/** yyyy-mm-dd, local. */
export function isoDay(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function yesterdayOf(today: string): string {
  const [y, m, d] = today.split("-").map(Number);
  return isoDay(new Date(y, m - 1, d - 1));
}

/** "Wed 16 Dec" — and the year, when it isn't this one. */
export function dayWord(day: string, today: string): string {
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1));
  const sameYear = today.slice(0, 4) === day.slice(0, 4);
  return date
    .toLocaleDateString("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) })
    .replace(/,/g, "");
}

/** The date in the corner of a printed stub: "16·12·26". */
export function stubNumber(day: string): string {
  const [y, m, d] = day.split("-");
  return `${d}·${m}·${(y ?? "").slice(2)}`;
}

/** Under Who with. */
export function withNote(names: string[], named: string[] = []): string {
  if (!names.length && !named.length) return "Just you. Nobody is told.";
  if (!names.length) return "Only you see their names, and nothing is sent to them.";
  return `${joinNames(names)} ${names.length === 1 ? "can add it to their diary too" : "can add it to theirs too"}. Nothing lands in it unless they say yes.`;
}

/** Under Who can read it. `names` are the people on letsee who were there. */
export function readNote(audience: Audience, names: string[], itemName: string): string {
  if (audience === "me") return "Only you can read it.";
  if (audience === "shelf") return `Anyone who opens ${itemName} on letsee can read it.`;
  return names.length ? `Only ${joinNames(names)} can read it.` : "Nobody else on letsee was there, so only you.";
}

export function rewatchNote(rewatch: boolean): string {
  return rewatch ? "You've logged it before, so this one is a rewatch." : "First time in your diary.";
}

/** The line by Save: "Wed 16 Dec · Home · with sam · ★★★★ · rewatch". */
export function detailsSummary({
  day,
  today,
  place,
  people,
  score,
  rewatch,
}: {
  day: string;
  today: string;
  place: ViewingPlace;
  people: string[];
  score: number | null;
  rewatch: boolean;
}): string {
  const stars = starGlyphs(score);
  return [
    day === today ? `Tonight, ${dayWord(day, today)}` : dayWord(day, today),
    placeWord(place),
    people.length ? `with ${joinNames(people)}` : "on your own",
    stars || null,
    rewatch ? "rewatch" : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** The stamp on a printed stub: "Dune: Part Two · Wed 16 Dec 2026 · Home · With sam · ★★★★". */
export function stampLine({ itemName, day, place, people, score }: { itemName: string; day: string; place: ViewingPlace; people: string[]; score: number | null }): string {
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1))
    .toLocaleDateString("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short", year: "numeric" })
    .replace(/,/g, "");
  return [itemName, date, placeWord(place), people.length ? `With ${joinNames(people)}` : null, starGlyphs(score) || null].filter(Boolean).join(" · ");
}

/** Under the stub: who else it can reach. */
export function stubAfterNote(names: string[]): string | null {
  if (!names.length) return null;
  return `${joinNames(names)} ${names.length === 1 ? "can add it to theirs" : "can each add it to theirs"}.`;
}

const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];

/** "three titles", "one title", "14 titles". */
export function titlesWord(n: number): string {
  return `${n < WORDS.length ? WORDS[n] : n} ${n === 1 ? "title" : "titles"}`;
}

/**
 * Log many's button. `day` null is "No date": marked watched, not put in the
 * diary — what Quick add did for a back catalogue.
 */
export function manyLabel(n: number, day: string | null, today: string): string {
  if (n === 0) return "Tick what you watched";
  if (day === null) return `Mark ${titlesWord(n)} watched`;
  return `Log ${titlesWord(n)} on ${dayWord(day, today)}`;
}

/** The toast after Log many. */
export function manyDone(n: number, day: string | null, today: string): string {
  if (day === null) return `${n === 1 ? "Marked as watched" : `${titlesWord(n)[0].toUpperCase()}${titlesWord(n).slice(1)} marked watched`}`;
  return `${n === 1 ? "One title" : `${titlesWord(n)[0].toUpperCase()}${titlesWord(n).slice(1)}`} in your diary on ${dayWord(day, today)}`;
}
