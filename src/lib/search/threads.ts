/**
 * Mood threads (Find board, "What are you in the mood for?"): a handful of
 * TMDB keywords, each a thread of films people keep coming back to. The films
 * on a thread are the same for everyone, so `/api/threads?key=` computes each
 * one once and the CDN keeps it; what's yours — which you've seen, where to
 * start — is worked out in the browser from your own marks.
 *
 * Keyword ids are the ones `staticData/moods.ts` checked against TMDB's
 * /search/keyword (3 Oct 2026) and kept because /discover returns enough.
 */
export type Thread = { key: string; name: string; keyword: number; label: string };

export const THREADS: Thread[] = [
  { key: "growing-up", name: "Growing up", keyword: 10683, label: "coming of age" },
  { key: "true-stories", name: "True stories", keyword: 9672, label: "based on true story" },
  { key: "small-towns", name: "Small towns", keyword: 1415, label: "small town" },
  { key: "heists", name: "Heists", keyword: 10051, label: "heist" },
  { key: "time-loops", name: "Time loops", keyword: 10854, label: "time loop" },
  { key: "on-the-road", name: "On the road", keyword: 7312, label: "road trip" },
  { key: "dystopias", name: "Dystopias", keyword: 4565, label: "dystopia" },
  { key: "found-family", name: "Found family", keyword: 248927, label: "found family" },
];

export function threadByKey(key: string | null | undefined): Thread | null {
  return THREADS.find((t) => t.key === key) ?? null;
}

/** One film on a thread, as `/api/threads` sends it. */
export type ThreadFilm = { id: number; title: string; posterPath: string | null; year: string | null };
export type ThreadResponse = { key: string; films: ThreadFilm[] };

export type Mark = "favourite" | "watched" | "later" | null;

/** "A", "A and B", "A, B and C". */
function listOf(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/**
 * The line under a thread, true of you: what of it is already in your diary,
 * and where to go next. With nothing of yours on it, it names the film most
 * people start with. Favourites come first — they say more than a tick.
 */
export function threadLine(films: ThreadFilm[], markOf: (id: number) => Mark): string {
  const favourites = films.filter((f) => markOf(f.id) === "favourite");
  const watched = films.filter((f) => markOf(f.id) === "watched");
  const next = films.find((f) => !markOf(f.id) || markOf(f.id) === "later");
  const later = next && markOf(next.id) === "later";
  const seen = [...favourites, ...watched];
  if (!seen.length) {
    if (!next) return "";
    return later ? `${next.title} is on your Watch later. It's a good place to start.` : `${next.title} is the place to start.`;
  }
  const lead =
    favourites.length === 1 && !watched.length
      ? `${favourites[0].title} is one of your favourites.`
      : favourites.length
        ? `${favourites[0].title} is one of your favourites, and you've seen ${listOf(seen.slice(1, 3).map((f) => f.title))}.`
        : `You've seen ${listOf(watched.slice(0, 2).map((f) => f.title))}.`;
  if (!next) return lead;
  return `${lead} ${next.title} is next${later ? ", and it's on your Watch later" : ""}.`;
}

/** Threads with your diary on them first, then the rest in their own order. */
export function orderThreads<T extends { films: ThreadFilm[] }>(threads: T[], markOf: (id: number) => Mark): T[] {
  const mine = (t: T) => t.films.filter((f) => markOf(f.id) === "favourite").length * 2 + t.films.filter((f) => markOf(f.id) === "watched").length;
  return threads.map((t, i) => ({ t, i, n: mine(t) })).sort((a, b) => b.n - a.n || a.i - b.i).map((x) => x.t);
}
