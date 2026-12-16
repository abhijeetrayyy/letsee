import type { PlayPerson } from "@/lib/play/results";

/**
 * How a day's Who said it? round is drawn from a group's takes (lib/play/who.ts
 * reads them). Pure, so it is the same on every visit and every device, and
 * testable without a database.
 */

export type WhoTake = { authorId: string; itemId: string; itemType: "movie" | "tv"; body: string };
export type WhoRoom = {
  club: { id: number; slug: string; name: string };
  /** Everyone else in the group, by name. */
  members: PlayPerson[];
  takes: WhoTake[];
};

export const ROUNDS = 5;

/** A small seeded random, so a day's round is the same on every visit and every device. */
function seeded(text: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) >>> 0;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(xs: T[], rand: () => number): T[] {
  const out = xs.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * The day's round for one group: up to five takes, spread across authors
 * before any author repeats, each with up to four faces (the author and
 * three others from the group, in a seeded order).
 */
export function pickRound(room: WhoRoom, day: string, me: string): (WhoTake & { author: PlayPerson; faces: PlayPerson[] })[] {
  const rand = seeded(`${day}:${room.club.id}:${me}`);
  const byAuthor = new Map<string, WhoTake[]>();
  for (const t of shuffle(room.takes, rand)) byAuthor.set(t.authorId, [...(byAuthor.get(t.authorId) ?? []), t]);
  const picked: WhoTake[] = [];
  const queues = shuffle([...byAuthor.values()], rand);
  while (picked.length < ROUNDS && queues.some((q) => q.length)) {
    for (const q of queues) if (q.length && picked.length < ROUNDS) picked.push(q.shift()!);
  }
  const people = new Map(room.members.map((m) => [m.id, m]));
  return picked.map((t) => {
    const author = people.get(t.authorId)!;
    const rest = shuffle(room.members.filter((m) => m.id !== t.authorId), rand).slice(0, 3);
    return { ...t, author, faces: shuffle([author, ...rest], rand) };
  });
}
