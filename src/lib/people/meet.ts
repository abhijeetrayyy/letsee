/**
 * Who to show first when you're looking for people, and the few words that say
 * why (People → Everyone). Pure, so the order and the wording can be tested.
 *
 * The reason is always something true the reader can check: a title you both
 * love, someone you follow who follows them, a film you've both seen. Never a
 * score, a percentage or a count of anything (PHILOSOPHY: a person is not a
 * ranking). The order is only ever an order.
 */
export type SharedFilm = { itemId: string; itemType: "movie" | "tv"; name: string; image: string | null };

export type Signals = {
  /** Titles you both made a favourite, yours newest first. */
  loves: SharedFilm[];
  /** Titles you've both seen, by name. */
  seen: string[];
  /** People you follow who follow them, by name. */
  via: string[];
  /** When they last marked or logged something others may see. */
  lastAt: string | null;
  joinedAt: string | null;
};

export const noSignals = (): Signals => ({ loves: [], seen: [], via: [], lastAt: null, joinedAt: null });

const DAY = 864e5;

/** What you share comes first, then who you know, then who's been here lately; someone with nothing yet comes last. */
function weight(s: Signals, now: number): number {
  const lately = s.lastAt ? Math.max(0, 1 - (now - Date.parse(s.lastAt)) / (90 * DAY)) : 0;
  return Math.min(s.loves.length, 4) * 10 + Math.min(s.via.length, 3) * 6 + Math.min(s.seen.length, 3) * 4 + (s.lastAt ? 2 : 0) + lately * 3;
}

export function byMeeting<T extends { signals: Signals }>(people: T[], now = Date.now()): T[] {
  return [...people].sort(
    (a, b) =>
      weight(b.signals, now) - weight(a.signals, now) ||
      (b.signals.lastAt ?? "").localeCompare(a.signals.lastAt ?? "") ||
      (b.signals.joinedAt ?? "").localeCompare(a.signals.joinedAt ?? ""),
  );
}

/** "Her", "Her and Parasite", "Her, Parasite and more". */
export function few(names: string[]): string {
  const list = names.filter(Boolean);
  if (list.length <= 1) return list[0] ?? "";
  if (list.length === 2) return `${list[0]} and ${list[1]}`;
  return `${list[0]}, ${list[1]} and more`;
}

/** Why this person is here, or null when there's nothing to say beyond what they last watched. */
export function whyThem(s: Signals): string | null {
  if (s.loves.length) return `You both love ${few(s.loves.map((l) => l.name))}`;
  if (s.via.length) return `Followed by ${few(s.via)}`;
  if (s.seen.length) return `You've both seen ${few(s.seen)}`;
  return null;
}

/** "Joined this week", "Joined this month", "Joined in October". */
export function joinedLine(at: string | null, now = Date.now()): string | null {
  if (!at) return null;
  const days = (now - Date.parse(at)) / DAY;
  if (Number.isNaN(days)) return null;
  if (days < 7) return "Joined this week";
  if (days < 31) return "Joined this month";
  const then = new Date(at);
  return `Joined in ${then.toLocaleDateString("en-GB", { month: "long", ...(then.getFullYear() === new Date(now).getFullYear() ? {} : { year: "numeric" }) })}`;
}

/**
 * The pictures on someone's card: what you share first, then the four on their
 * profile, then what else they love, then what they've been watching. Up to
 * four, each once, and only ones with a picture.
 */
export function cardFilms<T extends { itemId: string; itemType: string; image: string | null }>(...from: T[][]): T[] {
  const out: T[] = [];
  const seen = new Set<string>();
  for (const f of from.flat()) {
    const k = `${f.itemType}:${f.itemId}`;
    if (!f.image || seen.has(k)) continue;
    seen.add(k);
    out.push(f);
    if (out.length === 4) break;
  }
  return out;
}
