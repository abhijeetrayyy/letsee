/**
 * The club vote's plain rules (migration 131; board GroupRoomPhone), apart
 * from the reads and writes in lib/rooms/clubVote so they can be tested
 * without a database (tests/unit/club-vote.test.ts). Faces, never numbers:
 * nothing here returns a count for the page to print.
 */

export type VoteOption = { itemId: string; itemType: "movie" | "tv"; itemName: string; imageUrl: string | null; addedBy: string | null; createdAt: string };
export type Ballot = { userId: string; itemId: string; itemType: "movie" | "tv" };
export type ClubVote = {
  id: number;
  clubId: number;
  startedBy: string | null;
  question: string;
  closesAt: string;
  createdAt: string;
  options: VoteOption[];
  ballots: Ballot[];
};
export type ClubVotes = { available: boolean; votes: ClubVote[] };

/** At most this many films in one vote (the insert policy says the same). */
export const MAX_OPTIONS = 6;

/* ── Plain functions ────────────────────────────────────────────────────── */

export function isOpen(vote: { closesAt: string }, now = Date.now()): boolean {
  return new Date(vote.closesAt).getTime() > now;
}

/** Each film with who voted for it, in the order the films were added. No counts. */
export function tally(vote: Pick<ClubVote, "options" | "ballots">): (VoteOption & { voters: string[] })[] {
  return vote.options.map((o) => ({
    ...o,
    voters: vote.ballots.filter((b) => b.itemId === o.itemId && b.itemType === o.itemType).map((b) => b.userId),
  }));
}

/** The film the most people wanted; a tie goes to the one added first. Null when nobody voted. */
export function winnerOf(vote: Pick<ClubVote, "options" | "ballots">): VoteOption | null {
  let best: (VoteOption & { voters: string[] }) | null = null;
  for (const o of tally(vote)) if (o.voters.length && (!best || o.voters.length > best.voters.length)) best = o;
  return best;
}

/** "Closes Saturday 9 pm" / "Closes tonight at 9 pm" / "Closed Sunday". */
export function closesLine(closesAt: string, now = new Date()): string {
  const d = new Date(closesAt);
  const time = d.toLocaleTimeString(undefined, { hour: "numeric", minute: d.getMinutes() ? "2-digit" : undefined }).toLowerCase();
  const sameDay = d.toDateString() === now.toDateString();
  const day = sameDay ? "tonight at" : d.toLocaleDateString(undefined, { weekday: "long" });
  if (d.getTime() <= now.getTime()) return `Closed ${sameDay ? "today" : d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" })}`;
  return `Voting closes ${day} ${time}`;
}

/**
 * When a new vote can close: tomorrow, the coming Saturday and the coming
 * Sunday, each at 9 pm — the next of each that's at least two hours away,
 * soonest first, without repeats.
 */
export function closeChoices(now = new Date()): { label: string; iso: string }[] {
  const at9 = (daysAhead: number) => {
    const d = new Date(now);
    d.setHours(21, 0, 0, 0);
    d.setDate(d.getDate() + daysAhead);
    return d;
  };
  const soon = now.getTime() + 2 * 3600_000;
  const nextWeekday = (day: number) => {
    for (let i = 0; i < 8; i++) {
      const d = at9(i);
      if (d.getDay() === day && d.getTime() > soon) return d;
    }
    return at9(7);
  };
  const options = [
    { label: "Tomorrow, 9 pm", d: at9(1) },
    { label: "Saturday, 9 pm", d: nextWeekday(6) },
    { label: "Sunday, 9 pm", d: nextWeekday(0) },
  ];
  const seen = new Set<number>();
  return options
    .filter((o) => o.d.getTime() > soon && !seen.has(o.d.getTime()) && seen.add(o.d.getTime()))
    .sort((a, b) => a.d.getTime() - b.d.getTime())
    .map((o) => ({ label: o.label, iso: o.d.toISOString() }));
}
