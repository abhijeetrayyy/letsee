/**
 * Decide tonight as a duel (board DecideSwipe / DecideMatch): everyone in the
 * room swipes the same twelve, and the first title you all said yes to wins.
 * Plain functions, tested (tests/unit/duel.test.ts); the deck itself is built
 * on the server (lib/rooms/deck.ts) and travels in the nudge (lib/rooms/events).
 */
import type { DeckCard } from "@/lib/rooms/events";

export const DUEL_SIZE = 12;

export type DuelVote = { user_id: string; item_id: string; item_type?: string | null; vote: "in" | "out" | string; created_at: string };

export const cardKey = (c: { type: string; id: string }) => `${c.type === "tv" ? "tv" : "movie"}:${c.id}`;
/** `watch_session_votes` is keyed by item id alone; the deck never holds a film and a series with one id. */
const voteKey = (v: DuelVote, deck: DeckCard[]) => {
  const hit = deck.find((c) => c.id === v.item_id && (!v.item_type || c.type === (v.item_type === "tv" ? "tv" : "movie")));
  return hit ? cardKey(hit) : null;
};

/**
 * The winner: the title everyone in the room said yes to, earliest. A match
 * happens when its last yes lands, so the first match is the one whose last
 * yes is oldest — `watch_session_votes` order, not deck order. Deck order
 * only breaks a tie to the millisecond.
 */
export function firstMatch(deck: DeckCard[], votes: DuelVote[], people: string[]): DeckCard | null {
  if (!people.length) return null;
  const yesAt = new Map<string, Map<string, string>>();
  for (const v of votes) {
    if (v.vote !== "in") continue;
    const k = voteKey(v, deck);
    if (!k) continue;
    const m = yesAt.get(k) ?? new Map<string, string>();
    m.set(v.user_id, v.created_at);
    yesAt.set(k, m);
  }
  let best: DeckCard | null = null;
  let bestAt = "";
  for (const card of deck) {
    const m = yesAt.get(cardKey(card));
    if (!m || !people.every((p) => m.has(p))) continue;
    const times = people.map((p) => m.get(p)!).sort();
    const at = times[times.length - 1];
    // Strictly earlier only: an exact tie keeps the card that comes first in the deck.
    if (!best || at < bestAt) {
      best = card;
      bestAt = at;
    }
  }
  return best;
}

/** One person's verdicts, by card. */
export function votesOf(deck: DeckCard[], votes: DuelVote[], userId: string): Map<string, "in" | "out"> {
  const out = new Map<string, "in" | "out">();
  for (const v of votes) {
    if (v.user_id !== userId || (v.vote !== "in" && v.vote !== "out")) continue;
    const k = voteKey(v, deck);
    if (k) out.set(k, v.vote);
  }
  return out;
}

/**
 * The card in front of you: the first you haven't answered and haven't
 * passed over with a maybe. When only maybes are left they come back round,
 * oldest maybe first; when everything is answered, there's nothing.
 */
export function nextCard(deck: DeckCard[], mine: Map<string, "in" | "out">, maybes: string[]): DeckCard | null {
  const fresh = deck.find((c) => !mine.has(cardKey(c)) && !maybes.includes(cardKey(c)));
  if (fresh) return fresh;
  for (const k of maybes) {
    const c = deck.find((x) => cardKey(x) === k && !mine.has(k));
    if (c) return c;
  }
  return null;
}

/** How far someone has got: answered cards, out of the deck. */
export function answered(deck: DeckCard[], votes: DuelVote[], userId: string): number {
  return votesOf(deck, votes, userId).size;
}

/** What someone else is doing, in words: never their verdicts, only where they are. */
export function partnerLine(name: string, done: number, size: number): string {
  if (done <= 0) return `${name} hasn't started yet`;
  if (done >= size) return `${name} has been through all ${size}`;
  return `${name} is choosing too`;
}

/* ── Why a card is in the deck ──────────────────────────────────────────── */

export type Chip = { faces: string[]; text: string };

function list(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** The reasons on a card, written for whoever is reading it. */
export function chipsFor(card: DeckCard, me: string, names: Map<string, string>, people: string[]): Chip[] {
  const name = (id: string) => (id === me ? "you" : names.get(id) ?? "someone");
  const chips: Chip[] = [];
  const saved = card.savedBy.filter((id) => people.includes(id));
  if (saved.length) {
    const mineToo = saved.includes(me);
    const others = saved.filter((id) => id !== me);
    let text: string;
    if (mineToo && saved.length === people.length && people.length === 2) text = "On both your Watch laters";
    else if (mineToo && saved.length === people.length && people.length > 2) text = "On all your Watch laters";
    else if (mineToo && !others.length) text = "On your Watch later";
    else if (mineToo) text = `On your Watch later and ${list(others.map(name))}'s`;
    else text = `On ${list(others.map(name))}'s Watch later`;
    chips.push({ faces: saved, text });
  }
  if (card.pass) {
    const { from, to } = card.pass;
    const text = to === me ? `${name(from)} passed it to you` : from === me ? `You passed it to ${name(to)}` : `${name(from)} passed it to ${name(to)}`;
    chips.push({ faces: [from], text });
  }
  return chips;
}

/* ── When ───────────────────────────────────────────────────────────────── */

/** The next few half-hours worth starting at: from the first one at least ten minutes away. */
export function startSlots(now = new Date(), count = 8): string[] {
  const t = new Date(now.getTime() + 10 * 60_000);
  t.setSeconds(0, 0);
  const m = t.getMinutes();
  if (m === 0 || m === 30) {
    // already on a slot
  } else if (m < 30) t.setMinutes(30);
  else t.setMinutes(60);
  return Array.from({ length: count }, (_, i) => new Date(t.getTime() + i * 30 * 60_000).toISOString());
}

/** A start time someone sent, if it's a sane one: today-ish, not long past. */
export function saneStart(value: unknown, now = Date.now()): string | null {
  if (typeof value !== "string") return null;
  const t = Date.parse(value);
  if (!Number.isFinite(t)) return null;
  if (t < now - 3 * 3600_000 || t > now + 30 * 3600_000) return null;
  return new Date(t).toISOString();
}

/* ── Building the deck (the ranking half; the fetching is lib/rooms/deck) ─ */

export type Candidate = {
  id: string;
  type: "movie" | "tv";
  name: string;
  poster: string | null;
  genres: string[];
  savedBy: string[];
  pass: { from: string; to: string } | null;
  /** Someone in the room is part-way through it (a series). */
  watching: boolean;
};

/**
 * Who wants it most comes first: on more Watch laters, then passed to
 * someone here, then in the mood you asked for, then a series someone is on.
 * Stable, so the same lists give the same deck.
 */
export function rankCandidates(pool: Candidate[], moodGenres: Set<string>): Candidate[] {
  const score = (c: Candidate) =>
    c.savedBy.length * 2 + (c.pass ? 1.5 : 0) + (moodGenres.size && c.genres.some((g) => moodGenres.has(g)) ? 1 : 0) + (c.watching ? 1 : 0);
  return pool
    .map((c, i) => ({ c, i, s: score(c) }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.c);
}

/** Board moods to the mood table the rest of Tonight uses (staticData/moodMapping). */
export const DUEL_MOODS = [
  { id: "big", label: "Big and loud", mood: "action-packed" },
  { id: "fun", label: "Fun", mood: "funny" },
  { id: "strange", label: "Strange", mood: "mind-bending" },
  { id: "gripping", label: "Gripping", mood: "thrilling" },
  { id: "moving", label: "Moving", mood: "thoughtful" },
  { id: "easy", label: "Easy, half-watching", mood: "chill" },
] as const;

export const DUEL_LENGTHS = [
  { id: "u2", label: "Under 2 hours", maxRuntime: 120, mediaType: "movie" as const },
  { id: "u3", label: "Up to 3 hours", maxRuntime: 180, mediaType: "movie" as const },
  { id: "ep", label: "An episode or two", maxRuntime: 75, mediaType: "tv" as const },
] as const;
